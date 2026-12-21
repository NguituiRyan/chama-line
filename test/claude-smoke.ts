// Real-Claude smoke test: runs the server in-process with the configured
// Claude model (CLAUDE_MODEL / CLAUDE_EFFORT from .env), plays two calls over
// the /sim socket, and prints how long each reply takes to start. Costs a few
// US cents per run, so it is not part of `npm test`.
//
//   npm run smoke
//
// Call 1 (English): Wanjiru checks her balance, asks for a loan, names Akinyi;
// Akinyi's guarantor call is answered and accepted; Wanjiru hears the update.
// Call 2 (Kiswahili): Mutua asks what he owes, reports an M-Pesa payment, barges in.

import type { AddressInfo } from "node:net";
import WebSocket from "ws";
import { createApp } from "../src/app.ts";
import { ClaudeLlm, type Llm, type LlmRequest } from "../src/agent/llm.ts";
import { createDemoLedger } from "../src/chama/seed.ts";
import { config } from "../src/config.ts";
import { bus, type LiveEvent } from "../src/events.ts";
import { Telephony } from "../src/telephony.ts";

const claude = new ClaudeLlm();
const reqLog: string[] = [];

/** Wraps the real client to time each model request. */
const llm: Llm = {
  name: claude.name,
  stream(req: LlmRequest) {
    const t0 = performance.now();
    let firstText = 0;
    const inner = claude.stream(req);
    inner.onText(() => {
      if (!firstText) firstText = performance.now() - t0;
    });
    return {
      onText: (fn) => inner.onText(fn),
      abort: () => inner.abort(),
      final: async () => {
        const r = await inner.final();
        const kinds = r.content.map((b) => (b.type === "tool_use" ? `tool:${b.name}` : b.type)).join(",");
        const u = r.usage;
        const tokens = u ? `, in ${u.input}+cache ${u.cacheRead} read/${u.cacheWrite} written, out ${u.output}` : "";
        reqLog.push(`    model request: first text ${firstText ? `${Math.round(firstText)}ms` : "none"}, done ${Math.round(performance.now() - t0)}ms [${kinds}]${tokens}`);
        return r;
      },
    };
  },
};

const app = createApp({ makeLedger: () => createDemoLedger(), llm, telephony: new Telephony() });
await new Promise<void>((r) => app.server.listen(0, r));
const url = `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}/sim`;
const PAGE = "smoke-test-page";

type Stamped = LiveEvent & { at: number };
const events: Stamped[] = [];
bus.on((e) => void events.push({ ...e, at: performance.now() }));

