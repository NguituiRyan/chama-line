// One live call. Speaks the ConversationRelay protocol (from Twilio, or from the
// browser/CLI simulator, which use the same messages), streams Claude's words
// out token by token, cancels the reply the moment the caller barges in, runs
// tools, and accepts events from other calls (the guarantor's answer).

import { SHARED_BOOK, validBook, type Books } from "../chama/books.ts";
import type { Ledger } from "../chama/ledger.ts";
import type { Lang } from "../chama/money.ts";
import { config } from "../config.ts";
import { bus, maskNumber, type CallRole, type Channel, type LiveEvent } from "../events.ts";
import { isAbort, type ContentBlockParam, type Llm, type LlmResult, type LlmStream, type MessageParam, type ToolResultBlockParam, type ToolUseBlock } from "../agent/llm.ts";
import { SYSTEM_PROMPTS } from "../agent/prompts.ts";
import { runTool, toolsFor } from "../agent/tools.ts";
import { parseRoute, type Telephony } from "../telephony.ts";
import type { CallContext, SessionApi } from "./context.ts";
import type { InboundMessage, InfoMessage, OutboundMessage, SetupMessage } from "./protocol.ts";
import { registry } from "./registry.ts";

export interface Transport {
  send(msg: OutboundMessage): void;
  close(): void;
}

/** What to do when the caller goes quiet. See config.idle. */
export interface IdleOptions {
  /** Silence after Chama Line's voice stops before "Are you still there?"; 0 turns silence handling off. */
  nudgeMs: number;
  /** Further silence after that question before a goodbye and hang-up. */
  hangupMs: number;
  /** Estimated speaking time per character sent to the voice. */
  msPerChar: number;
}

export interface SessionDeps {
  books: Books;
  llm: Llm;
  telephony: Telephony;
  transport: Transport;
  channel: Channel;
  /** Defaults to config.idle (off on the simulator unless IDLE_SIM=1). */
  idle?: IdleOptions;
}

const MAX_TOOL_ROUNDS = 6;
/** One caller turn longer than this (about a minute of speech) is cut, so a runaway transcript can't flood the model. */
export const MAX_PROMPT_CHARS = 1000;
/** The voice takes a moment to start when it was quiet. */
const VOICE_START_MS = 300;
/** Hold the silence timer for at most this long while a guarantor's phone call is under way. */
const GUARANTOR_WAIT_MAX_MS = 4 * 60_000;
/** While the page has this call on hold, how often to check whether the hold is over. */
const HOLD_CHECK_MS = 1_000;

