// Live check of Swahili-English code-mixing against the real model. Kenyan
// callers switch languages mid-sentence ("Nataka loan ya elfu ishirini for
// three months"), and Sheng is normal. This plays two calls over /sim and
// prints, for every turn: time to first word, the reply, its length, the
// language it came back in, and the tools used, plus a few automatic checks.
// It costs a few US cents per run, so it is not part of `npm test`.
//
//   npm run mixing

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
        const u = r.usage;
        reqLog.push(`    model: first text ${firstText ? `${Math.round(firstText)}ms` : "none"}, done ${Math.round(performance.now() - t0)}ms, stop ${r.stopReason}${u ? `, in ${u.input}+cache ${u.cacheRead}r/${u.cacheWrite}w, out ${u.output}` : ""}`);
        return r;
      },
    };
  },
};

const app = createApp({ makeLedger: () => createDemoLedger(), llm, telephony: new Telephony(), idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 10 } });
await new Promise<void>((r) => app.server.listen(0, r));
const url = `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}/sim`;
const PAGE = "mixing-test-page";

type Stamped = LiveEvent & { at: number };
const events: Stamped[] = [];
bus.on((e) => void events.push({ ...e, at: performance.now() }));

class Phone {
  ws = new WebSocket(url);
  firstTokenAt = 0;
  tokens: string[] = [];
  lastFrameAt = 0;
  callId = "";
  ended = false;
  constructor(readonly name: string) {
    this.ws.on("message", (d) => {
      this.lastFrameAt = performance.now();
      const m = JSON.parse(d.toString()) as { type: string; token?: string; last?: boolean };
      if (m.type === "text" && m.token) {
        if (!this.firstTokenAt) this.firstTokenAt = performance.now();
        this.tokens.push(m.token);
      }
      if (m.type === "text" && m.last && this.tokens.length) this.tokens.push(" ");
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
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error("timed out");
}

const agentLine = (callId: string, from: number) =>
  events.slice(from).find((e): e is Extract<Stamped, { type: "transcript" }> => e.type === "transcript" && e.speaker === "agent" && e.callId === callId);

/** Rough language of a reply, by counting common words. */
function language(text: string): "sw" | "en" | "mixed" {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const SW = new Set("ni na wa ya kwa la za sawa asante una uko niko elfu shilingi mwezi miezi tafadhali karibu kwaheri nini ngapi yako wako lako habari je hii hiyo kila deni akiba mkopo mdhamini nitakupigia unaweza ungependa kulipa kukopa ndiyo hapana pia bado kabla sasa moja mbili tatu nne tano kumi ishirini".split(" "));
  const EN = new Set("the you your is are and of to for thousand shillings please can would what how much that this with have has a an it i".split(" "));
  const sw = words.filter((w) => SW.has(w)).length;
  const en = words.filter((w) => EN.has(w)).length;
  if (sw >= 2 * Math.max(en, 1)) return "sw";
  if (en >= 2 * Math.max(sw, 1)) return "en";
  return "mixed";
}

const firstWords: number[] = [];
/** Turns whose first word couldn't be timed, listed in the summary rather than silently dropped. */
const untimed: string[] = [];
const out: string[] = [];
const checks: Array<[string, boolean]> = [];

async function dial(p: Phone, setup: Record<string, string>) {
  const from = events.length;
  await p.open();
  p.send({ type: "setup", customParameters: setup });
  const started = await waitFor(() => events.slice(from).find((e): e is Extract<Stamped, { type: "call" }> => e.type === "call" && e.state === "started"));
  p.callId = started.callId;
  await waitFor(() => agentLine(p.callId, from));
  await settled(p);
}

/** The bus can report a reply before its last socket frames arrive; wait for the line to go quiet so they aren't timed as the next turn. */
const settled = (p: Phone) => waitFor(() => performance.now() - p.lastFrameAt > 150);

interface Turn {
  reply: string;
  tools: string[];
  lang: string;
}

async function turn(p: Phone, input: string, opts: { keypad?: boolean; expect?: "sw" | "en" } = {}): Promise<Turn> {
  const t0 = performance.now();
  const from = events.length;
  reqLog.length = 0;
  p.firstTokenAt = 0;
  if (opts.keypad) for (const d of input) p.send({ type: "dtmf", digit: d });
  else p.send({ type: "prompt", voicePrompt: input, lang: "en-US", last: true });
  const done = await waitFor(() => agentLine(p.callId, from));
  await settled(p);
  const first = p.firstTokenAt ? Math.round(p.firstTokenAt - t0) : -1;
  // A first word at 0 ms (or none) is not a real timing: say so instead of dropping it quietly.
  if (first > 0) firstWords.push(first);
  else untimed.push(`${p.name} "${(opts.keypad ? "keypad" : input).slice(0, 40)}": ${first < 0 ? "no words came back" : `${first} ms, a frame left over from the previous reply`}`);
  const tools = events.slice(from).flatMap((e) => (e.type === "tool" && e.callId === p.callId ? [`${e.name}(${e.summary})`] : []));
  const lang = language(done.text);
  const sentences = done.text.split(/[.!?]+\s/).filter((s) => s.trim()).length;
  out.push(`[${p.name}] "${opts.keypad ? "keypad " + "•".repeat(input.length) : input}"`);
  out.push(`  first word ${first}ms · ${done.text.length} chars, ${sentences} sentence(s) · reply language ${lang}${opts.expect ? ` (expected ${opts.expect})` : ""}`);
  out.push(`  agent: ${done.text}`);
  if (tools.length) out.push(`  tools: ${tools.join("; ")}`);
  out.push(...reqLog);
  if (opts.expect) checks.push([`${p.name}: "${input}" answered in ${opts.expect}`, lang === opts.expect || lang === "mixed"]);
  checks.push([`${p.name}: "${input.slice(0, 40)}" reply under 300 characters`, done.text.length <= 300]);
  return { reply: done.text, tools, lang };
}

const t0 = performance.now();
let failed = false;
try {
  // Call 1: Mutua (prefers Kiswahili, 10,000 shillings behind), mixing freely.
  const mutua = new Phone("Mutua");
  await dial(mutua, { memberId: "mutua", route: `sim:${PAGE}` });
  await turn(mutua, "1357", { keypad: true, expect: "sw" });
  const arrears = await turn(mutua, "Niko na arrears ngapi?", { expect: "sw" });
  checks.push(["arrears: says ten thousand (elfu kumi)", /elfu kumi|ten thousand/i.test(arrears.reply)]);
  const later = await turn(mutua, "Sawa, nitatuma elfu tano leo jioni, but sina M-Pesa code bado", { expect: "sw" });
  checks.push(["no payment recorded without an M-Pesa code", !later.tools.some((t) => t.startsWith("record_payment"))]);
  const switched = await turn(mutua, "Actually let's do English. How much have I saved?", { expect: "en" });
  checks.push(["switches to English when asked mid-sentence", switched.tools.some((t) => t.startsWith("switch_language(English)"))]);
  await turn(mutua, "Poa, asante sana. Kwaheri!");
  await waitFor(() => mutua.ended, 20000);
  checks.push(["Mutua's call ended", mutua.ended]);

  // Call 2: Wanjiru (English), with Sheng-ish loan talk and one barge-in.
  const wanjiru = new Phone("Wanjiru");
  await dial(wanjiru, { memberId: "wanjiru", route: `sim:${PAGE}` });
  await turn(wanjiru, "My PIN ni one two three four", { expect: "en" });
  const loan = await turn(wanjiru, "Nataka loan ya elfu ishirini for three months");
  checks.push(["loan: checks 20,000 over 3 months", loan.tools.some((t) => /check_loan_eligibility\(20,000 over 3 months/.test(t))]);
  const sure = await turn(wanjiru, "Sawa, niko sure");
  checks.push(["'niko sure' does not request the loan before a guarantor is named", !sure.tools.some((t) => t.startsWith("request_loan"))]);

  // Barge-in: interrupt the next reply after its first words, then change the question.
  const from = events.length;
  wanjiru.tokens = [];
  wanjiru.send({ type: "prompt", voicePrompt: "Wait, before that, nieleze savings zangu na arrears", lang: "en-US", last: true });
  await waitFor(() => wanjiru.tokens.join("").split(/\s+/).length >= 4, 20000);
  const heard = wanjiru.tokens.join("").trim().split(/\s+/).slice(0, 4).join(" ");
  wanjiru.send({ type: "interrupt", utteranceUntilInterrupt: heard, durationUntilInterruptMs: 900 });
  await waitFor(() => agentLine(wanjiru.callId, from));
  await settled(wanjiru);
  out.push(`[Wanjiru] (interrupted after hearing: "${heard}")`);
  const after = await turn(wanjiru, "Sorry, just the arrears");
  checks.push(["after the barge-in, the reply doesn't start with what was already heard", !after.reply.toLowerCase().startsWith(heard.toLowerCase())]);
  const bye = await turn(wanjiru, "Hapana, sitaki loan tena. Bye!");
  checks.push(["no loan requested by the end", !app.books.get(`page:${PAGE}`).loans.some((l) => l.memberId === "wanjiru" && l.via === "voice")]);
  checks.push(["goodbye ends the call", bye.tools.some((t) => t.startsWith("end_call"))]);
} catch (err) {
  failed = true;
  out.push(`ERROR: ${(err as Error).message}`, ...reqLog);
} finally {
  const sorted = [...firstWords].sort((a, b) => a - b);
  const pct = (q: number) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] ?? -1;
  out.push("\nChecks:");
  for (const [name, ok] of checks) out.push(`  ${ok ? "PASS" : "CHECK"}  ${name}`);
  out.push(`\n${config.llm.model}, effort ${config.llm.effort}, history cache ${config.llm.cacheHistory ? "on" : "off"}: first word median ${pct(0.5)}ms, p90 ${pct(0.9)}ms, max ${pct(1)}ms over ${sorted.length} timed turns; ${Math.round((performance.now() - t0) / 1000)}s total`);
  out.push(untimed.length ? `NOT TIMED (left out of the numbers above): ${untimed.length} turn(s)\n  ${untimed.join("\n  ")}` : "Every turn was timed.");
  out.push(`first words (ms): ${firstWords.join(", ")}`);
  const bad = checks.filter(([, ok]) => !ok).length;
  out.push(failed ? "MIXING RUN FAILED" : bad ? `MIXING RUN DONE, ${bad} check(s) to look at` : "MIXING RUN PASSED");
  console.log(out.join("\n"));
  app.close();
  process.exit(failed ? 1 : 0);
}
