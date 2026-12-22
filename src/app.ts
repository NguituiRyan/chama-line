// HTTP + WebSocket server: the live demo page and its API, Twilio webhooks,
// the ConversationRelay socket (/relay) and the simulator socket (/sim).

import express, { type NextFunction, type Request, type Response } from "express";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import twilio from "twilio";
import { WebSocketServer, type WebSocket } from "ws";
import { Books, pageBook, phoneBook, validBook } from "./chama/books.ts";
import type { Ledger } from "./chama/ledger.ts";
import { LedgerError } from "./chama/ledger.ts";
import { SEED_PHONES } from "./chama/seed.ts";
import { browserCallingEnabled, config, twilioEnabled } from "./config.ts";
import { bus } from "./events.ts";
import type { Llm } from "./agent/llm.ts";
import { memberGreeting, reminderGreeting, speechHints } from "./agent/tools.ts";
import { parseInbound, type OutboundMessage, type SetupMessage } from "./relay/protocol.ts";
import { registry } from "./relay/registry.ts";
import { RelaySession, type IdleOptions, type Transport } from "./relay/session.ts";
import { parseRoute, routeToString, type CallOutcome, type Route, type Telephony } from "./telephony.ts";
import { relayTwiml, sayTwiml } from "./twiml.ts";

export interface AppDeps {
  /** Makes a freshly seeded demo chama; each visitor (page or phone number) gets one. */
  makeLedger: () => Ledger;
  llm: Llm;
  telephony: Telephony;
  publicDir?: string;
  /** Silence handling for every call (tests use short timers); defaults to config.idle. */
  idle?: IdleOptions;
}

const here = path.dirname(fileURLToPath(import.meta.url));

