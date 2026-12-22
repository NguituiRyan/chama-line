// Tools the voice agent can call. Every money rule runs in the ledger; every
// account tool is refused server-side until the caller has passed the PIN check.

import { z } from "zod";
import type { Ledger, Member } from "../chama/ledger.ts";
import { LedgerError, monthName } from "../chama/ledger.ts";
import { money, type Lang } from "../chama/money.ts";
import { maskNumber, type CallRole } from "../events.ts";
import type { CallContext, SessionApi } from "../relay/context.ts";
import { registry } from "../relay/registry.ts";
import { routeToString, type Telephony } from "../telephony.ts";
import type { ToolDef } from "./llm.ts";

export interface ToolEnv {
  ledger: Ledger;
  telephony: Telephony;
  session: SessionApi;
}

interface ToolSpec<S extends z.ZodType> {
  def: Omit<ToolDef, "input_schema"> & { input_schema: ToolDef["input_schema"] };
  roles: CallRole[];
  needsIdentity: boolean;
  schema: S;
  run(input: z.infer<S>, env: ToolEnv): Promise<Record<string, unknown>> | Record<string, unknown>;
  summary?(input: z.infer<S>, out: Record<string, unknown>): string;
}

export class ToolError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const obj = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "object", properties, required, additionalProperties: false }) as ToolDef["input_schema"];

const DIGIT_WORDS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  sifuri: "0", moja: "1", mbili: "2", tatu: "3", nne: "4", tano: "5", sita: "6", saba: "7", nane: "8", tisa: "9",
};

export function normalisePin(raw: string): string {
  return raw
    .toLowerCase()
    .split(/[\s,.-]+/)
    .map((w) => DIGIT_WORDS[w] ?? w.replace(/\D/g, ""))
    .join("");
}

const verified = (env: ToolEnv): Member => {
  const id = env.session.ctx.verifiedMemberId;
  if (!id) throw new ToolError("identity_required", "Verify the caller with identify_member first.");
  return env.ledger.member(id);
};

const spell = (code: string) => code.split("").join(" ");

export function guarantorGreeting(g: Member, chamaName: string): string {
  return g.lang === "sw"
    ? `Habari, hapa ni Chama Line, msaidizi wa simu wa ${chamaName}. Naongea na ${g.firstName}?`
    : `Hello, this is Chama Line, the phone assistant for ${chamaName}. Am I speaking with ${g.firstName}?`;
}

export function memberGreeting(m: Member | undefined, chamaName: string): string {
  if (m?.lang === "sw") return `Karibu Chama Line ya ${chamaName}. Habari ${m.firstName}! Ili kulinda akaunti yako, tafadhali sema au bonyeza PIN yako ya tarakimu nne.`;
  if (m) return `Welcome to Chama Line for ${chamaName}. Hi ${m.firstName}! To keep your account safe, please say or type your four-digit PIN.`;
  return `Welcome to Chama Line for ${chamaName}. You can speak English or Kiswahili. Please tell me your name and your four-digit PIN.`;
}

export function reminderGreeting(m: Member, chamaName: string): string {
  return m.lang === "sw"
    ? `Habari, hapa ni Chama Line kutoka ${chamaName}. Naongea na ${m.firstName}?`
    : `Hello, this is Chama Line calling from ${chamaName}. Am I speaking with ${m.firstName}?`;
}

export function speechHints(ledger: Ledger): string[] {
  const names = ledger.members.flatMap((m) => m.name.split(" "));
  return [...new Set(["chama", "M-Pesa", "mkopo", "guarantor", "PIN", "salio", "deni", ledger.rules.name, ...names])];
}

// ---------------------------------------------------------------------------

