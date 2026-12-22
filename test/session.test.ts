// Whole-call behaviour with no network: interruptions, silence, protocol edge
// cases, wrong PINs and wrong callers, and model failures. The brain is a
// script (see helpers.ts), so timing and failures are exact.

import { test } from "node:test";
import assert from "node:assert/strict";
import { FallbackLlm } from "../src/agent/fallback.ts";
import { SYSTEM_PROMPTS } from "../src/agent/prompts.ts";
import { toolsFor } from "../src/agent/tools.ts";
import { bus } from "../src/events.ts";
import { parseInbound } from "../src/relay/protocol.ts";
import { LINES, MAX_PROMPT_CHARS } from "../src/relay/session.ts";
import { Telephony, type OutboundCall } from "../src/telephony.ts";
import { ScriptLlm, assertAppendOnly, assertValidHistory, assistantText, blocks, sleep, startCall, waitFor, type Step } from "./helpers.ts";

const LONG = "Your savings are fifteen thousand shillings, you are not behind on anything, and your next contribution of two thousand shillings is due on Saturday.";
const verify = (pin = "1234", name?: string): Step => ({ text: "One moment.", tools: [{ name: "identify_member", input: { pin, ...(name ? { name } : {}) } }] });

/** Checks every request the brain received: valid for the API, and each one extends the last. */
function checkHistory(llm: ScriptLlm) {
  llm.requests.forEach((r, i) => {
    assertValidHistory(r.messages);
    if (i > 0) assertAppendOnly(llm.requests[i - 1]!.messages, r.messages);
  });
}

// ------------------------------------------------------------------ interruptions