/** Fixed-window counter: at most `max` hits per key per hour. */
function limiter(max: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (recent.length >= max) return false;
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

const clientIp = (req: IncomingMessage) => (String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim() || req.socket.remoteAddress || "?");

function validTwilioSignature(signature: string | undefined, urls: string[], params: Record<string, string>) {
  if (!signature) return false;
  return urls.some((url) => twilio.validateRequest(config.twilio.authToken, signature, url, params));
}

export function createApp(deps: AppDeps): { server: Server; close: () => Promise<void>; books: Books } {
  const { llm, telephony } = deps;
  const books = new Books(deps.makeLedger);
  /** Rules and members are the same in every book. */
  const ledger = books.template;
  const bookOf = (req: Request) => pageBook(String(req.body?.pageId ?? req.query.pageId ?? ""));
  const app = express();
  app.set("trust proxy", true);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.use(express.urlencoded({ extended: false, limit: "32kb" }));
  app.use(express.static(deps.publicDir ?? path.resolve(here, "../public"), { extensions: ["html"] }));

  // A guarantor or reminder call that ended without an answer.
  const unsubscribeOutcome = telephony.onOutcome((params, outcome) => onOutcome(books.get(validBook(params.book)), params, outcome));

  const callMeLimit = limiter(config.demo.callMeMaxPerHour);
  const perIpCallLimit = limiter(4);
  const simIpLimit = limiter(40);
  const tokenLimit = limiter(60);
  const reminderLimit = limiter(12);

  // ------------------------------------------------------------------ demo API

  app.get("/healthz", (_req, res) =>
    void res.json({ ok: true, calls: registry.count(), books: books.size, brain: llm.name, backupActive: "degraded" in llm ? Boolean((llm as { degraded: boolean }).degraded) : false }),
  );

  app.get("/api/config", (_req, res) => {
    res.json({
      chama: ledger.rules.name,
      brain: llm.name,
      twilio: twilioEnabled(),
      browserCalling: browserCallingEnabled(),
      phoneNumber: twilioEnabled() ? config.twilio.phoneNumber : "",
      callMePrefixes: config.demo.callMePrefixes,
      members: ledger.members.map((m) => ({ id: m.id, name: m.name, firstName: m.firstName, pin: m.pin, lang: m.lang, role: m.role })),
    });
  });

  app.get("/api/state", (req, res) => void res.json(books.get(bookOf(req)).snapshot()));

  app.get("/api/events", (req, res) => {
    const pageId = typeof req.query.pageId === "string" && /^[\w-]{6,64}$/.test(req.query.pageId) ? req.query.pageId : undefined;
    const book = pageBook(pageId);
    bus.attach(res, pageId, pageId ? [{ type: "snapshot", book, data: books.get(book).snapshot() }] : []);
  });

  /** Resets only this visitor's own demo chama. */
  app.post("/api/reset", (req, res) => {
    const book = bookOf(req);
    if (!book.startsWith("page:")) return void res.status(400).json({ error: "pageId required" });
    books.reset(book);
    res.json({ ok: true });
  });

  app.post("/api/loans/:id/approve", (req, res) => {
    try {
      const ledger = books.get(bookOf(req));
      const loan = ledger.approveLoan(String(req.params.id));
      ledger.noticeToTreasurer(`Treasurer approved ${ledger.member(loan.memberId).name}'s loan of ${loan.amount.toLocaleString()} shillings. Disbursement by M-Pesa is done by the treasurer, outside Chama Line.`);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof LedgerError ? err.message : "Could not approve" });
    }
  });

  app.post("/api/payments/:id/confirm", (req, res) => {
    try {
      books.get(bookOf(req)).confirmPayment(String(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof LedgerError ? err.message : "Could not confirm" });
    }
  });

  /** Browser calling: a short-lived Voice SDK token for this page. */
  app.post("/api/token", (req, res) => {
    if (!browserCallingEnabled()) return void res.status(503).json({ error: "Browser calling is not configured" });
    const pageId = String(req.body?.pageId ?? "");
    if (!/^[\w-]{6,64}$/.test(pageId)) return void res.status(400).json({ error: "pageId required" });
    if (!tokenLimit(clientIp(req))) return void res.status(429).json({ error: "Too many requests" });
    const { AccessToken } = twilio.jwt;
    const token = new AccessToken(config.twilio.accountSid, config.twilio.apiKeySid, config.twilio.apiKeySecret, { identity: `web-${pageId}`, ttl: 3600 });
    token.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: config.twilio.twimlAppSid, incomingAllow: true }));
    res.json({ token: token.toJwt(), identity: `web-${pageId}` });
  });

  /** Checks a judge-supplied phone number against the demo's limits. */
  const phoneAllowed = (req: Request, number: string): string | null => {
    if (!twilioEnabled()) return "Phone calls are not configured on this server.";
    if (!/^\+\d{8,15}$/.test(number)) return "Use the international format, e.g. +254712345678.";
    if (SEED_PHONES.has(number)) return "That is a fictional demo number.";
    if (!config.demo.callMePrefixes.some((p) => number.startsWith(p))) return `This demo calls numbers starting ${config.demo.callMePrefixes.join(", ")}.`;
    if (!perIpCallLimit(clientIp(req)) || !callMeLimit("global")) return "The demo's hourly call limit is reached. Try the browser call instead.";
    return null;
  };

  /**
   * "Call my phone": Chama Line rings the visitor, who plays the chosen member.
   * The call belongs to the visitor's page: it uses the page's books, shows in
   * full in the page's live feed, and rings the page's phone 2 for a guarantor.
   */
  app.post("/api/call-me", async (req, res) => {
    const number = String(req.body?.number ?? "").replace(/[\s()-]/g, "");
    const memberId = String(req.body?.memberId ?? "");
    const pageId = String(req.body?.pageId ?? "");
    if (!PAGE_ID.test(pageId)) return void res.status(400).json({ error: "Reload the page and try again" });
    const member = ledger.members.find((m) => m.id === memberId);
    if (!member) return void res.status(400).json({ error: "Pick a member first" });
    const problem = phoneAllowed(req, number);
    if (problem) return void res.status(400).json({ error: problem });
    const greeting = memberGreeting(member, ledger.rules.name);
    try {
      const placed = await telephony.placeCall({
        role: "member",
        route: { kind: "phone", number },
        params: { memberId, route: routeToString(ownPageRoute(parseRoute(String(req.body?.guarantorRoute ?? "")), pageId)), book: pageBook(pageId) },
        label: `Chama Line calling ${member.name} (your mobile)`,
        greeting,
        lang: member.lang,
        hints: speechHints(ledger),
      });
      res.json({ ok: true, sid: placed.id });
    } catch (err) {
      console.error("[call-me]", err);
      res.status(502).json({ error: "Twilio could not place the call" });
    }
  });

  /** Treasurer button: Chama Line phones a member who is behind. It rings the requesting page's own phone 2, nothing else. */
  app.post("/api/reminder", async (req, res) => {
    const member = ledger.members.find((m) => m.id === String(req.body?.memberId ?? ""));
    if (!member) return void res.status(400).json({ error: "Unknown member" });
    const pageId = String(req.body?.pageId ?? "");
    if (!/^[\w-]{6,64}$/.test(pageId)) return void res.status(400).json({ error: "pageId required" });
    const asked = parseRoute(String(req.body?.route ?? ""));
    const route =
      asked.kind === "client" && asked.identity === `web-${pageId}` && browserCallingEnabled() ? asked : ({ kind: "sim", pageId } as const);
    if (!reminderLimit(clientIp(req)) || !reminderLimit(`page:${pageId}`)) return void res.status(429).json({ error: "That's a lot of reminders. Try again in a while." });
    try {
      const placed = await telephony.placeCall({
        role: "reminder",
        route,
        params: { memberId: member.id, route: routeToString(route), book: pageBook(pageId) },
        label: `Chama Line reminder to ${member.name}`,
        greeting: reminderGreeting(member, ledger.rules.name),
        lang: member.lang,
        hints: speechHints(ledger),
      });
      res.json({ ok: true, ...placed });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error && err.message === "no-route" ? "That phone can't be reached in this setup" : "Could not place the call" });
    }
  });

  /** Simulated phone: the guarantor pressed Decline. */
  app.post("/api/sim/decline", (req, res) => {
    telephony.finishSim(String(req.body?.simCallId ?? ""), "declined");
    res.json({ ok: true });
  });

  // ------------------------------------------------------------------ Twilio webhooks

  const twilioOnly = (req: Request, res: Response, next: NextFunction) => {
    if (!twilioEnabled()) return void res.status(404).end();
    if (!config.twilio.validateSignatures) return next();
    const url = `${config.publicUrl}${req.originalUrl}`;
    if (validTwilioSignature(req.header("x-twilio-signature"), [url], (req.body ?? {}) as Record<string, string>)) return next();
    console.warn(`[twilio] bad signature on ${req.originalUrl}`);
    res.status(403).end();
  };

  /** Voice URL for the phone number and for the browser TwiML App. */
  app.post("/twiml/inbound", twilioOnly, (req, res) => {
    const b = req.body as Record<string, string>;
    const fromBrowser = String(b.From ?? "").startsWith("client:");
    // A browser call uses its page's books; a phone caller gets books tied to their number.
    const book = fromBrowser ? pageBook(String(b.From).replace(/^client:web-/, "")) : phoneBook(b.From);
    const pick = fromBrowser ? ledger.members.find((m) => m.id === b.memberId) : books.get(book).memberByPhone(b.From);
    // Browser calls may only ring their own page's phone 2.
    const safeRoute = fromBrowser ? ownPageRoute(parseRoute(b.route), String(b.From).replace(/^client:web-/, "")) : { kind: "none" as const };
    const greeting = memberGreeting(pick, ledger.rules.name);
    res.type("text/xml").send(
      relayTwiml({
        params: { role: "member", ...(pick ? { memberId: pick.id } : {}), route: routeToString(safeRoute), book, lang: pick?.lang ?? "en", greeting },
        greeting,
        lang: pick?.lang ?? "en",
        hints: speechHints(ledger),
      }),
    );
  });

  /** Outbound calls (guarantor, reminder) report how they ended. */
  app.post("/twiml/status", twilioOnly, (req, res) => {
    const b = req.body as Record<string, string>;
    const params = Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, String(v)]));
    const map: Record<string, CallOutcome> = { "no-answer": "no-answer", busy: "busy", failed: "failed", canceled: "failed", completed: "completed" };
    telephony.reportOutcome(params, map[b.CallStatus ?? ""] ?? "completed");
    res.status(204).end();
  });

  /** ConversationRelay finished (the agent sent "end"): hang up politely. */
  app.post("/twiml/relay-ended", twilioOnly, (_req, res) => {
    res.type("text/xml").send(`<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>`);
  });

  app.post("/twiml/fallback", (_req, res) => {
    res.type("text/xml").send(sayTwiml("Sorry, Chama Line is having trouble right now. Please try again in a few minutes."));
  });

  // Anything else: the styled 404 page (with the footer), or JSON for API calls.
  app.use((req, res) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/twiml/")) return void res.status(404).json({ error: "Not found" });
    res.status(404).sendFile(path.join(deps.publicDir ?? path.resolve(here, "../public"), "404.html"), (err) => {
      if (err && !res.headersSent) res.status(404).type("text/plain").send("Not found");
    });
  });

  // ------------------------------------------------------------------ sockets

  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  let simSessions = 0;

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://local");
    const reject = (code: number, why: string) => {
      socket.write(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    if (url.pathname === "/relay") {
      if (!twilioEnabled()) return reject(404, "Not Found");
      if (config.twilio.validateSignatures) {
        const pub = config.publicUrl.replace(/^http/, "ws");
        const urls = [`${pub}${req.url}`, `${config.publicUrl}${req.url}`];
        const sig = req.headers["x-twilio-signature"];
        if (!validTwilioSignature(Array.isArray(sig) ? sig[0] : sig, urls, {})) {
          console.warn("[relay] rejected socket: bad or missing X-Twilio-Signature (set TWILIO_VALIDATE_SIGNATURES=0 to debug)");
          return reject(403, "Forbidden");
        }
      }
      return wss.handleUpgrade(req, socket, head, (ws) => attachRelay(ws, "phone"));
    }
    if (url.pathname === "/sim") {
      if (simSessions >= config.demo.maxSimSessions) return reject(503, "Busy");
      if (!simIpLimit(clientIp(req))) return reject(429, "Too Many Requests");
      return wss.handleUpgrade(req, socket, head, (ws) => attachSim(ws));
    }
    reject(404, "Not Found");
  });

  const transportFor = (ws: WebSocket): Transport => ({
    send: (msg: OutboundMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
    },
    close: () => ws.close(),
  });

  /** Twilio ConversationRelay. */
  function attachRelay(ws: WebSocket, channel: "phone") {
    const session = new RelaySession({ books, llm, telephony, transport: transportFor(ws), channel, idle: deps.idle });
    ws.on("message", (data) => {
      try {
        const msg = parseInbound(data.toString());
        if (msg) session.handle(msg);
      } catch (err) {
        console.error("[relay] message failed", err);
      }
    });
    ws.on("close", () => session.close());
    ws.on("error", () => session.close());
  }

  /**
   * Simulator: the demo page or the CLI speaks the same protocol as Twilio.
   * The first message is a setup; for an answered simulated call the
   * parameters come from the server, never from the client.
   */
  function attachSim(ws: WebSocket) {
    simSessions++;
    const transport = transportFor(ws);
    let session: RelaySession | null = null;
    let simCallId: string | undefined;
    let simParams: Record<string, string> | null = null;
    const limit = setTimeout(() => ws.close(4000, "time limit"), config.demo.maxCallSeconds * 1000);
    const fail = (why: string) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "error", description: why }));
      ws.close(4001, why.slice(0, 100));
    };

    ws.on("message", (data) => {
      try {
        onMessage(data.toString());
      } catch (err) {
        console.error("[sim] message failed", err);
      }
    });

    function onMessage(raw: string) {
      const msg = parseInbound(raw);
      if (!msg) return;
      if (!session) {
        if (msg.type !== "setup") return fail("send setup first");
        const p = msg.customParameters ?? {};
        let params: Record<string, string>;
        let greeting: string;
        if (p.simCallId) {
          simParams = telephony.simAnswered(p.simCallId);
          if (!simParams) return fail("that call is no longer ringing");
          simCallId = p.simCallId;
          params = simParams;
          greeting = simParams.greeting ?? "";
        } else {
          const member = ledger.members.find((m) => m.id === p.memberId);
          const route = parseRoute(p.route);
          params = {
            role: "member",
            ...(member ? { memberId: member.id } : {}),
            route: routeToString(route.kind === "phone" ? { kind: "none" } : route),
            book: route.kind === "sim" ? pageBook(route.pageId) : validBook(undefined),
            ...(member?.lang === "sw" ? { lang: "sw" } : {}),
          };
          greeting = memberGreeting(member, ledger.rules.name);
          params.greeting = greeting;
        }
        const setup: SetupMessage = {
          type: "setup",
          sessionId: `sim_${randomUUID().slice(0, 8)}`,
          callSid: simCallId ?? `sim_${randomUUID().slice(0, 8)}`,
          from: "sim",
          to: "chama-line",
          direction: simCallId ? "outbound-api" : "inbound",
          customParameters: params,
        };
        session = new RelaySession({ books, llm, telephony, transport, channel: "sim", idle: deps.idle });
        // Twilio speaks welcomeGreeting itself; the simulator needs it sent.
        if (greeting) transport.send({ type: "text", token: greeting, last: true });
        session.handle(setup);
        return;
      }
      session.handle(msg);
    }

    const done = () => {
      clearTimeout(limit);
      simSessions = Math.max(0, simSessions - 1);
      session?.close();
      session = null;
      if (simCallId && simParams) {
        telephony.finishSim(simCallId, "completed");
        telephony.reportOutcome(simParams, "completed");
        simCallId = undefined;
      }
    };
    ws.on("close", done);
    ws.on("error", done);
  }

  return {
    server,
    books,
    close: async () => {
      unsubscribeOutcome();
      books.close();
      for (const c of wss.clients) c.terminate();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}

/**
 * Tell the borrower (or the treasurer) when an outbound call ended without an answer.
 * A guarantor call that ends with no yes or no closes the loan request (see Ledger.withdrawLoan),
 * so the borrower can ask again; they hear one line saying so.
 */
function onOutcome(ledger: Ledger, params: Record<string, string>, outcome: CallOutcome) {
  if (params.role === "guarantor" && params.loanId) {
    let loan;
    try {
      loan = ledger.loan(params.loanId);
    } catch {
      return; // already closed (e.g. the guarantor wanted time to think)
    }
    if (loan.status !== "awaiting_guarantor") return; // the guarantor already answered
    const g = ledger.member(loan.guarantorId);
    const borrower = ledger.member(loan.memberId);
    const what =
      outcome === "completed"
        ? `${g.firstName}'s call ended without an answer`
        : outcome === "declined" || outcome === "busy"
          ? `${g.firstName} could not take the call right now`
          : outcome === "no-answer"
            ? `${g.firstName} did not pick up`
            : `${g.firstName}'s phone could not be reached`;
    ledger.withdrawLoan(loan.id);
    ledger.noticeToTreasurer(`${what} about ${borrower.firstName}'s loan request, so the request was closed. ${borrower.firstName} can ask again.`);
    const watchers = registry.watching(loan.id);
    for (const call of watchers) {
      call.ctx.watchingLoans.delete(loan.id);
      call.injectEvent(`${what}, so the loan request has been closed. You can try ${g.firstName} again, or name another guarantor.`);
    }
    if (!watchers.length) ledger.noticeToTreasurer(`Message for ${borrower.name} (by SMS in a real chama; not sent in this demo): ${what}, so your loan request was closed. You can ask again.`);
    return;
  }
  if (params.role === "reminder" && params.memberId && outcome !== "completed") {
    const m = ledger.members.find((x) => x.id === params.memberId);
    if (m) ledger.noticeToTreasurer(`Reminder call to ${m.name} was not answered (${outcome}).`);
  }
}

const PAGE_ID = /^[\w-]{6,64}$/;

/** A route a page asked for, kept only if it rings that same page (its simulated or browser phone 2). */
export function ownPageRoute(route: Route, pageId: string): Route {
  if (route.kind === "sim" && route.pageId === pageId) return route;
  if (route.kind === "client" && route.identity === `web-${pageId}`) return route;
  return { kind: "none" };
}
