// Two-call flows and the offline brain: the guarantor's answer waits for the
// guarantor's call to end (no two voices at once), phone callers never get a
// loan stuck "awaiting guarantor", and the offline brain tells a promise from
// a payment.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ScriptedLlm, decide, promiseDate } from "../src/agent/scripted.ts";
import { SYSTEM_PROMPTS } from "../src/agent/prompts.ts";
import type { MessageParam } from "../src/agent/llm.ts";
import { Telephony, type OutboundCall } from "../src/telephony.ts";
import { ScriptLlm, blocks, sleep, startCall, waitFor, type Step } from "./helpers.ts";

const verify = (pin: string): Step => ({ text: "One moment.", tools: [{ name: "identify_member", input: { pin } }] });
const loanStep: Step = { text: "Let me set that up.", tools: [{ name: "request_loan", input: { amount: 20000, months: 3, guarantor_name: "Akinyi" } }] };

class RecordingTelephony extends Telephony {
  calls: OutboundCall[] = [];
  constructor(private fail = false) {
    super();
  }
  override async placeCall(call: OutboundCall) {
    this.calls.push(call);
    if (this.fail) throw new Error("no-answer");
    return { id: `sim_${this.calls.length}`, mode: "sim" as const };
  }
}

const toolResultText = (msgs: MessageParam[]) => JSON.stringify(blocks(msgs.at(-1)!).filter((b) => b.type === "tool_result"));

test("the guarantor's answer reaches the borrower only after the guarantor's call has ended (B2)", async () => {
  const telephony = new RecordingTelephony();
  const borrowerLlm = new ScriptLlm([verify("1234"), { text: "Thanks Wanjiru." }, loanStep, { text: "I'm calling Akinyi now, please hold." }, { text: "Good news, Akinyi said yes." }]);
  const borrower = startCall({ llm: borrowerLlm, telephony, params: { memberId: "wanjiru" } });
  borrower.say("1 2 3 4");
  await waitFor(() => borrowerLlm.requests.length === 2, 1000, "borrower verified");
  borrower.say("Twenty thousand over three months, Akinyi guarantees");
  await waitFor(() => borrowerLlm.requests.length === 4 && telephony.calls.length === 1, 1000, "guarantor call placed");
  const loanId = telephony.calls[0]!.params.loanId!;

  const guarantorLlm = new ScriptLlm([
    verify("2468"),
    { text: "Thank you, Akinyi. Wanjiru asks you to guarantee a loan. Do you accept?" },
    { text: "Okay.", tools: [{ name: "record_guarantor_decision", input: { decision: "accept" } }] },
    { text: "Thank you, Akinyi. Goodbye!", tools: [{ name: "end_call", input: { reason: "decision recorded" } }] },
  ]);
  const guarantor = startCall({
    llm: guarantorLlm,
    telephony,
    books: borrower.books,
    params: { role: "guarantor", loanId, memberId: "akinyi", book: borrower.session.book, lang: "en" },
    idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 20 },
  });
  guarantor.say("2 4 6 8");
  await waitFor(() => guarantorLlm.requests.length === 2, 1000, "guarantor verified");
  guarantor.say("Yes, I accept");
  await waitFor(() => guarantor.session.ctx.endRequested, 1000, "guarantor says goodbye");
  assert.equal(borrower.ledger.loan(loanId).status, "awaiting_treasurer", "the decision is saved at once");
  assert.match(toolResultText(guarantorLlm.requests[3]!.messages), /on their call, as soon as this call ends/);
  await sleep(100);
  assert.equal(borrowerLlm.requests.length, 4, "the borrower's call stays quiet while the guarantor's goodbye plays");

  await waitFor(() => guarantor.transport.ended(), 3000, "guarantor call ends");
  await waitFor(() => borrowerLlm.requests.length === 5, 1000, "borrower told");
  assert.match(borrowerLlm.lastUserTexts().join("\n"), /<system_event>Akinyi has just accepted/);
  borrower.session.close();
});