const identifyMember: ToolSpec<z.ZodObject<{ pin: z.ZodString; name: z.ZodOptional<z.ZodString> }>> = {
  def: {
    name: "identify_member",
    description:
      "Verify who the caller is with their 4-digit chama PIN (spoken or keyed). Pass the member's name too if the call context does not already say who is expected. Must succeed before any account detail is shared.",
    input_schema: obj(
      {
        pin: { type: "string", description: "The PIN as heard, e.g. '1234' or 'one two three four'" },
        name: { type: "string", description: "Member's name if the caller gave it" },
      },
      ["pin"],
    ),
  },
  roles: ["member", "guarantor", "reminder"],
  needsIdentity: false,
  schema: z.object({ pin: z.string().max(60), name: z.string().max(80).optional() }),
  run({ pin, name }, { ledger, session }) {
    const ctx = session.ctx;
    if (ctx.locked) throw new ToolError("locked", "Too many wrong PINs. Apologise and end the call.");
    let target = ctx.expectedMemberId ?? ctx.callerIdMemberId;
    if (!target || (name && ctx.role === "member" && !ctx.expectedMemberId)) {
      if (name) {
        const found = ledger.findMembersByName(name);
        if (found.length > 1) {
          return { verified: false, reason: "ambiguous_name", candidates: found.map((m) => m.name) };
        }
        if (found[0]) target = found[0].id;
      }
    }
    if (!target) return { verified: false, reason: "need_name", say: "Ask for their full name as registered in the chama." };
    // A guarantor or reminder call carries the member it is for, and the PIN is checked against that
    // member only (a name the caller gives is ignored above). So nobody else can pass this check on
    // that call: someone else who answers gets "wrong_pin", like any wrong PIN.
    const member = ledger.member(target);
    const digits = normalisePin(pin);
    if (digits !== member.pin) {
      ctx.pinAttempts += 1;
      const left = 3 - ctx.pinAttempts;
      if (left <= 0) {
        ctx.locked = true;
        ledger.noticeToTreasurer(`Three wrong PINs on a Chama Line call for ${member.name}. Call locked.`);
        return { verified: false, reason: "locked", say: "Apologise, say the treasurer has been told, and end the call." };
      }
      return { verified: false, reason: "wrong_pin", attemptsLeft: left };
    }
    ctx.verifiedMemberId = member.id;
    if (ctx.callerIdMemberId && ctx.callerIdMemberId !== member.id) {
      // Shared phones are normal; the treasurer still gets an audit line.
      ledger.noticeToTreasurer(`${member.name} passed the PIN check on a call from ${ledger.member(ctx.callerIdMemberId).name}'s registered phone.`);
    }
    return {
      verified: true,
      member: { firstName: member.firstName, fullName: member.name, role: member.role, prefersLanguage: member.lang === "sw" ? "Swahili" : "English" },
      currentLanguage: ctx.lang === "sw" ? "Swahili" : "English",
    };
  },
  summary: (_i, o) => (o.verified ? `verified ${(o.member as { fullName: string }).fullName}` : `not verified (${o.reason})`),
};

const getStatement: ToolSpec<z.ZodObject<{}>> = {
  def: {
    name: "get_statement",
    description: "The verified member's savings, arrears, this month's contribution, pending payments, loan and next meeting. Amounts come with spoken words in English (en) and Swahili (sw).",
    input_schema: obj({}),
  },
  roles: ["member", "reminder"],
  needsIdentity: true,
  schema: z.object({}),
  run(_i, env) {
    return env.ledger.statement(verified(env).id);
  },
  summary: (_i, o) => {
    const s = o as { savings: { kes: number }; arrears: { kes: number } };
    return `savings ${s.savings.kes.toLocaleString()}, arrears ${s.arrears.kes.toLocaleString()}`;
  },
};

const recordPayment: ToolSpec<z.ZodObject<{ amount: z.ZodNumber; mpesa_code: z.ZodString }>> = {
  def: {
    name: "record_payment",
    description:
      "Record an M-Pesa contribution the member says they have ALREADY sent. Needs the amount and the 10-character M-Pesa confirmation code from their SMS. It is saved as pending until the treasurer confirms it.",
    input_schema: obj(
      {
        amount: { type: "number", description: "Amount in shillings" },
        mpesa_code: { type: "string", description: "M-Pesa confirmation code, e.g. TK4X7Q2PZ9" },
      },
      ["amount", "mpesa_code"],
    ),
  },
  roles: ["member", "reminder"],
  needsIdentity: true,
  schema: z.object({ amount: z.number(), mpesa_code: z.string().max(40) }),
  run({ amount, mpesa_code }, env) {
    const m = verified(env);
    const c = env.ledger.recordPayment(m.id, amount, mpesa_code, "voice");
    env.ledger.noticeToTreasurer(
      `${m.name} reported an M-Pesa payment by phone: ${c.amount.toLocaleString()} shillings, code ${c.mpesaCode}, for ${monthName(c.month, "en")}. Please confirm against the statement.`,
    );
    return {
      recorded: true,
      status: "pending treasurer confirmation",
      amount: money(c.amount),
      appliedTo: { en: monthName(c.month, "en"), sw: monthName(c.month, "sw") },
      mpesaCodeSpelled: spell(c.mpesaCode),
    };
  },
  summary: (i) => `${i.amount.toLocaleString()} shillings, code ${i.mpesa_code}`,
};