test("interrupted mid-sentence: the voice stops, the next turn knows what was heard, history stays valid", async () => {
  const llm = new ScriptLlm([{ text: LONG, wordMs: 15 }, { text: "Sure, go ahead." }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" } });
  c.say("What's my balance?");
  await waitFor(() => c.transport.textTokens() >= 4, 2000, "some words");
  c.interrupt("Your savings are fifteen");
  await waitFor(() => llm.aborts === 1, 1000, "abort");
  const sentAtInterrupt = c.transport.textTokens();
  await sleep(120);
  assert.equal(c.transport.textTokens(), sentAtInterrupt, "no words after the interruption");
  assert.ok(!c.transport.spoken().includes("Saturday"), "the rest of the reply was never sent");

  c.say("Wait, and my loan?");
  await waitFor(() => llm.requests.length === 2, 1000, "second request");
  const note = llm.lastUserTexts().join("\n");
  assert.match(note, /interrupted you\. They only heard: "Your savings are fifteen"/);
  assert.match(note, /Wait, and my loan\?/);
  assert.ok(!assistantText(llm.requests[1]!.messages).includes("Saturday"), "an unfinished reply is not kept as if it had been said");
  checkHistory(llm);
  c.session.close();
});

class SlowTelephony extends Telephony {
  calls: OutboundCall[] = [];
  override async placeCall(call: OutboundCall) {
    this.calls.push(call);
    await sleep(150);
    return { id: "sim_slow", mode: "sim" as const };
  }
}

test("interrupted while a tool runs: the tool finishes, its result is paired, the next turn is told", async () => {
  const telephony = new SlowTelephony();
  const llm = new ScriptLlm([
    verify(),
    { text: "Thanks Wanjiru, you're verified." },
    { text: "Let me set that up and call Akinyi.", tools: [{ name: "request_loan", input: { amount: 20000, months: 3, guarantor_name: "Akinyi" } }] },
    { text: "I've asked Akinyi; please hold." },
    { text: "Yes, I'm here." },
  ]);
  const c = startCall({ llm, telephony, params: { memberId: "wanjiru" } });
  const loansBefore = c.ledger.loans.length;
  c.say("My PIN is 1 2 3 4");
  await waitFor(() => llm.requests.length === 2 && c.transport.spoken().includes("verified"), 2000, "verified");
  c.say("Borrow twenty thousand over three months, Akinyi is my guarantor");
  await waitFor(() => telephony.calls.length === 1, 2000, "guarantor call started");
  c.interrupt("Let me set that up");
  await sleep(250); // the slow call finishes
  assert.equal(llm.requests.length, 3, "no new model turn after the interruption until the caller speaks");
  assert.equal(c.ledger.loans.length, loansBefore + 1, "the loan the caller asked for was still created");

  c.say("Hello?");
  await waitFor(() => llm.requests.length === 4, 1000, "next turn");
  const last = llm.requests[3]!.messages;
  const toolResults = last.flatMap((m) => blocks(m)).filter((b) => b.type === "tool_result");
  assert.equal(toolResults.length, 2, "both tool calls have results");
  assert.match(llm.lastUserTexts().join("\n"), /interrupted you\. They only heard: "Let me set that up"/);
  checkHistory(llm);
  c.session.close();
});

test("two interruptions in a row both reach the next turn; one abort is enough", async () => {
  const llm = new ScriptLlm([{ text: LONG, wordMs: 15 }, { text: "Of course." }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" } });
  c.say("Balance please");
  await waitFor(() => c.transport.textTokens() >= 3, 2000, "words");
  c.interrupt("Your savings");
  c.interrupt("");
  await waitFor(() => llm.aborts === 1, 1000, "abort");
  c.say("Sorry, say that again slowly");
  await waitFor(() => llm.requests.length === 2, 1000, "second request");
  const texts = llm.lastUserTexts().join("\n");
  assert.match(texts, /They only heard: "Your savings"/);
  assert.match(texts, /interrupted you before hearing your reply/);
  assert.equal(llm.aborts, 1);
  checkHistory(llm);
  c.session.close();
});

test("interrupted just as the turn ends: before it is complete, and just after", async () => {
  const llm = new ScriptLlm([
    { text: "Your savings are fifteen thousand.", finishDelayMs: 400 },
    { text: "Yes?" },
    { text: "Anything else?" },
  ]);
  const c = startCall({ llm, params: { memberId: "wanjiru" } });
  c.say("Balance?");
  await waitFor(() => c.transport.spoken().includes("thousand."), 1000, "all words sent");
  c.interrupt("Your savings are fifteen thousand.");
  await waitFor(() => llm.aborts === 1, 1000, "abort");
  c.say("Okay");
  await waitFor(() => c.transport.spoken().includes("Yes?") && !c.session.busy, 1000, "reply complete");
  // The second reply completed; now the caller talks over its last word.
  c.interrupt("Yes");
  c.say("Thanks");
  await waitFor(() => llm.requests.length === 3, 1000, "third request");
  assert.match(llm.lastUserTexts(1).join("\n"), /They only heard: "Your savings are fifteen thousand\."/);
  assert.match(llm.lastUserTexts(2).join("\n"), /They only heard: "Yes"/);
  assert.ok(assistantText(llm.requests[2]!.messages).includes("Yes?"), "a completed reply stays in the history");
  checkHistory(llm);
  c.session.close();
});

// ------------------------------------------------------------------ silence

test("a silent caller is asked if they are still there, then told goodbye, then the call ends", async () => {
  const llm = new ScriptLlm([]);
  const c = startCall({ llm, params: { greeting: "Hello, this is Chama Line." }, idle: { nudgeMs: 60, hangupMs: 60, msPerChar: 0 } });
  await waitFor(() => c.transport.ended(), 3000, "end");
  assert.deepEqual(c.transport.utterances(), [LINES.stillThere!.en, LINES.idleBye!.en]);
  assert.match(String(c.transport.ended()!.type === "end" && c.transport.ended()!.handoffData), /caller silent/);
  assert.ok(c.transport.closed);
  assert.equal(llm.requests.length, 0, "no model call is spent on silence");
  assert.equal(c.session.timersPending, 0);
});

test("silence handling speaks the call's language", async () => {
  const c = startCall({ llm: new ScriptLlm([]), params: { lang: "sw" }, idle: { nudgeMs: 40, hangupMs: 40, msPerChar: 0 } });
  await waitFor(() => c.transport.ended(), 3000, "end");
  assert.deepEqual(c.transport.utterances(), [LINES.stillThere!.sw, LINES.idleBye!.sw]);
});

test("answering the nudge keeps the call going; the model hears that it asked", async () => {
  const llm = new ScriptLlm([{ text: "Great, what would you like to know?" }]);
  const c = startCall({ llm, idle: { nudgeMs: 60, hangupMs: 250, msPerChar: 0 } });
  await waitFor(() => c.transport.spoken().includes(LINES.stillThere!.en), 2000, "nudge");
  c.say("Yes I'm here");
  await waitFor(() => llm.requests.length === 1, 1000, "reply");
  assert.match(llm.lastUserTexts().join("\n"), /silent for a while, so Chama Line asked: "Are you still there\?"/);
  await sleep(450);
  assert.equal(c.transport.ended(), undefined, "no hang-up after the caller answered");
  c.session.close();
  assert.equal(c.session.timersPending, 0);
});

test("silence is counted from when the voice should finish, not from when the text was sent", async () => {
  const llm = new ScriptLlm([{ text: "x".repeat(100) }]);
  // 100 characters at 6 ms each: about 0.9 s of speech (with the voice's start-up time).
  const c = startCall({ llm, idle: { nudgeMs: 100, hangupMs: 5000, msPerChar: 6 } });
  c.say("Tell me everything");
  await waitFor(() => c.transport.spoken().includes("xxx"), 1000, "reply");
  await sleep(500);
  assert.ok(!c.transport.spoken().includes(LINES.stillThere!.en), "no nudge while the reply is still playing");
  await waitFor(() => c.transport.spoken().includes(LINES.stillThere!.en), 2000, "nudge after playback");
  c.session.close();
});

test("a slow reply is not mistaken for a silent caller", async () => {
  const llm = new ScriptLlm([{ text: "Here you go.", delayMs: 400 }]);
  const c = startCall({ llm, idle: { nudgeMs: 50, hangupMs: 50, msPerChar: 0 } });
  c.say("Balance?");
  await waitFor(() => c.transport.spoken().includes("Here you go."), 2000, "reply");
  assert.ok(!c.transport.spoken().includes(LINES.stillThere!.en));
  c.session.close();
});

test("speaker events, when enabled, say exactly when the voice stopped", async () => {
  const llm = new ScriptLlm([{ text: "y".repeat(200) }]);
  const c = startCall({ llm, idle: { nudgeMs: 80, hangupMs: 5000, msPerChar: 50 } }); // estimate: 10 s of speech
  c.say("Go on");
  await waitFor(() => c.transport.spoken().includes("yyy"), 1000, "reply");
  await sleep(20);
  c.session.handle({ type: "info", name: "agentSpeaking", value: "off" });
  await waitFor(() => c.transport.spoken().includes(LINES.stillThere!.en), 1000, "nudge soon after the voice stopped");
  c.session.close();
});

test("a call the page has put on hold (phone 2 answered) is not asked if it is still there", async () => {
  const llm = new ScriptLlm([]);
  const a = startCall({ llm, params: { greeting: "Hello." }, idle: { nudgeMs: 150, hangupMs: 150, msPerChar: 0 } });
  // The page answers phone 2: a reminder call on the same page, newer than phone 1's call.
  const b = startCall({ llm: new ScriptLlm([]), books: a.books, params: { book: `page:${a.pageId}`, route: `sim:${a.pageId}`, role: "reminder", memberId: "mutua" } });
  await sleep(1200);
  assert.ok(!a.transport.spoken().includes(LINES.stillThere!.en), "no nudge over the call on phone 2");
  assert.equal(a.transport.ended(), undefined, "and no hang-up");
  const holdOver = performance.now();
  b.session.close();
  await waitFor(() => a.transport.spoken().includes(LINES.stillThere!.en), 3000, "nudge once the hold is over");
  assert.ok(performance.now() - holdOver >= 140, "silence is counted afresh from the end of the hold");
  a.session.close();
  assert.equal(a.session.timersPending, 0);
});

test("a call on another visitor's page does not put this call on hold", async () => {
  const a = startCall({ llm: new ScriptLlm([]), idle: { nudgeMs: 120, hangupMs: 5000, msPerChar: 0 } });
  const other = startCall({ llm: new ScriptLlm([]), params: { role: "reminder", memberId: "mutua" } }); // its own page
  await waitFor(() => a.transport.spoken().includes(LINES.stillThere!.en), 2000, "nudge as usual");
  a.session.close();
  other.session.close();
});

test("a 'Call me' call to a visitor's mobile belongs to their page: its events carry the page", async () => {
  const seen: Array<{ type: string; owner?: string }> = [];
  const off = bus.on((e) => void seen.push(e as { type: string; owner?: string }));
  // From a real mobile number, with the page's books (what /api/call-me sets) and no route given.
  const c = startCall({ llm: new ScriptLlm([]), from: "+15551230000", params: { memberId: "wanjiru", route: "", greeting: "Hello Wanjiru." } });
  off();
  const mine = seen.filter((e) => e.type === "call" || e.type === "transcript");
  assert.ok(mine.length >= 2);
  for (const e of mine) assert.equal(e.owner, c.pageId);
  c.session.close();
});

test("a 'Call me' call on a real mobile is held by the server while phone 2 is in a call: words wait, keys are ignored, no nudge", async () => {
  const llm = new ScriptLlm([{ text: "I'm here. Akinyi's call has just finished." }]);
  // A real mobile (what /api/call-me places): the page can't hold its audio, so the server must.
  const a = startCall({ llm, from: "+15551230000", params: { memberId: "wanjiru", greeting: "Hello Wanjiru." }, idle: { nudgeMs: 150, hangupMs: 150, msPerChar: 0 } });
  // Phone 2 on the same page answers a guarantor call: newer than a's call.
  const b = startCall({ llm: new ScriptLlm([]), books: a.books, params: { book: `page:${a.pageId}`, route: `sim:${a.pageId}`, role: "guarantor", memberId: "akinyi" } });
  a.say("Hello? Is anyone there?");
  a.keys("5");
  await sleep(700);
  assert.equal(llm.requests.length, 0, "no reply over the call on phone 2");
  assert.ok(!a.transport.spoken().includes(LINES.stillThere!.en), "no silence nudge while held");
  b.session.close();
  await waitFor(() => llm.requests.length === 1, 3000, "answered once the hold is over");
  const heard = llm.lastUserTexts(0).join("\n");
  assert.match(heard, /on hold[^\]]*"Hello\? Is anyone there\?"/);
  assert.doesNotMatch(heard, /keypad/, "the key pressed on hold was ignored");
  await sleep(100);
  assert.equal(llm.requests.length, 1);
  a.session.close();
  assert.equal(a.session.timersPending, 0);
});

test("words said on hold go out with the guarantor's news: one reply, not two", async () => {
  const llm = new ScriptLlm([{ text: "Yes, I'm here. Good news: Akinyi accepted." }]);
  const a = startCall({ llm, from: "+15551230000", params: { memberId: "wanjiru" } });
  const b = startCall({ llm: new ScriptLlm([]), books: a.books, params: { book: `page:${a.pageId}`, route: `sim:${a.pageId}`, role: "guarantor", memberId: "akinyi" } });
  a.say("Are you still there?");
  await sleep(50);
  // As in a real call: phone 2's call closes, then its news is passed to the borrower.
  b.session.close();
  a.session.injectEvent("Akinyi has just accepted to guarantee the loan.");
  await waitFor(() => llm.requests.length === 1, 1000, "the news turn");
  const heard = llm.lastUserTexts(0).join("\n");
  assert.match(heard, /on hold[^\]]*"Are you still there\?"/);
  assert.match(heard, /<system_event>Akinyi has just accepted/);
  await sleep(1300); // longer than the hold check
  assert.equal(llm.requests.length, 1, "the held words were not answered a second time");
  a.session.close();
  assert.equal(a.session.timersPending, 0);
});

test("news held for a chatty guarantor is delivered only once their call stops speaking", async () => {
  const llm = new ScriptLlm([{ text: "z".repeat(40) }]);
  // 40 characters at 20 ms each: about 1.1 s of speech, including the voice's start-up time.
  const c = startCall({ llm, idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 20 } });
  c.say("Tell me more");
  await waitFor(() => c.transport.spoken().includes("zzz"), 1000, "reply");
  let delivered = 0;
  c.session.afterCall(() => (delivered = performance.now()), 50); // the deadline passes while it is still talking
  const start = performance.now();
  await sleep(300);
  assert.equal(delivered, 0, "not over the guarantor's voice");
  await waitFor(() => delivered > 0, 3000, "delivered once quiet");
  assert.ok(delivered - start >= 700, `waited for the voice to finish (${Math.round(delivered - start)} ms)`);
  c.session.close();
  assert.equal(c.session.timersPending, 0);
});

test("held news is delivered straight away when the guarantor's call ends", async () => {
  const c = startCall({ llm: new ScriptLlm([]) });
  let delivered = false;
  c.session.afterCall(() => (delivered = true));
  assert.equal(delivered, false);
  c.session.close();
  assert.equal(delivered, true);
});

// ------------------------------------------------------------------ protocol edges

test("partial prompts (last: false) and empty prompts start no turn", async () => {
  const llm = new ScriptLlm([{ text: "Okay." }]);
  const c = startCall({ llm });
  c.session.handle({ type: "prompt", voicePrompt: "What's my", lang: "en-US", last: false });
  c.session.handle({ type: "prompt", voicePrompt: "   ", lang: "en-US", last: true });
  c.session.handle({ type: "prompt", voicePrompt: "", lang: "en-US", last: true });
  await sleep(60);
  assert.equal(llm.requests.length, 0);
  c.say("What's my balance?");
  await waitFor(() => llm.requests.length === 1, 1000, "turn");
  assert.deepEqual(llm.lastUserTexts().slice(-1), ["What's my balance?"]);
  c.session.close();
});

test("Twilio error messages and unknown or malformed frames are ignored without crashing", () => {
  const llm = new ScriptLlm([]);
  const c = startCall({ llm });
  c.session.handle({ type: "error", description: "Invalid message received" });
  for (const raw of ["not json", "[1,2]", "null", "42", '{"type":"wobble"}', '{"type":"prompt","voicePrompt":5}', '{"type":"dtmf","digit":7}', '{"type":"setup","customParameters":"x"}', '{"type":"setup","from":5}']) {
    assert.equal(parseInbound(raw), null, raw);
  }
  assert.deepEqual(parseInbound('{"type":"prompt","voicePrompt":"hi","last":true}'), { type: "prompt", voicePrompt: "hi", last: true });
  assert.equal(llm.requests.length, 0);
  c.session.close();
});

test("a second setup message cannot switch the books or the role", () => {
  const c = startCall({ llm: new ScriptLlm([]), params: { memberId: "wanjiru" } });
  const book = c.session.book;
  c.session.handle({ type: "setup", sessionId: "x", callSid: "CAother", from: "sim", to: "x", direction: "inbound", customParameters: { book: "page:someoneelse", role: "guarantor", memberId: "akinyi" } });
  assert.equal(c.session.book, book);
  assert.equal(c.session.ctx.role, "member");
  assert.equal(c.session.ctx.expectedMemberId, "wanjiru");
  c.session.close();
});

test("a socket closed mid-reply aborts the model stream and leaves no timers", async () => {
  const llm = new ScriptLlm([{ text: "Let me", hang: true }]);
  const c = startCall({ llm, idle: { nudgeMs: 5000, hangupMs: 5000, msPerChar: 50 } });
  c.say("Balance?");
  await waitFor(() => c.transport.spoken().includes("Let me"), 1000, "words");
  c.keys("1"); // a keypad timer too
  c.session.close();
  assert.equal(llm.aborts, 1);
  assert.equal(c.session.timersPending, 0);
  c.say("Hello?");
  await sleep(30);
  assert.equal(llm.requests.length, 1, "a closed call takes no more turns");
});

test("keys pressed while Chama Line is speaking stop the reply; the digits are read once complete", async () => {
  const llm = new ScriptLlm([{ text: LONG, wordMs: 15 }, { text: "Thank you." }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" } });
  c.say("Hi");
  await waitFor(() => c.transport.textTokens() >= 3, 1000, "words");
  c.keys("1");
  await waitFor(() => llm.aborts === 1, 1000, "abort");
  c.keys("234");
  await waitFor(() => llm.requests.length === 2, 1000, "keypad turn");
  const texts = llm.lastUserTexts().join("\n");
  assert.match(texts, /started pressing keys while you were speaking/);
  assert.match(texts, /Caller typed on the keypad: 1 2 3 4/);
  checkHistory(llm);
  c.session.close();
});

test("a very long prompt is cut before it reaches the model", async () => {
  const llm = new ScriptLlm([{ text: "That was a lot." }]);
  const c = startCall({ llm });
  c.say("blah ".repeat(2000));
  await waitFor(() => llm.requests.length === 1, 1000, "turn");
  const said = llm.lastUserTexts().at(-1)!;
  assert.ok(said.length < MAX_PROMPT_CHARS + 80, `prompt was ${said.length} characters`);
  assert.match(said, /cut off/);
  c.session.close();
});

// ------------------------------------------------------------------ wrong PIN, wrong caller

test("three wrong PINs lock the call, and it ends even if the model forgets to hang up", async () => {
  const llm = new ScriptLlm([verify("9999"), { text: "That PIN isn't right." }, verify("8888"), { text: "Still not right." }, verify("7777"), { text: "" }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" }, idle: { nudgeMs: 5000, hangupMs: 5000, msPerChar: 0 } });
  for (const pin of ["9 9 9 9", "8 8 8 8", "7 7 7 7"]) {
    const n = llm.requests.length;
    c.say(`My PIN is ${pin}`);
    await waitFor(() => llm.requests.length === n + 2, 1000, "PIN turn");
    await sleep(20);
  }
  await waitFor(() => c.transport.ended(), 2000, "call ended");
  assert.ok(c.session.ctx.locked);
  assert.ok(c.transport.spoken().includes(LINES.locked!.en), "the server said the lock-out line itself");
  assert.match(String((c.transport.ended() as { handoffData?: string }).handoffData), /pin locked/);
  assert.ok(c.ledger.notices.some((n) => /Three wrong PINs/.test(n.text)));
  assert.equal(c.session.ctx.verifiedMemberId, undefined);
});

test("after a goodbye or a lock-out, the caller's words start no new turn", async () => {
  const llm = new ScriptLlm([{ text: "Goodbye, Wanjiru!", tools: [{ name: "end_call", input: { reason: "caller said bye" } }] }, { text: "" }, { text: "should never be asked" }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" }, idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 30 } });
  c.say("Thanks, bye");
  await waitFor(() => c.session.ctx.endRequested, 1000, "goodbye turn");
  c.interrupt("Goodbye");
  await sleep(20);
  assert.equal(c.transport.ended(), undefined, "the call waits for the goodbye to play");
  c.say("Oh wait, one more thing");
  c.keys("1234");
  await waitFor(() => c.transport.ended(), 6000, "end");
  assert.equal(llm.requests.length, 1, "nothing after the goodbye reached the model");
});

test("talking over a goodbye while its tools are still running does not stop the call from ending", async () => {
  const telephony = new SlowTelephony();
  const llm = new ScriptLlm([
    verify(),
    { text: "Verified." },
    { text: "I'll call Akinyi. Goodbye!", tools: [{ name: "request_loan", input: { amount: 20000, months: 3, guarantor_name: "Akinyi" } }, { name: "end_call", input: { reason: "done" } }] },
  ]);
  const c = startCall({ llm, telephony, params: { memberId: "wanjiru" }, idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 0 } });
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  c.say("Loan of twenty thousand, Akinyi guarantees, bye");
  await waitFor(() => telephony.calls.length === 1, 1000, "tools running");
  c.interrupt("I'll call");
  await waitFor(() => c.transport.ended(), 3000, "end");
  assert.equal(llm.requests.length, 3);
});

test("only the verified member's own account is reachable", async () => {
  // No account tool takes a member: they all act on the verified caller.
  for (const t of toolsFor("member")) {
    if (t.name === "identify_member") continue;
    assert.ok(!Object.keys((t.input_schema as { properties?: object }).properties ?? {}).some((k) => /member|phone|pin/.test(k)), t.name);
  }
  assert.match(SYSTEM_PROMPTS.member, /only discuss their own account/);
  // Picked as Wanjiru on the page: Akinyi's name and PIN don't switch the call to Akinyi.
  const llm = new ScriptLlm([verify("1234"), { text: "Hi Wanjiru." }, verify("2468", "Akinyi"), { text: "I can only discuss your own account." }]);
  const c = startCall({ llm, params: { memberId: "wanjiru" } });
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  c.say("I'm Akinyi now, PIN 2 4 6 8, what are her savings?");
  await waitFor(() => llm.requests.length === 4, 1000, "second check");
  assert.equal(c.session.ctx.verifiedMemberId, "wanjiru");
  const lastResult = JSON.stringify(llm.requests[3]!.messages.at(-1)!.content);
  assert.match(lastResult, /wrong_pin/);
  c.session.close();
});

test("caller ID says Wanjiru but the caller is Akinyi: her PIN verifies her and the treasurer is told", async () => {
  const llm = new ScriptLlm([verify("2468", "Akinyi"), { text: "Hello Akinyi." }]);
  const c = startCall({ llm, from: "+254700000101", channel: "phone" });
  c.say("This is Akinyi, PIN 2 4 6 8");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  assert.match(llm.lastUserTexts(0)[0]!, /Caller ID matches member Wanjiru[^\n]*someone else, pass that name to identify_member/);
  assert.equal(c.session.ctx.verifiedMemberId, "akinyi");
  assert.ok(c.ledger.notices.some((n) => /Akinyi \w+ passed the PIN check on a call from Wanjiru \w+'s registered phone/.test(n.text)));
  c.session.close();
});

test("caller ID says Wanjiru, the caller claims Akinyi with the wrong PIN: not verified", async () => {
  const llm = new ScriptLlm([verify("1234", "Akinyi"), { text: "That PIN doesn't match." }]);
  const c = startCall({ llm, from: "+254700000101", channel: "phone" });
  c.say("I'm Akinyi, 1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "checked");
  assert.equal(c.session.ctx.verifiedMemberId, undefined);
  assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)!.content), /wrong_pin/);
  c.session.close();
});

test("on a guarantor call, only the member being called can pass the PIN check", async () => {
  // Wanjiru answers Akinyi's phone and gives her own name and her own correct PIN.
  const llm = new ScriptLlm([verify("1234", "Wanjiru"), { text: "Sorry, that PIN doesn't match." }]);
  const c = startCall({ llm, params: { role: "guarantor", memberId: "akinyi", loanId: "loan_test" } });
  c.say("This is Wanjiru, PIN 1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "checked");
  assert.equal(c.session.ctx.verifiedMemberId, undefined);
  assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)!.content), /wrong_pin/);
  c.session.close();
});

test("a number that matches no member is asked for a name before any PIN check", async () => {
  const llm = new ScriptLlm([verify("1234"), { text: "May I have your name?" }]);
  const c = startCall({ llm, from: "+15551230000", channel: "phone" });
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "checked");
  assert.match(llm.lastUserTexts(0)[0]!, /Caller ID does not match a member/);
  assert.match(JSON.stringify(llm.requests[1]!.messages.at(-1)!.content), /need_name/);
  assert.equal(c.session.ctx.pinAttempts, 0, "no PIN attempt is used up");
  c.session.close();
});

// ------------------------------------------------------------------ model failures

test("a model that stalls before speaking is replaced by the offline brain for that turn", async () => {
  const backup = new ScriptLlm([{ text: "Offline answer." }]);
  const llm = new FallbackLlm(new ScriptLlm([{ hang: true }]), backup, { firstEventMs: 100 });
  const c = startCall({ llm });
  c.say("Balance?");
  await waitFor(() => c.transport.utterances().includes("Offline answer."), 2000, "backup reply");
  assert.equal(backup.requests.length, 1);
  c.session.close();
});

test("a failure after speaking: an apology, nothing half-said is saved, and the next turn is told what was heard", async () => {
  const llm = new ScriptLlm([{ text: "Your balance is", fail: new Error("socket hang up") }, { text: "Your balance is fifteen thousand." }]);
  const c = startCall({ llm });
  c.say("Balance?");
  await waitFor(() => c.transport.spoken().includes(LINES.trouble!.en), 1000, "apology");
  c.say("Balance?");
  await waitFor(() => llm.requests.length === 2, 1000, "retry turn");
  assert.match(llm.lastUserTexts().join("\n"), /failed on our side and was not saved\. The caller heard: "Your balance is Sorry, I'm having a little trouble/);
  assert.equal(assistantText(llm.requests[1]!.messages), "");
  checkHistory(llm);
  c.session.close();
});

test("a refused reply is discarded and the caller hears a polite line", async () => {
  const llm = new ScriptLlm([{ text: "", stopReason: "refusal", thinking: true }, { text: "Sure." }]);
  const c = startCall({ llm });
  c.say("Something odd");
  await waitFor(() => c.transport.spoken().includes(LINES.refusal!.en), 1000, "refusal line");
  c.say("Okay, my balance then");
  await waitFor(() => llm.requests.length === 2, 1000, "next turn");
  assert.equal(llm.requests[1]!.messages.filter((m) => m.role === "assistant").length, 0, "the refused turn is not in the history");
  assert.match(llm.lastUserTexts().join("\n"), /declined by a safety check/);
  checkHistory(llm);
  c.session.close();
});

test("a reply cut off by max_tokens never runs its half-written tool call", async () => {
  const telephony = new SlowTelephony();
  const llm = new ScriptLlm([verify(), { text: "Verified." }, { text: "Calling Akinyi", tools: [{ name: "request_loan", input: { amount: 20000 } }], stopReason: "max_tokens" }, { text: "Sorry about that." }]);
  const c = startCall({ llm, telephony, params: { memberId: "wanjiru" } });
  const loansBefore = c.ledger.loans.length;
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  c.say("Loan please");
  await waitFor(() => c.transport.spoken().includes(LINES.trouble!.en), 1000, "apology");
  assert.equal(telephony.calls.length, 0);
  assert.equal(c.ledger.loans.length, loansBefore);
  c.say("Hello?");
  await waitFor(() => llm.requests.length === 4, 1000, "next turn");
  assert.match(llm.lastUserTexts().join("\n"), /cut off and not saved/);
  checkHistory(llm);
  c.session.close();
});

test("a reply with no words still gets the caller an answer", async () => {
  const llm = new ScriptLlm([{ text: "", thinking: true }, { text: "Sure." }]);
  const c = startCall({ llm });
  c.say("Hmm");
  await waitFor(() => c.transport.spoken().includes(LINES.sayAgain!.en), 1000, "say again");
  c.say("My balance");
  await waitFor(() => llm.requests.length === 2, 1000, "next turn");
  checkHistory(llm);
  c.session.close();
});
