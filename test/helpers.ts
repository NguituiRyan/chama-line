// Test doubles for whole-call tests with no network: a brain whose every
// reply is scripted (timing, tool calls, failures and stop reasons included),
// a transport that records what the caller would hear, and checks that the
// conversation history stays valid for the Claude API and append-only.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { ContentBlock, Llm, LlmRequest, LlmResult, LlmStream, MessageParam } from "../src/agent/llm.ts";
import { Books } from "../src/chama/books.ts";
import { createDemoLedger } from "../src/chama/seed.ts";
import type { Channel } from "../src/events.ts";
import type { OutboundMessage } from "../src/relay/protocol.ts";
import { RelaySession, type IdleOptions, type Transport } from "../src/relay/session.ts";
import { Telephony } from "../src/telephony.ts";

export const clock = () => new Date("2027-01-12T09:00:00Z");
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function waitFor<T>(pred: () => T | undefined | null | false, ms = 3000, what = "condition"): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = pred();
    if (v) return v;
    await sleep(5);
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** One scripted model reply. */
export interface Step {
  /** Words streamed to the caller, one at a time. */
  text?: string;
  tools?: Array<{ name: string; input: Record<string, unknown> }>;
  /** Before the first word. */
  delayMs?: number;
  /** Between words. */
  wordMs?: number;
  /** After the last word, before the reply is complete. */
  finishDelayMs?: number;
  /** Default: tool_use if there are tools, else end_turn. */
  stopReason?: string;
  /** Fail with this error after the words. */
  fail?: Error;
  /** Never finish (until aborted). */
  hang?: boolean;
  /** Put a thinking block first, as adaptive thinking does. */
  thinking?: boolean;
}

let toolSeq = 0;

/** A brain that plays a list of replies (or a function of the request) and records every request. */
export class ScriptLlm implements Llm {
  readonly name = "script";
  /** A deep copy of each request, as sent. */
  requests: { system: string; messages: MessageParam[] }[] = [];
  aborts = 0;
  private n = 0;

  constructor(private steps: Step[] | ((req: LlmRequest, n: number) => Step)) {}

  stream(req: LlmRequest): LlmStream {
    const n = this.n++;
    this.requests.push({ system: req.system, messages: structuredClone(req.messages) });
    const step = typeof this.steps === "function" ? this.steps(req, n) : (this.steps[n] ?? { text: "Okay." });
    const listeners: ((d: string) => void)[] = [];
    const timers = new Set<NodeJS.Timeout>();
    const later = (ms: number, fn: () => void) => {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    let aborted = false;
    let reject: (e: Error) => void = () => {};
    const final = new Promise<LlmResult>((resolve, rej) => {
      reject = rej;
      const words = step.text ? step.text.split(/(?<= )/) : [];
      let k = 0;
      const tick = () => {
        if (aborted) return;
        if (k < words.length) {
          for (const fn of listeners) fn(words[k]!);
          k++;
          return later(step.wordMs ?? 2, tick);
        }
        if (step.hang) return;
        later(step.finishDelayMs ?? 0, () => {
          if (aborted) return;
          if (step.fail) return rej(step.fail);
          const content: unknown[] = [];
          if (step.thinking) content.push({ type: "thinking", thinking: "", signature: "sig" });
          if (step.text) content.push({ type: "text", text: step.text, citations: null });
          for (const t of step.tools ?? []) content.push({ type: "tool_use", id: `toolu_test_${++toolSeq}`, name: t.name, input: t.input });
          resolve({ content: content as ContentBlock[], stopReason: step.stopReason ?? (step.tools?.length ? "tool_use" : "end_turn") });
        });
      };
      later(step.delayMs ?? 1, tick);
    });
    final.catch(() => {});
    return {
      onText: (fn) => void listeners.push(fn),
      final: () => final,
      abort: () => {
        if (aborted) return;
        aborted = true;
        this.aborts++;
        for (const t of timers) clearTimeout(t);
        timers.clear();
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      },
    };
  }

  /** The text blocks of the newest user message in request i. */
  lastUserTexts(i = this.requests.length - 1): string[] {
    const msgs = this.requests[i]!.messages;
    const last = [...msgs].reverse().find((m) => m.role === "user")!;
    return blocks(last).flatMap((b) => (b.type === "text" ? [String(b.text)] : []));
  }
}

type AnyBlock = Record<string, unknown> & { type: string };
export const blocks = (m: MessageParam): AnyBlock[] => (typeof m.content === "string" ? [{ type: "text", text: m.content }] : (m.content as unknown as AnyBlock[]));

/** Records what the caller would hear. */
export class FakeTransport implements Transport {
  sent: OutboundMessage[] = [];
  closed = false;
  send(m: OutboundMessage) {
    if (!this.closed) this.sent.push(m);
  }
  close() {
    this.closed = true;
  }
  /** Text tokens sent from index `from` on, joined. */
  spoken(from = 0): string {
    return this.sent.slice(from).flatMap((m) => (m.type === "text" ? [m.token] : [])).join("");
  }
  /** Words grouped into utterances (each ends with last: true), empty ones dropped. */
  utterances(): string[] {
    const out: string[] = [];
    let cur = "";
    for (const m of this.sent) {
      if (m.type !== "text") continue;
      cur += m.token;
      if (m.last) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      }
    }
    return out;
  }
  textTokens(from = 0) {
    return this.sent.slice(from).filter((m) => m.type === "text" && m.token.trim()).length;
  }
  ended() {
    return this.sent.find((m) => m.type === "end");
  }
}