const checkLoan: ToolSpec<z.ZodObject<{ amount: z.ZodNumber; months: z.ZodOptional<z.ZodNumber> }>> = {
  def: {
    name: "check_loan_eligibility",
    description:
      "Check whether the verified member can borrow an amount, and get the monthly repayment, interest and the guarantor cover needed. Does not create a loan. As soon as a member asks about a loan, call this with the amount, even before they have said how many months: if they can't borrow, tell them why straight away.",
    input_schema: obj(
      {
        amount: { type: "number", description: "Loan amount in shillings" },
        months: { type: "integer", description: "Repayment period in months (1-6). Leave out if the member hasn't said yet." },
      },
      ["amount"],
    ),
  },
  roles: ["member"],
  needsIdentity: true,
  schema: z.object({ amount: z.number(), months: z.number().optional() }),
  run({ amount, months }, env) {
    const ledger = env.ledger;
    if (months === undefined) {
      const r = ledger.eligibility(verified(env).id, amount, ledger.rules.maxLoanMonths);
      if (!r.eligible) return r;
      return {
        eligible: true,
        reasons: [],
        maxLoan: r.maxLoan,
        requested: r.requested,
        monthlyRatePercent: r.monthlyRatePercent,
        guarantorCoverNeeded: r.guarantorCoverNeeded,
        next: `Ask over how many months (1 to ${ledger.rules.maxLoanMonths}) they want to repay, then call this tool again with months to get the repayment.`,
      };
    }
    return ledger.eligibility(verified(env).id, amount, Math.round(months));
  },
  summary: (i, o) => `${i.amount.toLocaleString()}${i.months ? ` over ${i.months} months` : ""}: ${o.eligible ? "eligible" : "not eligible"}`,
};

