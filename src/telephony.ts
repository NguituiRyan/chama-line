// Outbound calls: real Twilio calls when configured, simulated phones on the
// demo page otherwise. Seeded (fictional) member numbers are never dialled.

import twilio from "twilio";
import { randomUUID } from "node:crypto";
import { browserCallingEnabled, config, twilioEnabled } from "./config.ts";
import { bus, type CallRole } from "./events.ts";
import { relayTwiml } from "./twiml.ts";
import { SEED_PHONES } from "./chama/seed.ts";
import type { Lang } from "./chama/money.ts";

/** Where an outbound demo call should ring. */
export type Route =
  | { kind: "sim"; pageId: string }
  | { kind: "client"; identity: string }
  | { kind: "phone"; number: string }
  | { kind: "none" };

export function parseRoute(raw: string | undefined): Route {
  if (!raw) return { kind: "none" };
  const [kind, ...rest] = raw.split(":");
  const value = rest.join(":");
  if (kind === "sim" && /^[\w-]{6,64}$/.test(value)) return { kind: "sim", pageId: value };
  if (kind === "client" && /^[\w-]{6,64}$/.test(value)) return { kind: "client", identity: value };
  if (kind === "phone" && /^\+\d{8,15}$/.test(value)) return { kind: "phone", number: value };
  return { kind: "none" };
}

export const routeToString = (r: Route): string =>
  r.kind === "sim" ? `sim:${r.pageId}` : r.kind === "client" ? `client:${r.identity}` : r.kind === "phone" ? `phone:${r.number}` : "";

export interface OutboundCall {
  role: CallRole;
  route: Route;
  params: Record<string, string>;
  label: string;
  greeting: string;
  lang: Lang;
  hints?: string[];
}

export type CallOutcome = "answered" | "no-answer" | "busy" | "failed" | "declined" | "no-route" | "completed";

type OutcomeHandler = (params: Record<string, string>, outcome: CallOutcome) => void;

let twilioClient: ReturnType<typeof twilio> | null = null;
function client() {
  if (!twilioClient) twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);
  return twilioClient;
}

export class Telephony {
  private outcomeHandlers = new Set<OutcomeHandler>();
  private simCalls = new Map<string, { params: Record<string, string>; pageId: string; timer: NodeJS.Timeout }>();

  onOutcome(fn: OutcomeHandler) {
    this.outcomeHandlers.add(fn);
    return () => this.outcomeHandlers.delete(fn);
  }

  reportOutcome(params: Record<string, string>, outcome: CallOutcome) {
    for (const fn of this.outcomeHandlers) fn(params, outcome);
  }

  /** Returns a call id, or throws with a reason the agent can say. */
  async placeCall(call: OutboundCall): Promise<{ id: string; mode: "twilio" | "sim" }> {
    const { route } = call;
    if (route.kind === "none") throw new Error("no-route");
    if (route.kind === "phone" && SEED_PHONES.has(route.number)) throw new Error("no-route");

    if (route.kind === "sim") {
      const simCallId = `sim_${randomUUID().slice(0, 8)}`;
      const params = { ...call.params, role: call.role, simCallId, greeting: call.greeting, lang: call.lang };
      const timer = setTimeout(() => this.finishSim(simCallId, "no-answer"), 45_000);
      this.simCalls.set(simCallId, { params, pageId: route.pageId, timer });
      bus.emit({ type: "sim-incoming", pageId: route.pageId, call: { simCallId, role: call.role, label: call.label, params } });
      return { id: simCallId, mode: "sim" };
    }

    if (!twilioEnabled()) throw new Error("no-route");
    if (route.kind === "client" && !browserCallingEnabled()) throw new Error("no-route");
    const to = route.kind === "client" ? `client:${route.identity}` : route.number;
    const params: Record<string, string> = { ...call.params, role: call.role, lang: call.lang, greeting: call.greeting };
    const status = new URL(`${config.publicUrl}/twiml/status`);
    for (const k of ["role", "loanId", "memberId", "book"]) if (params[k]) status.searchParams.set(k, params[k]!);
    const created = await client().calls.create({
      to,
      from: config.twilio.phoneNumber,
      twiml: relayTwiml({ params, greeting: call.greeting, lang: call.lang, hints: call.hints }),
      timeout: 30,
      timeLimit: config.demo.maxCallSeconds,
      statusCallback: status.toString(),
      statusCallbackEvent: ["completed"],
      statusCallbackMethod: "POST",
    });
    // The page's browser phone gets a bare incoming call; tell it who is calling and why.
    if (route.kind === "client") {
      bus.emit({ type: "call-ringing", pageId: route.identity.replace(/^web-/, ""), callSid: created.sid, role: call.role, memberId: call.params.memberId, lang: call.lang, label: call.label });
    }
    return { id: created.sid, mode: "twilio" };
  }

  /** The simulated phone answered: stop the no-answer timer. */
  simAnswered(simCallId: string): Record<string, string> | null {
    const c = this.simCalls.get(simCallId);
    if (!c) return null;
    clearTimeout(c.timer);
    return c.params;
  }

  finishSim(simCallId: string, outcome: CallOutcome) {
    const c = this.simCalls.get(simCallId);
    if (!c) return;
    clearTimeout(c.timer);
    this.simCalls.delete(simCallId);
    if (outcome !== "completed" && outcome !== "answered") {
      bus.emit({ type: "sim-cancel", pageId: c.pageId, simCallId });
      this.reportOutcome(c.params, outcome);
    }
  }
}

export const telephony = new Telephony();
