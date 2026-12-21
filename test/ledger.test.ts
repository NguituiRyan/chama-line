import { test } from "node:test";
import assert from "node:assert/strict";
import { createDemoLedger } from "../src/chama/seed.ts";
import { nextMeeting } from "../src/chama/ledger.ts";
import { numberToEnglish, numberToSwahili, spokenShillings } from "../src/chama/money.ts";

// Tuesday 12 January 2027, 12:00 in Nairobi
const clock = () => new Date("2027-01-12T09:00:00Z");

test("spoken amounts in English and Swahili", () => {
  assert.equal(spokenShillings(48_000, "en"), "forty-eight thousand shillings");
  assert.equal(spokenShillings(48_000, "sw"), "shilingi elfu arobaini na nane");
  assert.equal(numberToSwahili(12_500), "elfu kumi na mbili na mia tano");
  assert.equal(numberToSwahili(150_000), "laki moja na elfu hamsini");
  assert.equal(numberToSwahili(1_250_000), "milioni moja na laki mbili na elfu hamsini");
  assert.equal(numberToEnglish(1_005), "one thousand and five");
  assert.equal(numberToEnglish(12_500), "twelve thousand five hundred");
});

test("next meeting is the first Saturday on or after today", () => {
  assert.equal(nextMeeting(clock()).date, "2027-02-06");
  assert.equal(nextMeeting(new Date("2027-01-01T09:00:00Z")).date, "2027-01-02");
});

test("seeded balances and arrears", () => {
  const l = createDemoLedger(clock);
  assert.equal(l.members.length, 15);
  assert.equal(l.savings("wanjiru"), 20_000);
  assert.equal(l.arrears("wanjiru").amount, 0);
  assert.deepEqual(l.arrears("mutua").months, ["2026-11", "2026-12"]);
  assert.equal(l.arrears("mutua").amount, 10_000);
  assert.equal(l.savings("akinyi"), 40_000);
});

test("loan eligibility, guarantor and decision flow", () => {
  const l = createDemoLedger(clock);
  const e = l.eligibility("wanjiru", 40_000, 4);
  assert.equal(e.eligible, true);
  assert.equal(e.interest.kes, 8_000);
  assert.equal(e.monthlyRepayment.kes, 12_000);
  assert.equal(e.guarantorCoverNeeded.kes, 20_000);
  assert.equal(e.monthlyRepayment.sw, "shilingi elfu kumi na mbili");

  assert.equal(l.eligibility("wanjiru", 70_000, 4).eligible, false); // over 3x savings
  assert.equal(l.eligibility("mutua", 5_000, 2).eligible, false); // arrears
  assert.equal(l.guarantorCheck("wanjiru", "mutua", 20_000).ok, false); // guarantor in arrears

  const loan = l.requestLoan("wanjiru", 40_000, 4, "akinyi");
  assert.equal(loan.status, "awaiting_guarantor");
  assert.equal(l.committedCover("akinyi"), 20_000);
  assert.throws(() => l.guarantorDecision(loan.id, "joseph", "accept"), /not the named guarantor/);
  l.guarantorDecision(loan.id, "akinyi", "accept");
  assert.equal(l.loan(loan.id).status, "awaiting_treasurer");
  l.approveLoan(loan.id);
  assert.equal(l.activeLoan("wanjiru")?.status, "active");
});

test("payments: M-Pesa code validation, duplicates, oldest month first", () => {
  const l = createDemoLedger(clock);
  assert.throws(() => l.recordPayment("mutua", 5000, "12345"), /does not look like an M-Pesa code/);
  const c = l.recordPayment("mutua", 5000, "t k 4 x 7 q 2 p z 9");
  assert.equal(c.mpesaCode, "TK4X7Q2PZ9");
  assert.equal(c.month, "2026-11");
  assert.equal(c.status, "pending");
  assert.throws(() => l.recordPayment("mutua", 5000, "TK4X7Q2PZ9"), /already recorded/);
  // Pending is not paid: arrears and this month's "paid" move only when the treasurer confirms.
  assert.equal(l.arrears("mutua").amount, 10_000);
  const second = l.recordPayment("mutua", 5000, "TK4X7Q2PZ8");
  assert.equal(second.month, "2026-12", "a second reported payment covers the next unpaid month");
  l.confirmPayment(c.id);
  assert.equal(l.arrears("mutua").amount, 5_000);
  const w = l.recordPayment("wanjiru", 2000, "TA1B2C3D4E");
  assert.equal(l.currentMonthPaid("wanjiru"), 0);
  assert.equal(l.statement("wanjiru").thisMonth.reportedAwaitingConfirmation.kes, 2000);
  l.confirmPayment(w.id);
  assert.equal(l.currentMonthPaid("wanjiru"), 2000);
});

test("speech-friendly name lookup", () => {
  const l = createDemoLedger(clock);
  assert.deepEqual(l.findMembersByName("Akinyi").map((m) => m.id), ["akinyi"]);
  assert.deepEqual(l.findMembersByName("mama Esther").map((m) => m.id), ["esther"]);
  assert.equal(l.memberByPhone("0700000101")?.id, "wanjiru");
});