const requestLoan: ToolSpec<z.ZodObject<{ amount: z.ZodNumber; months: z.ZodNumber; guarantor_name: z.ZodString }>> = {
  def: {
    name: "request_loan",
    description:
      "Create the loan request and immediately phone the guarantor to ask them to accept. Only call this after the member has agreed to the amount, months and repayment, and named a guarantor who is a chama member.",
    input_schema: obj(
      {
        amount: { type: "number" },
        months: { type: "integer" },
        guarantor_name: { type: "string", description: "Guarantor's name as the member said it" },
      },
      ["amount", "months", "guarantor_name"],
    ),
  },
  roles: ["member"],
  needsIdentity: true,
  schema: z.object({ amount: z.number(), months: z.number(), guarantor_name: z.string().max(80) }),
  async run({ amount, months, guarantor_name }, env) {
    const { ledger, telephony, session } = env;
    const borrower = verified(env);
    const found = ledger.findMembersByName(guarantor_name);
    if (found.length === 0) return { created: false, reason: "guarantor_not_found", members: ledger.members.map((m) => m.name) };
    if (found.length > 1) return { created: false, reason: "ambiguous_guarantor", candidates: found.map((m) => m.name) };
    const g = found[0]!;
    if (session.ctx.route.kind === "none") {
      // Nowhere to ring the guarantor on this call (e.g. a phone caller: the seeded members' numbers are fictional).
      // Don't leave a loan stuck "awaiting guarantor"; say so honestly.
      const e = ledger.eligibility(borrower.id, amount, Math.round(months));
      if (!e.eligible) throw new LedgerError("not_eligible", `Not eligible: ${e.reasons.join("; ")}`);
      return {
        created: false,
        reason: "guarantor_unreachable_on_this_line",
        guarantor: { firstName: g.firstName, fullName: g.name },
        say: `Explain honestly that on this line you cannot phone ${g.firstName} to ask, so the loan has not been requested yet. Offer to pass the request to the treasurer with notify_treasurer, and mention that on the Chama Line web page a second phone rings as the guarantor.`,
      };
    }
    const loan = ledger.requestLoan(borrower.id, amount, Math.round(months), g.id, "voice");
    session.ctx.watchingLoans.add(loan.id);
    const totals = ledger.loanTotals(loan);
    ledger.noticeToTreasurer(
      `${borrower.name} requested a loan by phone: ${loan.amount.toLocaleString()} shillings over ${loan.months} months, guarantor ${g.name}. Calling the guarantor now.`,
    );
    let calling = true;
    let reason = "";
    try {
      await telephony.placeCall({
        role: "guarantor",
        route: session.ctx.route,
        params: { loanId: loan.id, memberId: g.id, route: routeToString(session.ctx.route), book: session.book },
        label: `Chama Line calling ${g.name} (guarantor for ${borrower.firstName})`,
        greeting: guarantorGreeting(g, ledger.rules.name),
        lang: g.lang,
        hints: speechHints(ledger),
      });
      session.ctx.awaitingGuarantorSince = Date.now();
    } catch (err) {
      calling = false;
      reason = err instanceof Error ? err.message : "failed";
      // No call, no request: a loan left "awaiting guarantor" would block the member's next try.
      session.ctx.watchingLoans.delete(loan.id);
      ledger.withdrawLoan(loan.id);
      ledger.noticeToTreasurer(`Could not phone ${g.name} about ${borrower.firstName}'s loan request (${reason}), so it was not saved. ${borrower.firstName} may ask you directly.`);
      return {
        created: false,
        reason: "could_not_call_guarantor",
        guarantor: { firstName: g.firstName, fullName: g.name },
        say: `Explain you could not reach ${g.firstName} by phone just now, so the loan has not been requested. They can try again in a few minutes, or you can pass it to the treasurer with notify_treasurer.`,
      };
    }
    return {
      created: true,
      loanStatus: "waiting for guarantor",
      guarantor: { firstName: g.firstName, fullName: g.name },
      calling,
      say: `Tell the member you are calling ${g.firstName} now and they can stay on the line.`,
      amount: money(loan.amount),
      months: loan.months,
      monthlyRepayment: money(totals.monthly),
    };
  },
  summary: (i, o) => (o.created ? `loan ${i.amount.toLocaleString()} / ${i.months} mo, guarantor ${i.guarantor_name}${o.calling ? " — calling" : ""}` : `not created (${o.reason})`),
};

const getLoanRequest: ToolSpec<z.ZodObject<{}>> = {
  def: {
    name: "get_loan_request",
    description: "Details of the loan this guarantor is being asked about: borrower, amount, months, repayment and how much of the guarantor's savings would be held as cover.",
    input_schema: obj({}),
  },
  roles: ["guarantor"],
  needsIdentity: true,
  schema: z.object({}),
  run(_i, env) {
    const g = verified(env);
    const loanId = env.session.ctx.loanId;
    if (!loanId) throw new ToolError("no_loan", "This call has no loan attached.");
    const loan = env.ledger.loan(loanId);
    const borrower = env.ledger.member(loan.memberId);
    const totals = env.ledger.loanTotals(loan);
    return {
      borrower: { firstName: borrower.firstName, fullName: borrower.name },
      amount: money(loan.amount),
      months: loan.months,
      monthlyRepayment: money(totals.monthly),
      interestRatePerMonthPercent: loan.monthlyRate * 100,
      coverHeldFromYourSavings: money(loan.cover),
      yourSavings: money(env.ledger.savings(g.id)),
      status: loan.status.replace(/_/g, " "),
    };
  },
  summary: (_i, o) => `loan for ${(o.borrower as { fullName: string }).fullName}`,
};

