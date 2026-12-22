// The chama's books. All money rules live here, in code, never in the model.
// In-memory by design: the public demo reseeds itself, and nothing real is stored.

import { money, type Lang } from "./money.ts";

export type MemberRole = "member" | "chair" | "treasurer" | "secretary";

export interface Member {
  id: string;
  name: string;
  firstName: string;
  phone: string; // display only for seeded members; never dialled (see telephony guard)
  pin: string;
  lang: Lang;
  role: MemberRole;
  joinedMonth: string; // YYYY-MM
}

export interface Contribution {
  id: string;
  memberId: string;
  month: string; // YYYY-MM the payment counts towards
  amount: number;
  mpesaCode: string;
  status: "confirmed" | "pending";
  via: "app" | "voice";
  at: string; // ISO
}

export type LoanStatus = "awaiting_guarantor" | "awaiting_treasurer" | "active" | "declined" | "repaid";

export interface Loan {
  id: string;
  memberId: string;
  amount: number;
  months: number;
  monthlyRate: number;
  guarantorId: string;
  cover: number; // part of the loan the guarantor's savings stand behind
  status: LoanStatus;
  requestedAt: string;
  decidedAt?: string;
  decisionNote?: string;
  repaid: number;
  via: "app" | "voice";
}

export interface Promise2Pay {
  id: string;
  memberId: string;
  amount: number;
  byDate: string;
  at: string;
}

export interface Notice {
  id: string;
  at: string;
  to: "treasurer";
  text: string;
}

export interface ChamaRules {
  name: string;
  monthlyContribution: number;
  loanMonthlyRate: number;
  maxLoanMultiple: number;
  maxLoanMonths: number;
  startMonth: string;
  meeting: string;
}

export type LedgerChange =
  | { kind: "payment"; contribution: Contribution }
  | { kind: "payment_confirmed"; contribution: Contribution }
  | { kind: "loan"; loan: Loan }
  | { kind: "promise"; promise: Promise2Pay }
  | { kind: "notice"; notice: Notice }
  | { kind: "reset" };

export class LedgerError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

// ---------- dates (Nairobi) ----------

export function nairobiToday(now = new Date()): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

export const monthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + n;
  return monthKey(Math.floor(idx / 12), (idx % 12) + 1);
}

export function monthsBetween(fromKey: string, toKey: string): string[] {
  const out: string[] = [];
  for (let k = fromKey; k <= toKey; k = addMonths(k, 1)) out.push(k);
  return out;
}

export function monthName(key: string, lang: Lang): string {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1, 15));
  if (lang === "sw") {
    const sw = ["Januari", "Februari", "Machi", "Aprili", "Mei", "Juni", "Julai", "Agosti", "Septemba", "Oktoba", "Novemba", "Desemba"];
    return sw[m - 1]!;
  }
  return d.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
}

/** First Saturday of the month on or after today (Nairobi). */
export function nextMeeting(now = new Date()): { date: string; en: string; sw: string } {
  const t = nairobiToday(now);
  for (let offset = 0; offset < 3; offset++) {
    const key = addMonths(monthKey(t.y, t.m), offset);
    const [y, m] = key.split("-").map(Number) as [number, number];
    const first = new Date(Date.UTC(y, m - 1, 1));
    const sat = 1 + ((6 - first.getUTCDay() + 7) % 7);
    const isFuture = offset > 0 || sat >= t.d;
    if (isFuture) {
      const date = new Date(Date.UTC(y, m - 1, sat));
      const en = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
      const sw = `Jumamosi tarehe ${sat} ${monthName(key, "sw")}`;
      return { date: date.toISOString().slice(0, 10), en: `${en} at 2 pm`, sw: `${sw}, saa nane mchana` };
    }
  }
  throw new Error("unreachable");
}

// ---------- ledger ----------

let seq = 0;
const newId = (p: string) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export const MPESA_CODE = /^[A-Z][A-Z0-9]{9}$/;