test("a phone caller with nowhere to ring the guarantor gets an honest answer and no stuck loan (B7)", async () => {
  const telephony = new RecordingTelephony();
  const llm = new ScriptLlm([verify("1234"), { text: "Hi Wanjiru." }, loanStep, { text: "I can't phone Akinyi from this line." }, loanStep, { text: "Still can't, sorry." }]);
  const c = startCall({ llm, telephony, from: "+254700000101", channel: "phone", params: { route: "" } });
  const before = c.ledger.loans.length;
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  c.say("A loan of twenty thousand, Akinyi guarantees");
  await waitFor(() => llm.requests.length === 4, 1000, "loan answer");
  assert.match(toolResultText(llm.requests[3]!.messages), /guarantor_unreachable_on_this_line/);
  assert.equal(c.ledger.loans.length, before, "no loan was created");
  c.say("Try again please");
  await waitFor(() => llm.requests.length === 6, 1000, "second try");
  assert.doesNotMatch(toolResultText(llm.requests[5]!.messages), /already has a loan/);
  assert.equal(telephony.calls.length, 0);
  c.session.close();
});

test("if the guarantor's phone can't be called, the loan request is withdrawn so a retry works (B7)", async () => {
  const telephony = new RecordingTelephony(true);
  const llm = new ScriptLlm([verify("1234"), { text: "Hi." }, loanStep, { text: "I couldn't reach Akinyi." }, loanStep, { text: "Still no luck." }]);
  const c = startCall({ llm, telephony, params: { memberId: "wanjiru" } });
  const before = c.ledger.loans.length;
  c.say("1 2 3 4");
  await waitFor(() => llm.requests.length === 2, 1000, "verified");
  c.say("Loan of twenty thousand, Akinyi");
  await waitFor(() => llm.requests.length === 4, 1000, "first try");
  assert.match(toolResultText(llm.requests[3]!.messages), /could_not_call_guarantor/);
  assert.equal(c.ledger.loans.length, before);
  c.say("Try again");
  await waitFor(() => llm.requests.length === 6, 1000, "second try");
  assert.match(toolResultText(llm.requests[5]!.messages), /could_not_call_guarantor/, "the retry reaches the phone again, not 'already has a loan'");
  assert.equal(telephony.calls.length, 2);
  c.session.close();
});

// ------------------------------------------------------------------ offline brain