const recordDecision: ToolSpec<z.ZodObject<{ decision: z.ZodEnum<{ accept: "accept"; decline: "decline"; undecided: "undecided" }>; note: z.ZodOptional<z.ZodString> }>> = {
  def: {
    name: "record_guarantor_decision",
    description: "Record the guarantor's answer. Use 'undecided' if they want time to think.",
    input_schema: obj(
      {
        decision: { type: "string", enum: ["accept", "decline", "undecided"] },
        note: { type: "string", description: "Short reason or condition they gave, if any" },
      },
      ["decision"],
    ),
  },
  roles: ["guarantor"],
  needsIdentity: true,
  schema: z.object({ decision: z.enum(["accept", "decline", "undecided"]), note: z.string().max(300).optional() }),
  run({ decision, note }, env) {
    const g = verified(env);
    const loanId = env.session.ctx.loanId;
    if (!loanId) throw new ToolError("no_loan", "This call has no loan attached.");
    const loan = env.ledger.loan(loanId);
    const borrower = env.ledger.member(loan.memberId);
    const amount = `${loan.amount.toLocaleString()} shillings`;
    /**
     * The borrower is on hold on another call. Their news waits until this call has ended,
     * so the borrower's Chama Line never speaks over the guarantor's.
     */
    const tellBorrower = (live: string, message: string) => {
      const waiting = registry.watching(loan.id).length > 0;
      env.session.afterCall(() => {
        const watchers = registry.watching(loan.id);
        for (const call of watchers) call.injectEvent(live);
        if (!watchers.length) env.ledger.noticeToTreasurer(`Message for ${borrower.name} (by SMS in a real chama; not sent in this demo): ${message}`);
      });
      return waiting ? `on their call, as soon as this call ends` : "the treasurer will let them know";
    };
    if (decision === "undecided") {
      // Not a yes or a no, so the request is closed now (the rule is on Ledger.withdrawLoan): the borrower
      // isn't left with a request nobody will answer, and can ask again once the guarantor has decided.
      // Closing it here, not when the call ends, means the end-of-call report finds nothing left to close.
      env.ledger.withdrawLoan(loan.id);
      env.ledger.noticeToTreasurer(
        `${g.name} wants time to think about guaranteeing ${borrower.name}'s loan of ${amount}, so the request was closed. ${borrower.firstName} can ask again once ${g.firstName} has decided.${note ? ` Note: ${note}` : ""}`,
      );
      const informed = tellBorrower(
        `${g.firstName} wants time to think before guaranteeing the loan, so the request is closed for now. You can ask again once ${g.firstName} has decided, or name another guarantor.${note ? ` ${g.firstName} said: ${note}` : ""}`,
        `${g.firstName} wants time to think, so your loan request is closed for now. You can ask again once ${g.firstName} has decided.`,
      );
      return {
        recorded: true,
        decision,
        requestClosed: true,
        borrowerInformed: informed,
        say: `Thank them, say ${borrower.firstName} can ask again once they have decided, then say goodbye and end the call.`,
      };
    }
    env.ledger.guarantorDecision(loan.id, g.id, decision, note);
    env.ledger.noticeToTreasurer(
      decision === "accept"
        ? `${g.name} ACCEPTED to guarantee ${borrower.name}'s loan of ${amount}. Ready for your approval and disbursement.`
        : `${g.name} DECLINED to guarantee ${borrower.name}'s loan of ${amount}.${note ? ` Reason: ${note}` : ""}`,
    );
    const informed = tellBorrower(
      decision === "accept"
        ? `${g.firstName} has just accepted to guarantee the loan. It is now with the treasurer for final approval and payment to M-Pesa.`
        : `${g.firstName} has declined to guarantee the loan${note ? ` (reason: ${note})` : ""}. Offer to try another guarantor or a smaller amount.`,
      `${g.firstName} has ${decision === "accept" ? "accepted" : "declined"} to guarantee your loan.`,
    );
    return { recorded: true, decision, borrowerInformed: informed, say: "Thank them, say goodbye and end the call." };
  },
  summary: (i) => `${i.decision}${i.note ? ` — ${i.note}` : ""}`,
};

const recordPromise: ToolSpec<z.ZodObject<{ amount: z.ZodNumber; by_date: z.ZodString }>> = {
  def: {
    name: "record_promise",
    description: "Record a member's promise to pay their arrears by a date.",
    input_schema: obj(
      {
        amount: { type: "number" },
        by_date: { type: "string", description: "When they promise to pay, e.g. 'Friday' or '2027-01-29'" },
      },
      ["amount", "by_date"],
    ),
  },
  roles: ["reminder"],
  needsIdentity: true,
  schema: z.object({ amount: z.number(), by_date: z.string().max(40) }),
  run({ amount, by_date }, env) {
    const m = verified(env);
    env.ledger.recordPromise(m.id, amount, by_date);
    const by = by_date.trim();
    env.ledger.noticeToTreasurer(`${m.name} promised to pay ${Math.round(amount).toLocaleString()} shillings ${by ? `by ${by}` : "(no date given)"}.`);
    return { recorded: true, amount: money(amount), byDate: by_date };
  },
  summary: (i) => `${i.amount.toLocaleString()} by ${i.by_date}`,
};

