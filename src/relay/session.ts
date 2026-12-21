// One live call. Speaks the ConversationRelay protocol (from Twilio, or from the
// browser/CLI simulator, which use the same messages), streams Claude's words
// out token by token, cancels the reply the moment the caller barges in, runs
// tools, and accepts events from other calls (the guarantor's answer).

import { SHARED_BOOK, validBook, type Books } from "../chama/books.ts";
import type { Ledger } from "../chama/ledger.ts";
import type { Lang } from "../chama/money.ts";
import { config } from "../config.ts";
import { bus, type CallRole, type Channel } from "../events.ts";
import { isAbort, type ContentBlockParam, type Llm, type LlmStream, type MessageParam, type ToolResultBlockParam, type ToolUseBlock } from "../agent/llm.ts";
import { SYSTEM_PROMPTS } from "../agent/prompts.ts";
import { runTool, toolsFor } from "../agent/tools.ts";
import { parseRoute, type Telephony } from "../telephony.ts";
import type { CallContext, SessionApi } from "./context.ts";
import type { InboundMessage, OutboundMessage, SetupMessage } from "./protocol.ts";
import { registry } from "./registry.ts";

export interface Transport {
  send(msg: OutboundMessage): void;
  close(): void;
}

export interface SessionDeps {
  books: Books;
  llm: Llm;
  telephony: Telephony;
  transport: Transport;
  channel: Channel;
}

const MAX_TOOL_ROUNDS = 6;

export class RelaySession implements SessionApi {
  ctx!: CallContext;
  /** This call's demo books, chosen at setup from the (server-made) "book" parameter. */
  ledger!: Ledger;
  book = SHARED_BOOK;
  /** When the caller's last words (or keypad digits) arrived, to time the reply. */
  private promptAt = 0;
  private messages: MessageParam[] = [];
  /** Content that should trigger the next reply (caller speech, keypad, platform events). */
  private pending: ContentBlockParam[] = [];
  /** Context to attach to the next reply without triggering one (e.g. "you were interrupted"). */
  private notes: ContentBlockParam[] = [];
  private running = false;
  private again = false;
  private aborted = false;
  private current: LlmStream | null = null;
  private dtmf = "";
  private dtmfTimer: NodeJS.Timeout | null = null;
  private ended = false;
  private firstTurn = true;
  private startedAt = Date.now();

  constructor(private deps: SessionDeps) {}

  // ------------------------------------------------------------------ inbound