function reminderRequest(said: string): Parameters<typeof decide>[0] {
  return {
    system: SYSTEM_PROMPTS.reminder,
    tools: [],
    messages: [
      { role: "user", content: [{ type: "text", text: "<call_context>\nCall language now: Swahili.\n</call_context>" }, { type: "text", text: "Ndiyo, ni mimi. PIN 1 3 5 7" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "identify_member", input: { pin: "1357" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: JSON.stringify({ verified: true, member: { firstName: "Mutua" } }) }] },
      { role: "assistant", content: [{ type: "text", text: "Uko nyuma. Utalipa lini?" }] },
      { role: "user", content: [{ type: "text", text: said }] },
    ],
  };
}

test("offline brain: 'Nitalipa Ijumaa hii' is a promise, not a payment (B3)", () => {
  assert.equal(decide(reminderRequest("Nitalipa Ijumaa hii")).tool?.name, "record_promise");
  assert.equal(decide(reminderRequest("I'll pay on Friday")).tool?.name, "record_promise");
  assert.match(decide(reminderRequest("Nimeshalipa jana")).text, /namba ya muamala/);
  assert.equal(decide(reminderRequest("Nimeshalipa, namba TK4X7Q2PZ9")).tool?.name, "record_payment");
});

test("offline brain: guarantor news is passed on like a person would, not as a raw update", () => {
  const req = reminderRequest("<system_event>Akinyi has just accepted to guarantee the loan. It is now with the treasurer for final approval and payment to M-Pesa.</system_event>");
  req.system = SYSTEM_PROMPTS.member;
  req.messages[0] = { role: "user", content: [{ type: "text", text: "<call_context>\nCall language now: English.\n</call_context>" }, { type: "text", text: "PIN 1234" }] };
  const line = decide(req).text;
  assert.match(line, /^Good news! Akinyi has just accepted/);
  assert.doesNotMatch(line, /Update:|ACCEPTED/);
});

// ------------------------------------------------------------------ offline brain, spoken words

const offline = () => new ScriptedLlm(1);
const FILLER = /one moment|let me check|just a second|let me look that up|dakika moja|ngoja niangalie|subiri kidogo|wacha nitazame|wacha niangalie/gi;

/** Says a line and waits until Chama Line has finished answering it. */
async function turn(c: ReturnType<typeof startCall>, text: string) {
  const from = c.transport.sent.length;
  c.say(text);
  await waitFor(() => c.transport.sent.length > from && !c.session.busy, 2000, `answer to "${text}"`);
  return c.transport.spoken(from);
}

test("offline brain: a phone line that can't ring the guarantor says so, and offers the treasurer instead of looping", async () => {
  const c = startCall({ llm: offline(), telephony: new RecordingTelephony(), from: "+254700000101", params: { memberId: "wanjiru", route: "" } });
  await turn(c, "PIN 1 2 3 4");
  assert.match(await turn(c, "I'd like a loan of 20000 over 3 months"), /Who will be your guarantor\?/);
  const said = await turn(c, "Akinyi");
  assert.match(said, /On this line I can't phone Akinyi to ask, so I haven't requested the loan yet/);
  assert.doesNotMatch(said, /couldn't find|Who is your guarantor/);
  assert.match(await turn(c, "Yes please"), /I've let the treasurer know/);
  assert.match(c.ledger.notices[0]!.text, /Loan request to pass on: 20,000 shillings over 3 months, guarantor Akinyi/);
  c.session.close();
});

test("offline brain: a guarantor call that fails is reported as such, and 'try again' rings again", async () => {
  const telephony = new RecordingTelephony(true);
  const c = startCall({ llm: offline(), telephony, params: { memberId: "wanjiru" } });
  await turn(c, "PIN 1 2 3 4");
  await turn(c, "I'd like a loan of 20000 over 3 months");
  const said = await turn(c, "Akinyi");
  assert.match(said, /I couldn't reach Akinyi by phone just now, so the loan hasn't been requested/);
  assert.doesNotMatch(said, /couldn't find|Who is your guarantor/);
  assert.match(await turn(c, "Try again"), /I couldn't reach Akinyi/);
  assert.equal(telephony.calls.length, 2, "the retry rang the guarantor again");
  c.session.close();
});

test("offline brain: an unknown guarantor name is still asked again, in plain words", async () => {
  const c = startCall({ llm: offline(), params: { memberId: "wanjiru" } });
  await turn(c, "PIN 1 2 3 4");
  await turn(c, "I'd like a loan of 20000 over 3 months");
  assert.match(await turn(c, "Zebedayo"), /I couldn't find a member by that name\. Who is your guarantor\?/);
  c.session.close();
});

test("offline brain: a keypad PIN on a reminder call gets one 'let me check', not two", async () => {
  const c = startCall({ llm: offline(), params: { role: "reminder", memberId: "mutua", lang: "sw" } });
  const said = await turn(c, "Ndiyo, ni mimi. PIN 1 3 5 7");
  assert.match(said, /Asante, Mutua\./);
  assert.equal(said.match(FILLER)?.length ?? 0, 1, `one filler in: ${said}`);
  c.session.close();
});

test("offline brain: a promise records the day, not the whole sentence, in the treasurer's notice", async () => {
  const c = startCall({ llm: offline(), params: { role: "reminder", memberId: "mutua", lang: "sw" } });
  await turn(c, "Ndiyo, ni mimi. PIN 1 3 5 7");
  await turn(c, "Nitalipa Ijumaa hii");
  const notice = c.ledger.notices.find((n) => /promised to pay/.test(n.text));
  assert.ok(notice, "the treasurer was told");
  assert.match(notice.text, /^Mutua \S+ promised to pay [\d,]+ shillings by Friday\.$/);
  c.session.close();
});

test("offline brain: promise days in Kiswahili and English", () => {
  assert.equal(promiseDate("Nitalipa Ijumaa hii"), "Friday");
  assert.equal(promiseDate("nitalipa kesho"), "tomorrow");
  assert.equal(promiseDate("Kesho kutwa"), "the day after tomorrow");
  assert.equal(promiseDate("wiki ijayo Jumatatu"), "Monday");
  assert.equal(promiseDate("I'll pay by the 15th"), "the 15th");
  assert.equal(promiseDate("I'll pay next week"), "next week");
  assert.equal(promiseDate("nitalipa tu"), "");
});