export function normaliseMpesaCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export class Ledger {
  rules: ChamaRules;
  members: Member[] = [];
  contributions: Contribution[] = [];
  loans: Loan[] = [];
  promises: Promise2Pay[] = [];
  notices: Notice[] = [];
  private listeners = new Set<(c: LedgerChange) => void>();

  constructor(rules: ChamaRules, private clock: () => Date = () => new Date()) {
    this.rules = rules;
  }

  onChange(fn: (c: LedgerChange) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  protected emit(c: LedgerChange) {
    for (const fn of this.listeners) fn(c);
  }

  now(): Date {
    return this.clock();
  }

  currentMonth(): string {
    const t = nairobiToday(this.clock());
    return monthKey(t.y, t.m);
  }

  // ----- lookups -----

  member(id: string): Member {
    const m = this.members.find((x) => x.id === id);
    if (!m) throw new LedgerError("unknown_member", `No member ${id}`);
    return m;
  }

  memberByPhone(phone: string | undefined): Member | undefined {
    if (!phone) return undefined;
    const digits = phone.replace(/\D/g, "").slice(-9);
    if (digits.length < 9) return undefined;
    return this.members.find((m) => m.phone.replace(/\D/g, "").endsWith(digits));
  }

  /** Forgiving name match for speech: "Akinyi", "akinyi otieno", "Mama Esther". */
  findMembersByName(spoken: string): Member[] {
    const q = spoken.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !["mama", "baba", "mrs", "mr", "ms", "shosho", "mzee"].includes(w));
    if (!q.length) return [];
    const scored = this.members
      .map((m) => {
        const words = m.name.toLowerCase().split(/\s+/);
        const score = q.filter((w) => words.some((n) => n === w || (w.length >= 4 && n.startsWith(w.slice(0, 4))))).length;
        return { m, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (!scored.length) return [];
    const best = scored[0]!.score;
    return scored.filter((x) => x.score === best).map((x) => x.m);
  }

  // ----- balances -----

  savings(memberId: string): number {
    return this.contributions
      .filter((c) => c.memberId === memberId && c.status === "confirmed")
      .reduce((s, c) => s + c.amount, 0);
  }

  pendingPayments(memberId: string): Contribution[] {
    return this.contributions.filter((c) => c.memberId === memberId && c.status === "pending");
  }

  /**
   * Months before the current one that are not fully paid. Only confirmed money counts: a payment
   * reported by phone is pending until the treasurer finds it in the M-Pesa statement.
   * `countPending` is for allocating a new payment, so two reported payments cover two months.
   */
  arrears(memberId: string, countPending = false): { months: string[]; amount: number } {
    const m = this.member(memberId);
    const start = m.joinedMonth > this.rules.startMonth ? m.joinedMonth : this.rules.startMonth;
    const last = addMonths(this.currentMonth(), -1);
    if (last < start) return { months: [], amount: 0 };
    const due = monthsBetween(start, last);
    const paidByMonth = new Map<string, number>();
    for (const c of this.contributions.filter((x) => x.memberId === memberId && (countPending || x.status === "confirmed"))) {
      paidByMonth.set(c.month, (paidByMonth.get(c.month) ?? 0) + c.amount);
    }
    const months = due.filter((k) => (paidByMonth.get(k) ?? 0) < this.rules.monthlyContribution);
    const amount = months.reduce((s, k) => s + this.rules.monthlyContribution - (paidByMonth.get(k) ?? 0), 0);
    return { months, amount };
  }

  /** Confirmed money for this month (pending payments are not paid yet). */
  currentMonthPaid(memberId: string, status: Contribution["status"] = "confirmed"): number {
    const k = this.currentMonth();
    return this.contributions.filter((c) => c.memberId === memberId && c.month === k && c.status === status).reduce((s, c) => s + c.amount, 0);
  }

  activeLoan(memberId: string): Loan | undefined {
    return this.loans.find((l) => l.memberId === memberId && ["awaiting_guarantor", "awaiting_treasurer", "active"].includes(l.status));
  }

  loanTotals(loan: Pick<Loan, "amount" | "months" | "monthlyRate">) {
    const interest = Math.round(loan.amount * loan.monthlyRate * loan.months);
    const total = loan.amount + interest;
    const monthly = Math.ceil(total / loan.months);
    return { interest, total, monthly };
  }

  loanBalance(loan: Loan): number {
    return Math.max(0, this.loanTotals(loan).total - loan.repaid);
  }

  /** Savings already standing behind other people's loans. */
  committedCover(memberId: string): number {
    return this.loans
      .filter((l) => l.guarantorId === memberId && ["awaiting_guarantor", "awaiting_treasurer", "active"].includes(l.status))
      .reduce((s, l) => s + l.cover, 0);
  }

  freeSavings(memberId: string): number {
    return this.savings(memberId) - this.committedCover(memberId);
  }

  // ----- statements -----

  statement(memberId: string) {
    const m = this.member(memberId);
    const savings = this.savings(memberId);
    const arrears = this.arrears(memberId);
    const cur = this.currentMonth();
    const paidThisMonth = this.currentMonthPaid(memberId);
    const loan = this.activeLoan(memberId);
    const meeting = nextMeeting(this.clock());
    return {
      member: { name: m.name, firstName: m.firstName, role: m.role },
      savings: money(savings),
      arrears: {
        months: arrears.months.map((k) => ({ key: k, en: monthName(k, "en"), sw: monthName(k, "sw") })),
        ...money(arrears.amount),
      },
      thisMonth: {
        month: { key: cur, en: monthName(cur, "en"), sw: monthName(cur, "sw") },
        due: money(this.rules.monthlyContribution),
        paid: money(paidThisMonth),
        reportedAwaitingConfirmation: money(this.currentMonthPaid(memberId, "pending")),
        outstanding: money(Math.max(0, this.rules.monthlyContribution - paidThisMonth)),
        dueBy: meeting,
      },
      pendingConfirmation: this.pendingPayments(memberId).map((c) => ({ mpesaCode: c.mpesaCode, ...money(c.amount) })),
      loan: loan
        ? {
            status: loan.status,
            amount: money(loan.amount),
            balance: money(this.loanBalance(loan)),
            monthly: money(this.loanTotals(loan).monthly),
          }
        : null,
      guaranteeing: money(this.committedCover(memberId)),
      nextMeeting: meeting,
    };
  }

  // ----- payments -----

  recordPayment(memberId: string, amount: number, rawCode: string, via: "app" | "voice" = "voice"): Contribution {
    this.member(memberId);
    const code = normaliseMpesaCode(rawCode);
    if (!MPESA_CODE.test(code)) {
      throw new LedgerError("bad_mpesa_code", `"${rawCode}" does not look like an M-Pesa code (10 letters and digits, starting with a letter)`);
    }
    if (this.contributions.some((c) => c.mpesaCode === code)) {
      throw new LedgerError("duplicate_mpesa_code", `M-Pesa code ${code} is already recorded`);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 500_000) {
      throw new LedgerError("bad_amount", "Amount must be between 1 and 500,000 shillings");
    }
    // Apply to the oldest unpaid month first, then the current month, then advance months.
    const arrears = this.arrears(memberId, true).months;
    const target = arrears[0] ?? this.currentMonth();
    const c: Contribution = {
      id: newId("pay"),
      memberId,
      month: target,
      amount: Math.round(amount),
      mpesaCode: code,
      status: "pending",
      via,
      at: this.clock().toISOString(),
    };
    this.contributions.push(c);
    this.emit({ kind: "payment", contribution: c });
    return c;
  }

  confirmPayment(contributionId: string): Contribution {
    const c = this.contributions.find((x) => x.id === contributionId);
    if (!c) throw new LedgerError("unknown_payment", "No such payment");
    c.status = "confirmed";
    this.emit({ kind: "payment_confirmed", contribution: c });
    return c;
  }

  recordPromise(memberId: string, amount: number, byDate: string): Promise2Pay {
    this.member(memberId);
    const p: Promise2Pay = { id: newId("prm"), memberId, amount: Math.round(amount), byDate, at: this.clock().toISOString() };
    this.promises.push(p);
    this.emit({ kind: "promise", promise: p });
    return p;
  }

  // ----- loans -----

  eligibility(memberId: string, amount: number, months: number) {
    const savings = this.savings(memberId);
    const max = savings * this.rules.maxLoanMultiple;
    const reasons: string[] = [];
    const existing = this.activeLoan(memberId);
    if (existing) reasons.push(`already has a loan (${existing.status.replace(/_/g, " ")})`);
    const arrears = this.arrears(memberId);
    if (arrears.amount > 0) reasons.push(`has arrears of ${arrears.amount} shillings`);
    if (!Number.isFinite(amount) || amount < 1000) reasons.push("minimum loan is 1,000 shillings");
    if (amount > max) reasons.push(`maximum is ${this.rules.maxLoanMultiple} times savings`);
    if (!Number.isInteger(months) || months < 1 || months > this.rules.maxLoanMonths) {
      reasons.push(`repayment period must be 1 to ${this.rules.maxLoanMonths} months`);
    }
    const safeMonths = Math.min(Math.max(1, Math.round(months) || 1), this.rules.maxLoanMonths);
    const totals = this.loanTotals({ amount, months: safeMonths, monthlyRate: this.rules.loanMonthlyRate });
    return {
      eligible: reasons.length === 0,
      reasons,
      maxLoan: money(max),
      requested: money(amount),
      months: safeMonths,
      monthlyRatePercent: this.rules.loanMonthlyRate * 100,
      interest: money(totals.interest),
      totalRepayable: money(totals.total),
      monthlyRepayment: money(totals.monthly),
      guarantorCoverNeeded: money(Math.max(0, amount - savings)),
    };
  }

  guarantorCheck(borrowerId: string, guarantorId: string, cover: number) {
    const reasons: string[] = [];
    if (borrowerId === guarantorId) reasons.push("a member cannot guarantee their own loan");
    if (this.arrears(guarantorId).amount > 0) reasons.push("the guarantor has arrears");
    if (this.freeSavings(guarantorId) < cover) reasons.push("the guarantor's free savings are too low to cover it");
    return { ok: reasons.length === 0, reasons };
  }

  requestLoan(memberId: string, amount: number, months: number, guarantorId: string, via: "app" | "voice" = "voice"): Loan {
    const e = this.eligibility(memberId, amount, months);
    if (!e.eligible) throw new LedgerError("not_eligible", `Not eligible: ${e.reasons.join("; ")}`);
    const cover = e.guarantorCoverNeeded.kes;
    const g = this.guarantorCheck(memberId, guarantorId, cover);
    if (!g.ok) throw new LedgerError("bad_guarantor", g.reasons.join("; "));
    const loan: Loan = {
      id: newId("loan"),
      memberId,
      amount: Math.round(amount),
      months: e.months,
      monthlyRate: this.rules.loanMonthlyRate,
      guarantorId,
      cover,
      status: "awaiting_guarantor",
      requestedAt: this.clock().toISOString(),
      repaid: 0,
      via,
    };
    this.loans.push(loan);
    this.emit({ kind: "loan", loan });
    return loan;
  }

  /**
   * Closes a request that has no answer from its guarantor, so it can't block the member's next try
   * ("already has a loan"). The rule: a request waits for its guarantor only while the guarantor's
   * call is being placed, ringing or live. Only "accept" and "decline" are recorded on a request.
   * Every other ending closes it: the call can't be placed; it isn't answered (no answer, declined,
   * busy, failed); it ends without a yes or a no; or the guarantor wants time to think. The borrower
   * is told it is closed and may ask again (src/app.ts onOutcome, src/agent/tools.ts).
   */
  withdrawLoan(id: string) {
    const loan = this.loan(id);
    if (loan.status !== "awaiting_guarantor") throw new LedgerError("already_decided", `Loan is ${loan.status.replace(/_/g, " ")}`);
    this.loans = this.loans.filter((l) => l.id !== id);
    this.emit({ kind: "loan", loan: { ...loan, status: "declined" } });
  }

  loan(id: string): Loan {
    const l = this.loans.find((x) => x.id === id);
    if (!l) throw new LedgerError("unknown_loan", `No loan ${id}`);
    return l;
  }

  guarantorDecision(loanId: string, guarantorId: string, decision: "accept" | "decline", note?: string): Loan {
    const loan = this.loan(loanId);
    if (loan.guarantorId !== guarantorId) throw new LedgerError("not_guarantor", "This member is not the named guarantor");
    if (loan.status !== "awaiting_guarantor") throw new LedgerError("already_decided", `Loan is ${loan.status.replace(/_/g, " ")}`);
    loan.status = decision === "accept" ? "awaiting_treasurer" : "declined";
    loan.decidedAt = this.clock().toISOString();
    if (note) loan.decisionNote = note.slice(0, 300);
    this.emit({ kind: "loan", loan });
    return loan;
  }

  approveLoan(loanId: string): Loan {
    const loan = this.loan(loanId);
    if (loan.status !== "awaiting_treasurer") throw new LedgerError("not_ready", `Loan is ${loan.status.replace(/_/g, " ")}`);
    loan.status = "active";
    this.emit({ kind: "loan", loan });
    return loan;
  }

  noticeToTreasurer(text: string): Notice {
    const n: Notice = { id: newId("ntc"), at: this.clock().toISOString(), to: "treasurer", text: text.slice(0, 500) };
    this.notices.unshift(n);
    this.notices = this.notices.slice(0, 50);
    this.emit({ kind: "notice", notice: n });
    return n;
  }

  /** Public snapshot for the live ledger page. */
  snapshot() {
    return {
      rules: this.rules,
      currentMonth: this.currentMonth(),
      nextMeeting: nextMeeting(this.clock()),
      members: this.members.map((m) => {
        const loan = this.activeLoan(m.id);
        return {
          id: m.id,
          name: m.name,
          role: m.role,
          lang: m.lang,
          phone: m.phone,
          pin: m.pin, // demo data only: shown so judges can play any member
          savings: this.savings(m.id),
          arrears: this.arrears(m.id).amount,
          paidThisMonth: this.currentMonthPaid(m.id),
          pending: this.pendingPayments(m.id).reduce((s, c) => s + c.amount, 0),
          loan: loan ? { id: loan.id, status: loan.status, balance: this.loanBalance(loan) } : null,
          guaranteeing: this.committedCover(m.id),
        };
      }),
      loans: this.loans
        .slice()
        .reverse()
        .slice(0, 20)
        .map((l) => ({
          ...l,
          memberName: this.member(l.memberId).name,
          guarantorName: this.member(l.guarantorId).name,
          ...this.loanTotals(l),
        })),
      payments: this.contributions
        .filter((c) => c.via === "voice" || c.status === "pending")
        .slice(-20)
        .reverse()
        .map((c) => ({ ...c, memberName: this.member(c.memberId).name })),
      promises: this.promises.slice(-10).reverse().map((p) => ({ ...p, memberName: this.member(p.memberId).name })),
      notices: this.notices.slice(0, 15),
    };
  }

  // ----- seeding -----

  load(data: { members: Member[]; contributions: Contribution[]; loans: Loan[] }) {
    this.members = data.members;
    this.contributions = data.contributions;
    this.loans = data.loans;
    this.promises = [];
    this.notices = [];
    this.emit({ kind: "reset" });
  }
}
