// Two-call flows and the offline brain: the guarantor's answer waits for the
// guarantor's call to end (no two voices at once), phone callers never get a
// loan stuck "awaiting guarantor", and the offline brain tells a promise from
// a payment.

import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/agent/scripted.ts";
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