  handle(msg: InboundMessage) {
    if (this.ended) return;
    switch (msg.type) {
      case "setup":
        return this.onSetup(msg);
      case "prompt": {
        if (msg.last === false) return; // partial transcript
        const text = msg.voicePrompt?.trim();
        if (!text || !this.ctx) return;
        bus.emit({ type: "transcript", callId: this.ctx.callId, speaker: "caller", text, lang: msg.lang });
        this.promptAt = performance.now();
        this.pending.push({ type: "text", text });
        return void this.kick(true);
      }
      case "interrupt": {
        if (!this.ctx) return;
        const heard = msg.utteranceUntilInterrupt?.trim();
        this.notes.push({
          type: "text",
          text: heard ? `[The caller interrupted you. They only heard: "${heard}"]` : "[The caller interrupted you before hearing your reply.]",
        });
        if (this.running) this.abortTurn();
        return;
      }
      case "dtmf": {
        if (!this.ctx || !/^[0-9*#]$/.test(msg.digit)) return;
        this.dtmf += msg.digit;
        if (this.dtmfTimer) clearTimeout(this.dtmfTimer);
        const flush = () => {
          const digits = this.dtmf.replace(/#$/, "");
          this.dtmf = "";
          if (!digits) return;
          bus.emit({ type: "transcript", callId: this.ctx.callId, speaker: "caller", text: `[keypad ${"•".repeat(digits.length)}]` });
          this.promptAt = performance.now();
          this.pending.push({ type: "text", text: `[Caller typed on the keypad: ${digits.split("").join(" ")}]` });
          void this.kick(true);
        };
        if (msg.digit === "#" || this.dtmf.length >= 4) flush();
        else this.dtmfTimer = setTimeout(flush, 3000);
        return;
      }
      case "error":
        console.warn(`[relay ${this.ctx?.callId ?? "?"}] error from Twilio: ${msg.description}`);
        return;
      default:
        return;
    }
  }

  private onSetup(msg: SetupMessage) {
    const p = msg.customParameters ?? {};
    this.book = validBook(p.book);
    this.ledger = this.deps.books.get(this.book);
    const ledger = this.ledger;
    const role: CallRole = p.role === "guarantor" || p.role === "reminder" ? p.role : "member";
    const expected = p.memberId && ledger.members.some((m) => m.id === p.memberId) ? p.memberId : undefined;
    const callerId = ledger.memberByPhone(msg.from)?.id;
    const lang: Lang = p.lang === "sw" ? "sw" : "en";
    this.ctx = {
      callId: msg.callSid || p.simCallId || `call_${Date.now()}`,
      role,
      channel: this.deps.channel === "sim" ? "sim" : msg.from?.startsWith("client:") ? "browser" : "phone",
      from: msg.from ?? "",
      lang,
      expectedMemberId: expected,
      callerIdMemberId: callerId,
      pinAttempts: 0,
      locked: false,
      loanId: role === "guarantor" ? p.loanId : undefined,
      watchingLoans: new Set(),
      route: parseRoute(p.route),
      greeting: p.greeting ?? "",
    };
    registry.add({ ctx: this.ctx, injectEvent: (t) => this.injectEvent(t) });
    const who = expected ?? callerId;
    bus.emit({
      type: "call",
      callId: this.ctx.callId,
      state: "started",
      role,
      channel: this.ctx.channel,
      direction: role === "member" ? "inbound" : "outbound",
      label: who ? `${ledger.member(who).name}${role === "member" ? "" : ` (${role})`}` : msg.from || "Unknown caller",
      owner: this.owner(),
    });
    if (this.ctx.greeting) bus.emit({ type: "transcript", callId: this.ctx.callId, speaker: "agent", text: this.ctx.greeting, lang });
  }

  /** Another call (or the platform) has news for this caller. */
  injectEvent(text: string) {
    if (this.ended) return;
    this.pending.push({ type: "text", text: `<system_event>${text}</system_event>` });
    void this.kick(false);
  }

  setLanguage(lang: Lang) {
    if (!this.ctx || this.ctx.lang === lang) return;
    this.ctx.lang = lang;
    const code = config.voice[lang].code;
    this.deps.transport.send({ type: "language", ttsLanguage: code, transcriptionLanguage: code });
    bus.emit({ type: "lang", callId: this.ctx.callId, lang });
  }

  close() {
    if (this.ended) return;
    this.ended = true;
    this.abortTurn();
    if (this.dtmfTimer) clearTimeout(this.dtmfTimer);
    if (this.ctx) {
      registry.remove(this.ctx.callId);
      bus.emit({
        type: "call",
        callId: this.ctx.callId,
        state: "ended",
        role: this.ctx.role,
        channel: this.ctx.channel,
        direction: this.ctx.role === "member" ? "inbound" : "outbound",
        label: `${Math.round((Date.now() - this.startedAt) / 1000)}s`,
        owner: this.owner(),
      });
    }
  }

  /** The demo page this call belongs to, so each visitor sees their own calls. */
  private owner(): string | undefined {
    const r = this.ctx.route;
    return r.kind === "sim" ? r.pageId : r.kind === "client" ? r.identity.replace(/^web-/, "") : undefined;
  }

  // ------------------------------------------------------------------ turns

  private abortTurn() {
    this.aborted = true;
    this.current?.abort();
  }

  private async kick(preempt: boolean) {
    if (this.running) {
      if (preempt) this.abortTurn();
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        if (this.pending.length && !this.ended) await this.runTurn();
      } while ((this.again || this.pending.length > 0) && !this.ended);
    } finally {
      this.running = false;
    }
  }

  private contextBlock(): ContentBlockParam {
    const ledger = this.ledger;
    const c = this.ctx;
    const expected = c.expectedMemberId ? ledger.member(c.expectedMemberId) : undefined;
    const byCallerId = c.callerIdMemberId ? ledger.member(c.callerIdMemberId) : undefined;
    const lines = [
      `Chama: ${ledger.rules.name}. Contribution ${ledger.rules.monthlyContribution} shillings a month. Loans at ${ledger.rules.loanMonthlyRate * 100}% a month flat, up to ${ledger.rules.maxLoanMultiple} times savings, 1 to ${ledger.rules.maxLoanMonths} months, one guarantor. Meetings: ${ledger.rules.meeting}.`,
      `Today in Nairobi: ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", dateStyle: "full" }).format(ledger.now())}.`,
      `Call language now: ${c.lang === "sw" ? "Swahili" : "English"}.`,
      c.greeting ? `Greeting already spoken to the caller: "${c.greeting}"` : "",
    ];
    if (c.role === "member") {
      if (expected) lines.push(`The caller chose ${expected.name} on the Chama Line demo page; ask for the PIN to confirm.`);
      else if (byCallerId) lines.push(`Caller ID matches member ${byCallerId.name}; ask for the PIN to confirm.`);
      else lines.push("Caller ID does not match a member; ask for their name and PIN.");
      if (c.route.kind === "none") lines.push("Note: on this call, guarantors may not be reachable by phone; if so the treasurer follows up.");
    } else if (expected) {
      lines.push(`You are calling ${expected.name} (prefers ${expected.lang === "sw" ? "Swahili" : "English"}).`);
    }
    return { type: "text", text: `<call_context>\n${lines.filter(Boolean).join("\n")}\n</call_context>` };
  }

  private appendUser(blocks: ContentBlockParam[]) {
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === "user") {
      const prev: ContentBlockParam[] = typeof last.content === "string" ? [{ type: "text", text: last.content }] : [...last.content];
      last.content = [...prev, ...blocks];
    } else {
      this.messages.push({ role: "user", content: blocks });
    }
  }

  private async runTurn() {
    const { llm, transport } = this.deps;
    this.aborted = false;
    const blocks = [...this.notes.splice(0), ...this.pending.splice(0)];
    if (this.firstTurn) {
      blocks.unshift(this.contextBlock());
      this.firstTurn = false;
    }
    this.appendUser(blocks);

    const triggeredAt = this.promptAt;
    this.promptAt = 0;
    let firstWordAt = 0;
    const system = SYSTEM_PROMPTS[this.ctx.role];
    const tools = toolsFor(this.ctx.role);
    let spokenSegment = "";
    let spokenTurn = "";

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = llm.stream({ system, tools, messages: this.messages });
      this.current = stream;
      spokenSegment = "";
      stream.onText((delta) => {
        if (this.aborted || this.ended) return;
        if (!firstWordAt && delta.trim()) firstWordAt = performance.now();
        spokenSegment += delta;
        transport.send({ type: "text", token: delta, last: false });
      });

      let result;
      try {
        result = await stream.final();
      } catch (err) {
        this.current = null;
        if (this.aborted || isAbort(err)) {
          this.flushTranscript(`${spokenTurn} ${spokenSegment}`, true);
          return;
        }
        console.error(`[relay ${this.ctx.callId}] LLM error`, err);
        const sorry =
          this.ctx.lang === "sw"
            ? "Samahani, nina tatizo kidogo upande wangu. Tafadhali rudia baada ya muda mfupi."
            : "Sorry, I'm having a little trouble on my side. Please say that again in a moment.";
        transport.send({ type: "text", token: sorry, last: true });
        this.flushTranscript(sorry, false);
        return;
      }
      this.current = null;
      if (this.aborted) {
        this.flushTranscript(`${spokenTurn} ${spokenSegment}`, true);
        return;
      }

      // Keep the assistant turn exactly as returned (thinking blocks included).
      this.messages.push({ role: "assistant", content: result.content as ContentBlockParam[] });
      spokenTurn = spokenTurn && spokenSegment ? `${spokenTurn} ${spokenSegment}` : spokenTurn + spokenSegment;

      const toolUses = result.content.filter((b): b is ToolUseBlock => b.type === "tool_use");
      if (result.stopReason === "refusal" && !spokenSegment) {
        const line = this.ctx.lang === "sw" ? "Samahani, siwezi kusaidia na hilo. Kuna jambo lingine la chama?" : "Sorry, I can't help with that one. Is there anything else about your chama?";
        transport.send({ type: "text", token: line, last: true });
        spokenTurn += line;
        break;
      }
      if (result.stopReason !== "tool_use" || toolUses.length === 0) break;

      // Let the filler ("One moment") play while tools run.
      if (spokenSegment.trim()) transport.send({ type: "text", token: "", last: true });

      const results: ToolResultBlockParam[] = await Promise.all(
        toolUses.map(async (tu) => {
          const r = await runTool(tu.name, tu.input, { ledger: this.ledger, telephony: this.deps.telephony, session: this });
          bus.emit({ type: "tool", callId: this.ctx.callId, name: tu.name, ok: r.ok, summary: r.summary });
          return { type: "tool_result", tool_use_id: tu.id, content: r.content, ...(r.ok ? {} : { is_error: true }) } as ToolResultBlockParam;
        }),
      );
      // Always pair tool_use with tool_result, even if the caller barged in meanwhile.
      this.messages.push({ role: "user", content: results });
      if (this.aborted || this.ended) {
        this.flushTranscript(spokenTurn, true);
        return;
      }
      if (this.ctx.endRequested) break;
    }

    transport.send({ type: "text", token: "", last: true });
    this.flushTranscript(spokenTurn, false, triggeredAt && firstWordAt ? Math.round(firstWordAt - triggeredAt) : undefined);

    if (this.ctx.endRequested && !this.ended) {
      // Give the goodbye time to play before handing the call back.
      const wait = Math.min(9000, 600 + spokenSegment.length * 60);
      const reason = this.ctx.endRequested.reason;
      setTimeout(() => {
        if (this.ended) return;
        transport.send({ type: "end", handoffData: JSON.stringify({ reason, verifiedMember: this.ctx.verifiedMemberId ?? null }) });
        this.close();
        transport.close();
      }, wait);
    }
  }

  private flushTranscript(text: string, interrupted: boolean, firstWordMs?: number) {
    const t = text.trim();
    if (!t) return;
    bus.emit({ type: "transcript", callId: this.ctx.callId, speaker: "agent", text: interrupted ? `${t} …` : t, lang: this.ctx.lang, ...(firstWordMs ? { firstWordMs } : {}) });
  }
}