const notifyTreasurer: ToolSpec<z.ZodObject<{ message: z.ZodString }>> = {
  def: {
    name: "notify_treasurer",
    description: "Send the treasurer a short message, e.g. the caller wants a person, has a complaint, or is struggling to pay.",
    input_schema: obj({ message: { type: "string" } }, ["message"]),
  },
  roles: ["member", "guarantor", "reminder"],
  needsIdentity: false,
  schema: z.object({ message: z.string().max(400) }),
  run({ message }, env) {
    const id = env.session.ctx.verifiedMemberId;
    const who = id ? env.ledger.member(id).name : `an unverified caller (${maskNumber(env.session.ctx.from) || "unknown number"})`;
    env.ledger.noticeToTreasurer(`From ${who} via Chama Line: ${message}`);
    return { sent: true };
  },
  summary: (i) => i.message,
};

const switchLanguage: ToolSpec<z.ZodObject<{ language: z.ZodEnum<{ en: "en"; sw: "sw" }> }>> = {
  def: {
    name: "switch_language",
    description: "Switch the call's speech recognition and voice between English ('en') and Swahili ('sw').",
    input_schema: obj({ language: { type: "string", enum: ["en", "sw"] } }, ["language"]),
  },
  roles: ["member", "guarantor", "reminder"],
  needsIdentity: false,
  schema: z.object({ language: z.enum(["en", "sw"]) }),
  run({ language }, env) {
    env.session.setLanguage(language as Lang);
    return { language: language === "sw" ? "Swahili" : "English", say: language === "sw" ? "Continue in Kenyan Swahili." : "Continue in English." };
  },
  summary: (i) => (i.language === "sw" ? "Swahili" : "English"),
};

const endCall: ToolSpec<z.ZodObject<{ reason: z.ZodString }>> = {
  def: {
    name: "end_call",
    description: "Hang up after your goodbye has been said. Say goodbye in the same reply, before calling this.",
    input_schema: obj({ reason: { type: "string" } }, ["reason"]),
  },
  roles: ["member", "guarantor", "reminder"],
  needsIdentity: false,
  schema: z.object({ reason: z.string().max(200) }),
  run({ reason }, env) {
    env.session.ctx.endRequested = { reason };
    return { ending: true, say: "Do not say anything more." };
  },
  summary: (i) => i.reason,
};

// ---------------------------------------------------------------------------

const ALL = [identifyMember, getStatement, recordPayment, checkLoan, requestLoan, getLoanRequest, recordDecision, recordPromise, notifyTreasurer, switchLanguage, endCall] as unknown as ToolSpec<z.ZodType>[];

export function toolsFor(role: CallRole): ToolDef[] {
  return ALL.filter((t) => t.roles.includes(role)).map((t) => ({ ...t.def, eager_input_streaming: true }) as ToolDef);
}

export interface ToolRun {
  ok: boolean;
  content: string;
  summary: string;
}

export async function runTool(name: string, rawInput: unknown, env: ToolEnv): Promise<ToolRun> {
  const spec = ALL.find((t) => t.def.name === name);
  const ctx: CallContext = env.session.ctx;
  if (!spec || !spec.roles.includes(ctx.role)) {
    return { ok: false, content: JSON.stringify({ error: "unknown_tool", message: `No tool ${name} on this call.` }), summary: "unknown tool" };
  }
  const parsed = spec.schema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, content: JSON.stringify({ error: "INVALID_INPUT", message: parsed.error.message }), summary: "invalid input" };
  }
  if (spec.needsIdentity && !ctx.verifiedMemberId) {
    return { ok: false, content: JSON.stringify({ error: "identity_required", message: "Ask for the PIN and call identify_member first." }), summary: "blocked: not verified" };
  }
  try {
    const out = await spec.run(parsed.data, env);
    return { ok: true, content: JSON.stringify(out), summary: spec.summary?.(parsed.data, out) ?? "ok" };
  } catch (err) {
    if (err instanceof ToolError || err instanceof LedgerError) {
      return { ok: false, content: JSON.stringify({ error: err.code, message: err.message }), summary: err.message };
    }
    console.error(`[tool ${name}]`, err);
    return { ok: false, content: JSON.stringify({ error: "internal", message: "Something went wrong on our side." }), summary: "internal error" };
  }
}