export interface CallOptions {
  llm: Llm;
  params?: Record<string, string>;
  from?: string;
  idle?: Partial<IdleOptions>;
  telephony?: Telephony;
  channel?: Channel;
  books?: Books;
}

/** A call driven directly through RelaySession, as Twilio would drive it. Silence handling is off unless asked for. */
export function startCall(o: CallOptions) {
  const books = o.books ?? new Books(() => createDemoLedger(clock));
  const transport = new FakeTransport();
  const pageId = `test-${randomUUID().slice(0, 8)}`;
  const session = new RelaySession({
    books,
    llm: o.llm,
    telephony: o.telephony ?? new Telephony(),
    transport,
    channel: o.channel ?? "phone",
    idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 1, ...o.idle },
  });
  session.handle({
    type: "setup",
    sessionId: `VX${randomUUID().slice(0, 8)}`,
    callSid: `CA${randomUUID().replace(/-/g, "")}`,
    from: o.from ?? `client:web-${pageId}`,
    to: "+15550000000",
    direction: "inbound",
    customParameters: { book: `page:${pageId}`, route: `sim:${pageId}`, ...o.params },
  });
  return {
    session,
    transport,
    books,
    ledger: books.get(`page:${pageId}`),
    pageId,
    say: (text: string) => session.handle({ type: "prompt", voicePrompt: text, lang: "en-US", last: true }),
    keys: (digits: string) => {
      for (const d of digits) session.handle({ type: "dtmf", digit: d });
    },
    interrupt: (heard?: string) => session.handle({ type: "interrupt", utteranceUntilInterrupt: heard ?? "", durationUntilInterruptMs: 500 }),
  };
}

/**
 * The checks the Claude API makes on a conversation: it starts with the
 * caller, no turn is empty, and every tool call is answered by a tool result
 * at the start of the very next message.
 */
export function assertValidHistory(messages: MessageParam[]) {
  assert.ok(messages.length > 0, "history is empty");
  assert.equal(messages[0]!.role, "user", "history must start with the caller");
  messages.forEach((m, i) => {
    const bs = blocks(m);
    assert.ok(bs.length > 0, `message ${i} (${m.role}) is empty`);
    if (m.role === "user") {
      const firstText = bs.findIndex((b) => b.type !== "tool_result");
      const lastResult = bs.map((b) => b.type).lastIndexOf("tool_result");
      assert.ok(firstText === -1 || lastResult < firstText, `message ${i}: tool results must come before text`);
    }
    const uses = bs.filter((b) => b.type === "tool_use").map((b) => String(b.id));
    if (m.role === "assistant" && uses.length) {
      const next = messages[i + 1];
      assert.ok(next && next.role === "user", `message ${i}: tool call with no reply after it`);
      const answered = blocks(next).filter((b) => b.type === "tool_result").map((b) => String(b.tool_use_id));
      assert.deepEqual([...answered].sort(), [...uses].sort(), `message ${i}: every tool call needs exactly one result`);
    }
    if (m.role === "user") {
      for (const r of bs.filter((b) => b.type === "tool_result")) {
        const prev = messages[i - 1];
        assert.ok(prev?.role === "assistant" && blocks(prev).some((b) => b.type === "tool_use" && b.id === r.tool_use_id), `message ${i}: result for an unknown tool call`);
      }
    }
  });
}

/** Earlier messages never change; only the newest caller message may grow (turns merge into it). */
export function assertAppendOnly(prev: MessageParam[], next: MessageParam[]) {
  assert.ok(next.length >= prev.length, "history shrank");
  prev.forEach((m, i) => {
    const n = next[i]!;
    if (i === prev.length - 1 && m.role === "user" && n.role === "user") {
      const a = blocks(m);
      assert.deepEqual(blocks(n).slice(0, a.length), a, `message ${i} was edited, not appended to`);
    } else {
      assert.deepEqual(n, m, `message ${i} was edited`);
    }
  });
}

/** All assistant text in a history. */
export function assistantText(messages: MessageParam[]): string {
  return messages
    .filter((m) => m.role === "assistant")
    .flatMap((m) => blocks(m))
    .flatMap((b) => (b.type === "text" ? [String(b.text)] : []))
    .join(" | ");
}