/** Fixed lines the server says itself, without the model. */
export const LINES: Record<string, Record<Lang, string>> = {
  stillThere: { en: "Are you still there?", sw: "Bado uko hapo?" },
  idleBye: {
    en: "I can't hear you, so I'll end the call now. Please call again any time. Goodbye.",
    sw: "Sikusikii, kwa hivyo nitakata simu sasa. Karibu upige tena wakati wowote. Kwaheri.",
  },
  trouble: {
    en: "Sorry, I'm having a little trouble on my side. Please say that again in a moment.",
    sw: "Samahani, nina tatizo kidogo upande wangu. Tafadhali rudia baada ya muda mfupi.",
  },
  refusal: {
    en: "Sorry, I can't help with that one. Is there anything else about your chama?",
    sw: "Samahani, siwezi kusaidia na hilo. Kuna jambo lingine kuhusu chama?",
  },
  sayAgain: { en: "Sorry, could you say that again?", sw: "Samahani, unaweza kurudia?" },
  locked: {
    en: "I'm sorry, that's too many wrong PINs, so I can't go on with this call. The treasurer has been told. Goodbye.",
    sw: "Samahani, PIN imekosewa mara nyingi, kwa hivyo siwezi kuendelea. Mweka hazina amejulishwa. Kwaheri.",
  },
};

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
  /** Estimate of when Chama Line's voice falls silent (performance.now() time). */
  private speechEndsAt = 0;
  private idleTimer: NodeJS.Timeout | null = null;
  /** 0: next silence gets "Are you still there?"; 1: next silence ends the call. */
  private idleStage: 0 | 1 = 0;
  /** The last silence check found the call on hold. */
  private wasHeld = false;
  private endTimer: NodeJS.Timeout | null = null;
  /** Words the caller said while on hold (see onHold), and the timer watching for the hold to end. */
  private heldWords: string[] = [];
  private holdTimer: NodeJS.Timeout | null = null;
  private readonly idle: IdleOptions;
  private afterCallFns: Array<() => void> = [];

  constructor(private deps: SessionDeps) {
    this.idle = deps.idle ?? (deps.channel === "sim" && !config.idle.sim ? { ...config.idle, nudgeMs: 0 } : config.idle);
  }

  /** True while a reply is being written or its tools are running. */
  get busy(): boolean {
    return this.running;
  }

  /** Timers this call still holds (for leak tests). */
  get timersPending(): number {
    return [this.dtmfTimer, this.idleTimer, this.endTimer, this.holdTimer].filter(Boolean).length;
  }

  // ------------------------------------------------------------------ inbound

  handle(msg: InboundMessage) {
    if (this.ended) return;
    if (msg.type === "setup") {
      // One setup per call. A second one (a buggy or hostile simulator client) must not swap the books or the role.
      if (this.ctx) return void console.warn(`[relay ${this.ctx.callId}] ignored a second setup message`);
      return this.onSetup(msg);
    }
    if (!this.ctx) return;
    switch (msg.type) {
      case "prompt": {
        if (this.ctx.endRequested) return; // already saying goodbye
        const text = msg.voicePrompt.trim();
        if (msg.last === false) {
          // A partial transcript (partialPrompts="true"): the caller is mid-sentence, so this isn't silence.
          if (text) this.callerActive();
          return;
        }
        if (!text) return;
        this.callerActive();
        const said = text.length > MAX_PROMPT_CHARS ? `${text.slice(0, MAX_PROMPT_CHARS)} [the rest of this very long turn was cut off]` : text;
        this.emit({ type: "transcript", callId: this.ctx.callId, speaker: "caller", text: said, lang: msg.lang });
        if (this.onHold()) return this.deferWhileHeld(said);
        this.promptAt = performance.now();
        this.pending.push({ type: "text", text: said });
        return void this.kick(true);
      }
      case "interrupt": {
        const heard = msg.utteranceUntilInterrupt?.trim();
        this.speechEndsAt = performance.now(); // Twilio has stopped the voice
        if (this.ctx.endRequested) return; // talking over the goodbye doesn't reopen the call
        this.notes.push({
          type: "text",
          text: heard ? `[The caller interrupted you. They only heard: "${heard}"]` : "[The caller interrupted you before hearing your reply.]",
        });
        if (this.running) this.abortTurn();
        this.callerActive();
        return;
      }
      case "dtmf": {
        // Keys pressed on hold (see onHold) are ignored: there is nothing to type while phone 2 is in a call.
        if (this.ctx.endRequested || !/^[0-9*#]$/.test(msg.digit) || this.onHold()) return;
        // Keys pressed over the voice stop it (interruptible="any"); stop the reply being written too.
        if (!this.dtmf && (this.running || this.speechEndsAt > performance.now())) {
          this.notes.push({ type: "text", text: "[The caller started pressing keys while you were speaking, so your voice stopped.]" });
          if (this.running) this.abortTurn();
        }
        this.callerActive();
        this.dtmf += msg.digit;
        if (this.dtmfTimer) clearTimeout(this.dtmfTimer);
        this.dtmfTimer = null;
        const flush = () => {
          this.dtmfTimer = null;
          const digits = this.dtmf.replace(/#$/, "");
          this.dtmf = "";
          if (!digits || this.ended) return;
          this.emit({ type: "transcript", callId: this.ctx.callId, speaker: "caller", text: `[keypad ${"•".repeat(digits.length)}]` });
          this.promptAt = performance.now();
          this.pending.push({ type: "text", text: `[Caller typed on the keypad: ${digits.split("").join(" ")}]` });
          void this.kick(true);
        };
        if (msg.digit === "#" || this.dtmf.length >= 4) flush();
        else this.dtmfTimer = setTimeout(flush, 3000);
        return;
      }
      case "error":
        console.warn(`[relay ${this.ctx.callId}] error from Twilio: ${msg.description}`);
        return;
      case "info":
        return this.onInfo(msg);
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
    registry.add({ ctx: this.ctx, injectEvent: (t) => this.injectEvent(t), owner: this.owner() });
    const who = expected ?? callerId;
    this.emit({
      type: "call",
      callId: this.ctx.callId,
      state: "started",
      role,
      channel: this.ctx.channel,
      direction: role === "member" ? "inbound" : "outbound",
      label: who ? `${ledger.member(who).name}${role === "member" ? "" : ` (${role})`}` : maskNumber(msg.from) || "Unknown caller",
      owner: this.owner(),
    });
    if (this.ctx.greeting) {
      this.emit({ type: "transcript", callId: this.ctx.callId, speaker: "agent", text: this.ctx.greeting, lang });
      // Twilio (or the simulator) speaks the greeting as the call connects.
      this.voiceQueued(this.ctx.greeting);
    }
    this.armIdle(0);
  }

  /** Speaker events (only if the TwiML asked for them) say exactly when the voice stops. */
  private onInfo(msg: InfoMessage) {
    if (msg.name === "agentSpeaking" && msg.value === "off") {
      this.speechEndsAt = performance.now();
      if (this.idleTimer) this.armIdle(this.idleStage);
    } else if (msg.name === "clientSpeaking") {
      if (msg.value === "on") this.clearIdle();
      else if (msg.value === "off" && !this.running) this.armIdle(0);
    }
  }

  /** Another call (or the platform) has news for this caller. */
  injectEvent(text: string) {
    if (this.ended || !this.ctx || this.ctx.endRequested) return;
    this.ctx.awaitingGuarantorSince = undefined;
    // Words said on hold go with the news, so the caller gets one reply, not two.
    const held = this.takeHeldWords();
    if (held) this.notes.push(held);
    this.pending.push({ type: "text", text: `<system_event>${text}</system_event>` });
    void this.kick(false);
  }

  /**
   * True while a newer call on this call's demo page is live: phone 2 is in a guarantor or
   * reminder call, so this caller is on hold. The page holds its own browser and simulated
   * phones (their audio stops). A "Call me" call to a real mobile can't be held by the page,
   * so the server holds it: nothing is said over the other call, words the caller says wait
   * (deferWhileHeld), keys are ignored, and the silence timer waits (onIdle).
   */
  private onHold(): boolean {
    return registry.heldByNewerCall(this.ctx.callId);
  }

  /** Keeps words said on hold until the hold ends; they are answered then, or go with the news that ends it. */
  private deferWhileHeld(said: string) {
    this.heldWords.push(said);
    if (this.holdTimer) return;
    const check = () => {
      this.holdTimer = null;
      if (this.ended) return;
      if (this.onHold()) {
        this.holdTimer = setTimeout(check, HOLD_CHECK_MS);
        return;
      }
      const held = this.takeHeldWords();
      if (!held) return; // they went out with the guarantor's news
      this.promptAt = performance.now();
      this.pending.push(held);
      void this.kick(false);
    };
    this.holdTimer = setTimeout(check, HOLD_CHECK_MS);
  }

  private takeHeldWords(): ContentBlockParam | null {
    if (!this.heldWords.length) return null;
    const words = this.heldWords.splice(0).map((w) => `"${w}"`).join(", then ");
    return { type: "text", text: `[While this call was on hold for the call on the other phone, the caller said: ${words}]` };
  }

  setLanguage(lang: Lang) {
    if (!this.ctx || this.ctx.lang === lang) return;
    this.ctx.lang = lang;
    const code = config.voice[lang].code;
    this.deps.transport.send({ type: "language", ttsLanguage: code, transcriptionLanguage: code });
    this.emit({ type: "lang", callId: this.ctx.callId, lang });
  }

  close() {
    if (this.ended) return;
    this.ended = true;
    this.abortTurn();
    for (const t of [this.dtmfTimer, this.idleTimer, this.endTimer, this.holdTimer]) if (t) clearTimeout(t);
    this.dtmfTimer = this.idleTimer = this.endTimer = this.holdTimer = null;
    if (this.ctx) {
      registry.remove(this.ctx.callId);
      for (const fn of this.afterCallFns.splice(0)) fn();
      this.emit({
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

  /**
   * Runs fn when this call ends. If it is still going after maxWaitMs (a
   * chatty guarantor), fn runs then, but only once this call's voice has
   * stopped and no reply is being written, so the news never plays over it.
   * At the latest it runs when the call closes (calls are capped at MAX_CALL_SECONDS).
   */
  afterCall(fn: () => void, maxWaitMs = 90_000) {
    let done = false;
    let timer: NodeJS.Timeout | undefined;
    const once = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn();
    };
    const atDeadline = () => {
      const speakingFor = this.speechEndsAt - performance.now();
      if (this.ended || (!this.running && speakingFor <= 0)) return once();
      timer = setTimeout(atDeadline, Math.max(250, speakingFor));
      timer.unref?.();
    };
    if (this.ended) return once();
    timer = setTimeout(atDeadline, maxWaitMs);
    timer.unref?.();
    this.afterCallFns.push(once);
  }

  /** Every event about this call carries its page, so only that page sees the details. */
  private emit(e: LiveEvent) {
    bus.emit({ ...e, owner: this.owner() } as LiveEvent);
  }

  /**
   * The demo page this call belongs to, so each visitor sees their own calls.
   * The books say it best: a browser call, a "Call me" call to the visitor's
   * mobile and the calls Chama Line places for them all use the page's books.
   * Someone who dials the number gets books of their own and no page.
   */
  private owner(): string | undefined {
    if (this.book.startsWith("page:")) return this.book.slice("page:".length);
    const r = this.ctx.route;
    return r.kind === "sim" ? r.pageId : r.kind === "client" ? r.identity.replace(/^web-/, "") : undefined;
  }

  // ------------------------------------------------------------------ voice and silence

  /** Text sent to the voice: it plays after whatever is already queued. */
  private voiceQueued(text: string) {
    if (!text) return;
    const now = performance.now();
    const start = this.speechEndsAt > now ? this.speechEndsAt : now + VOICE_START_MS;
    this.speechEndsAt = start + text.length * this.idle.msPerChar;
  }

  private say(token: string, last: boolean) {
    this.deps.transport.send({ type: "text", token, last });
    this.voiceQueued(token);
  }

  private clearIdle() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  /** Starts the silence timer, counted from when the voice should fall quiet. */
  private armIdle(stage: 0 | 1) {
    this.clearIdle();
    this.idleStage = stage;
    this.wasHeld = false;
    if (!this.idle.nudgeMs || this.ended || !this.ctx || this.ctx.endRequested) return;
    const quietIn = Math.max(0, this.speechEndsAt - performance.now());
    this.idleTimer = setTimeout(() => this.onIdle(), quietIn + (stage === 0 ? this.idle.nudgeMs : this.idle.hangupMs));
  }

  /**
   * The caller spoke or pressed a key: the silence count starts again. Twilio only
   * passes on speech or keys while Chama Line is quiet, or after stopping its voice
   * for them (reportInputDuringAgentSpeech="none", interruptible="any"), so the voice
   * is quiet now.
   */
  private callerActive() {
    this.speechEndsAt = Math.min(this.speechEndsAt, performance.now());
    this.armIdle(0);
  }

  private onIdle() {
    this.idleTimer = null;
    if (this.ended || this.ctx.endRequested) return;
    // A reply is being written, or keypad digits are about to be read: not silence. The turn re-arms when it ends.
    if (this.running || this.dtmf) return;
    const since = this.ctx.awaitingGuarantorSince;
    if (since && Date.now() - since < GUARANTOR_WAIT_MAX_MS) return this.armIdle(this.idleStage); // the member was asked to hold
    // The page has put this call on hold to answer phone 2: check again shortly, and
    // once the hold is over, count the silence afresh from then.
    if (registry.heldByNewerCall(this.ctx.callId)) {
      this.wasHeld = true;
      this.idleTimer = setTimeout(() => this.onIdle(), HOLD_CHECK_MS);
      return;
    }
    if (this.wasHeld) return this.armIdle(0);
    const lang = this.ctx.lang;
    if (this.idleStage === 0) {
      const line = LINES.stillThere![lang];
      this.say(line, true);
      this.flushTranscript(line, false);
      this.notes.push({ type: "text", text: `[The caller had been silent for a while, so Chama Line asked: "${line}"]` });
      return this.armIdle(1);
    }
    const bye = LINES.idleBye![lang];
    this.say(bye, true);
    this.flushTranscript(bye, false);
    this.ctx.endRequested = { reason: "caller silent" };
    this.scheduleEnd();
  }

  /** Hands the call back to Twilio once the goodbye has had time to play. */
  private scheduleEnd() {
    if (this.endTimer || this.ended) return;
    this.clearIdle();
    const wait = Math.min(12_000, Math.max(0, this.speechEndsAt - performance.now()) + 500);
    const reason = this.ctx.endRequested?.reason ?? "ended";
    this.endTimer = setTimeout(() => {
      this.endTimer = null;
      if (this.ended) return;
      this.deps.transport.send({ type: "end", handoffData: JSON.stringify({ reason, verifiedMember: this.ctx.verifiedMemberId ?? null }) });
      this.close();
      this.deps.transport.close();
    }, wait);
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
    } catch (err) {
      console.error(`[relay ${this.ctx.callId}] turn failed`, err);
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
      else if (byCallerId) lines.push(`Caller ID matches member ${byCallerId.name}; ask for the PIN to confirm. Phones are often shared: if the caller says they are someone else, pass that name to identify_member.`);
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
    const lang = () => this.ctx.lang;
    const system = SYSTEM_PROMPTS[this.ctx.role];
    const tools = toolsFor(this.ctx.role);
    /** Everything the caller has been sent this turn, across tool rounds. */
    let spokenTurn = "";
    /** What the last model round said (after any tools ran). */
    let lastSegment = "";
    const add = (seg: string) => (spokenTurn = spokenTurn && seg ? `${spokenTurn} ${seg}` : spokenTurn + seg);

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = this.deps.llm.stream({ system, tools, messages: this.messages });
      this.current = stream;
      let segment = "";
      stream.onText((delta) => {
        if (this.aborted || this.ended) return;
        if (!firstWordAt && delta.trim()) firstWordAt = performance.now();
        segment += delta;
        this.say(delta, false);
      });

      let result: LlmResult;
      try {
        result = await stream.final();
      } catch (err) {
        this.current = null;
        add(segment);
        if (this.aborted || this.ended || isAbort(err)) return this.stopped(spokenTurn);
        console.error(`[relay ${this.ctx.callId}] LLM error`, err);
        return this.giveUp(spokenTurn, LINES.trouble![lang()], "Your last reply failed on our side and was not saved.");
      }
      this.current = null;
      add(segment);
      lastSegment = segment;
      if (this.aborted || this.ended) return this.stopped(spokenTurn);

      const stop = result.stopReason;
      const toolUses = result.content.filter((b): b is ToolUseBlock => b.type === "tool_use");
      // A refused or cut-off reply stays out of the history: a cut-off one can end in a half-written tool call,
      // and a refused one is discarded. The next turn is told what the caller heard instead.
      if (stop === "refusal") return this.giveUp(spokenTurn, LINES.refusal![lang()], "Your last reply was declined by a safety check and not saved.");
      if (stop === "max_tokens" || stop === "model_context_window_exceeded" || (toolUses.length > 0 && stop !== "tool_use")) {
        return this.giveUp(spokenTurn, LINES.trouble![lang()], "Your last reply was cut off and not saved.");
      }

      // Keep the assistant turn exactly as returned (thinking blocks included). A turn with no words and no
      // tool call is left out: there is nothing to keep, and the API refuses empty assistant turns.
      if (segment.trim() || toolUses.length || result.content.some((b) => b.type === "text" && b.text.trim())) {
        this.messages.push({ role: "assistant", content: result.content as ContentBlockParam[] });
      }
      if (stop !== "tool_use" || toolUses.length === 0) break;

      // Let the filler ("One moment") play while tools run.
      if (segment.trim()) this.deps.transport.send({ type: "text", token: "", last: true });

      const results: ToolResultBlockParam[] = await Promise.all(
        toolUses.map(async (tu) => {
          const r = await runTool(tu.name, tu.input, { ledger: this.ledger, telephony: this.deps.telephony, session: this });
          this.emit({ type: "tool", callId: this.ctx.callId, name: tu.name, ok: r.ok, summary: r.summary });
          return { type: "tool_result", tool_use_id: tu.id, content: r.content, ...(r.ok ? {} : { is_error: true }) } as ToolResultBlockParam;
        }),
      );
      // Always pair tool_use with tool_result, even if the caller barged in meanwhile.
      this.messages.push({ role: "user", content: results });
      if (this.aborted || this.ended) return this.stopped(spokenTurn);
      if (this.ctx.endRequested) break;
    }

    // Server-side backstop: a locked call ends even if the model forgot to call end_call.
    if (this.ctx.locked && !this.ctx.endRequested) {
      if (!lastSegment.trim()) {
        const line = LINES.locked![lang()];
        this.say(line, false);
        add(line);
      }
      this.ctx.endRequested = { reason: "pin locked" };
    }
    // Someone who spoke is never met with silence.
    if (!spokenTurn.trim() && triggeredAt && !this.ctx.endRequested) {
      const line = LINES.sayAgain![lang()];
      this.say(line, false);
      add(line);
      this.notes.push({ type: "text", text: `[Your last reply had no words, so Chama Line said: "${line}"]` });
    }

    this.deps.transport.send({ type: "text", token: "", last: true });
    this.flushTranscript(spokenTurn, false, triggeredAt && firstWordAt ? Math.round(firstWordAt - triggeredAt) : undefined);
    if (this.ctx.endRequested) this.scheduleEnd();
    else this.armIdle(0);
  }

  /** A turn cut short by the caller (or by hanging up). A goodbye already decided still ends the call. */
  private stopped(spokenSoFar: string) {
    this.flushTranscript(spokenSoFar, true);
    if (this.ctx.endRequested) this.scheduleEnd();
  }

  /** Ends a turn whose model output can't be used: says a fixed line, and tells the model next turn what was heard. */
  private giveUp(spokenSoFar: string, line: string, why: string) {
    this.say(line, true);
    const heard = spokenSoFar.trim() ? `${spokenSoFar.trim()} ${line}` : line;
    this.flushTranscript(heard, false);
    this.notes.push({ type: "text", text: `[${why} The caller heard: "${heard}"]` });
    this.armIdle(0);
  }

  private flushTranscript(text: string, interrupted: boolean, firstWordMs?: number) {
    const t = text.trim();
    if (!t) return;
    this.emit({ type: "transcript", callId: this.ctx.callId, speaker: "agent", text: interrupted ? `${t} …` : t, lang: this.ctx.lang, ...(firstWordMs ? { firstWordMs } : {}) });
  }
}