class Phone {
  ws = new WebSocket(url);
  firstTokenAt = 0;
  lastFrameAt = 0;
  callId = "";
  ended = false;
  constructor(readonly name: string) {
    this.ws.on("message", (d) => {
      this.lastFrameAt = performance.now();
      const m = JSON.parse(d.toString()) as { type: string; token?: string };
      if (m.type === "text" && m.token && !this.firstTokenAt) this.firstTokenAt = performance.now();
      if (m.type === "end") this.ended = true;
    });
  }
  open() {
    return new Promise<void>((r) => this.ws.once("open", () => r()));
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
}

async function waitFor<T>(pred: () => T | undefined | false, ms = 60000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = pred();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("timed out");
}

const agentLine = (callId: string, from: number) =>
  events.slice(from).find((e): e is Extract<Stamped, { type: "transcript" }> => e.type === "transcript" && e.speaker === "agent" && e.callId === callId);

const firstWords: number[] = [];
/** Turns whose first word couldn't be timed, listed in the summary rather than silently dropped. */
const untimed: string[] = [];
const out: string[] = [];

async function dial(p: Phone, setup: Record<string, string>) {
  const from = events.length;
  await p.open();
  p.send({ type: "setup", customParameters: setup });
  const started = await waitFor(() => events.slice(from).find((e): e is Extract<Stamped, { type: "call" }> => e.type === "call" && e.state === "started"));
  p.callId = started.callId;
  await waitFor(() => agentLine(p.callId, from)); // greeting
  await settled(p);
}

/** The bus can report a reply before its last socket frames arrive; wait for the line to go quiet so they aren't timed as the next turn. */
const settled = (p: Phone) => waitFor(() => performance.now() - p.lastFrameAt > 150);

/** Caller speech (or keypad digits), then the agent's whole turn. */
async function turn(p: Phone, input: string, keypad = false) {
  const t0 = performance.now();
  const from = events.length;
  reqLog.length = 0;
  p.firstTokenAt = 0;
  if (keypad) for (const d of input) p.send({ type: "dtmf", digit: d });
  else p.send({ type: "prompt", voicePrompt: input, lang: "en-US", last: true });
  const done = await waitFor(() => agentLine(p.callId, from));
  await settled(p);
  const first = p.firstTokenAt ? Math.round(p.firstTokenAt - t0) : -1;
  // A first word at 0 ms (or none) is not a real timing: say so instead of dropping it quietly.
  if (first > 0) firstWords.push(first);
  else untimed.push(`${p.name} "${(keypad ? "keypad" : input).slice(0, 40)}": ${first < 0 ? "no words came back" : `${first} ms, a frame left over from the previous reply`}`);
  const tools = events.slice(from).flatMap((e) => (e.type === "tool" && e.callId === p.callId ? [`${e.name}(${e.summary})`] : []));
  out.push(`[${p.name}] "${keypad ? "keypad " + "•".repeat(input.length) : input}"  first word ${first}ms, turn ${Math.round(done.at - t0)}ms`);
  out.push(`  agent: ${done.text}`);
  if (tools.length) out.push(`  tools: ${tools.join("; ")}`);
  out.push(...reqLog);
}

const t0 = performance.now();
let failed = false;
try {
  const wanjiru = new Phone("Wanjiru");
  await dial(wanjiru, { memberId: "wanjiru", route: `sim:${PAGE}` });
  await turn(wanjiru, "1234", true);
  await turn(wanjiru, "How much have I saved so far, and do I owe anything?");
  await turn(wanjiru, "Can I borrow thirty thousand shillings, paid back over three months?");
  const ringFrom = events.length;
  await turn(wanjiru, "Yes please go ahead. My guarantor is Akinyi Otieno.");
  const ring = await waitFor(() => events.slice(ringFrom).find((e): e is Extract<Stamped, { type: "sim-incoming" }> => e.type === "sim-incoming" && e.pageId === PAGE), 20000);

  const akinyi = new Phone("Akinyi");
  await dial(akinyi, { simCallId: ring.call.simCallId });
  await turn(akinyi, "Yes, this is Akinyi speaking.");
  await turn(akinyi, "two four six eight");
  const updFrom = events.length;
  await turn(akinyi, "Yes, I accept to guarantee it.");
  const update = await waitFor(() => agentLine(wanjiru.callId, updFrom));
  out.push(`[Wanjiru] (hears the guarantor's answer) ${update.text}`);
  await turn(wanjiru, "Great, thank you. That's all, bye.");
  await waitFor(() => wanjiru.ended, 15000);

  const mutua = new Phone("Mutua");
  await dial(mutua, { memberId: "mutua", route: `sim:${PAGE}` });
  await turn(mutua, "moja tatu tano saba");
  await turn(mutua, "Nadaiwa pesa ngapi?");
  await turn(mutua, "Nimetuma elfu tano kwa M-Pesa, code ni T K 4 X 7 Q 2 P Z 9");
  await turn(mutua, "Ndiyo, ni sahihi. Asante, kwaheri.");

  const ledger = app.books.get(`page:${PAGE}`);
  const loan = ledger.loans.find((l) => l.memberId === "wanjiru");
  const paid = ledger.contributions.find((c) => c.memberId === "mutua" && c.mpesaCode === "TK4X7Q2PZ9");
  out.push(`\nWanjiru's loan: ${loan ? `${loan.status}, ${loan.amount} over ${loan.months} months` : "MISSING"}`);
  out.push(`Mutua's payment: ${paid ? `${paid.amount} ${paid.mpesaCode} (${paid.status})` : "MISSING"}`);
  failed = loan?.status !== "awaiting_treasurer" || !paid;
} catch (err) {
  failed = true;
  out.push(`ERROR: ${(err as Error).message}`, ...reqLog);
} finally {
  const sorted = [...firstWords].sort((a, b) => a - b);
  const pct = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? -1;
  const p90 = sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)] ?? -1;
  out.push(`\n${config.llm.model}, effort ${config.llm.effort}${config.llm.fast ? ", fast" : ""}, history cache ${config.llm.cacheHistory ? "on" : "off"}: first word median ${pct(0.5)}ms, p90 ${p90}ms, slowest ${pct(1)}ms over ${sorted.length} timed turns; ${Math.round((performance.now() - t0) / 1000)}s total`);
  out.push(untimed.length ? `NOT TIMED (left out of the numbers above): ${untimed.length} turn(s)\n  ${untimed.join("\n  ")}` : "Every turn was timed.");
  out.push(`first words (ms): ${firstWords.join(", ")}`);
  out.push(failed ? "SMOKE TEST FAILED" : "SMOKE TEST PASSED");
  console.log(out.join("\n"));
  app.close();
  process.exit(failed ? 1 : 0);
}
