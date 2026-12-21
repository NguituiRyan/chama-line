// Demo chama: 15 fictional members, KES 5,000 a month from September 2026,
// loans at 5% a month. Names, phones, PINs and M-Pesa codes are all made up.
// History is generated relative to "now", so the demo always looks current.

import { addMonths, Ledger, monthsBetween, type ChamaRules, type Contribution, type Loan, type Member } from "./ledger.ts";

export const DEMO_RULES: ChamaRules = {
  name: "Tujenge Pamoja Chama",
  monthlyContribution: 5000,
  loanMonthlyRate: 0.05,
  maxLoanMultiple: 3,
  maxLoanMonths: 6,
  startMonth: "2026-09",
  meeting: "First Saturday of every month, 2 pm",
};

type SeedMember = Omit<Member, "id" | "firstName" | "joinedMonth" | "phone"> & { key: string };

const PEOPLE: SeedMember[] = [
  { key: "wanjiru", name: "Wanjiru Kamau", pin: "1234", lang: "en", role: "member" },
  { key: "akinyi", name: "Akinyi Otieno", pin: "2468", lang: "en", role: "member" },
  { key: "mutua", name: "Mutua Kilonzo", pin: "1357", lang: "sw", role: "member" },
  { key: "esther", name: "Esther Nduta", pin: "1111", lang: "sw", role: "member" },
  { key: "grace", name: "Grace Wambui", pin: "4321", lang: "en", role: "treasurer" },
  { key: "joseph", name: "Joseph Kiprono", pin: "5050", lang: "en", role: "chair" },
  { key: "fatuma", name: "Fatuma Hassan", pin: "7070", lang: "sw", role: "secretary" },
  { key: "peter", name: "Peter Njoroge", pin: "2020", lang: "en", role: "member" },
  { key: "mercy", name: "Mercy Chebet", pin: "3030", lang: "en", role: "member" },
  { key: "brian", name: "Brian Omondi", pin: "4040", lang: "en", role: "member" },
  { key: "david", name: "David Mwangi", pin: "6060", lang: "en", role: "member" },
  { key: "lucy", name: "Lucy Atieno", pin: "8080", lang: "sw", role: "member" },
  { key: "samuel", name: "Samuel Barasa", pin: "9090", lang: "en", role: "member" },
  { key: "naomi", name: "Naomi Jepkosgei", pin: "1212", lang: "en", role: "member" },
  { key: "hassan", name: "Hassan Abdi", pin: "3434", lang: "sw", role: "member" },
];

/** Seeded phone numbers are display-only. Telephony refuses to dial anything in this set. */
export const SEED_PHONES = new Set<string>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function mpesaCode(rand: () => number): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  let out = "T" + letters[Math.floor(rand() * letters.length)];
  while (out.length < 10) out += chars[Math.floor(rand() * chars.length)];
  return out;
}

export function seedLedger(ledger: Ledger) {
  const rand = rng(20270125);
  const start = DEMO_RULES.startMonth;
  const current = ledger.currentMonth();
  const lastFull = addMonths(current, -1);
  const pastMonths = lastFull >= start ? monthsBetween(start, lastFull) : [];

  const members: Member[] = PEOPLE.map((p, i) => {
    const phone = `+2547000001${String(i + 1).padStart(2, "0")}`;
    SEED_PHONES.add(phone);
    return {
      id: p.key,
      name: p.name,
      firstName: p.name.split(" ")[0]!,
      phone,
      pin: p.pin,
      lang: p.lang,
      role: p.role,
      joinedMonth: start,
    };
  });

  const contributions: Contribution[] = [];
  const now = ledger.now();
  const pay = (memberId: string, month: string, amount: number) => {
    const [y, m] = month.split("-").map(Number) as [number, number];
    const day = 1 + Math.floor(rand() * 6);
    const at = new Date(Date.UTC(y, m - 1, day, 6 + Math.floor(rand() * 10)));
    contributions.push({
      id: `seed_${memberId}_${month}_${contributions.length}`,
      memberId,
      month,
      amount,
      mpesaCode: mpesaCode(rand),
      status: "confirmed",
      via: "app",
      at: (at > now ? now : at).toISOString(),
    });
  };

  for (const m of members) {
    for (const [i, month] of pastMonths.entries()) {
      const fromEnd = pastMonths.length - i;
      if (m.id === "mutua" && fromEnd <= 2) continue; // two months behind: reminder-call demo
      if (m.id === "brian" && fromEnd <= 1) continue; // one month behind
      pay(m.id, month, DEMO_RULES.monthlyContribution);
    }
    // About two thirds have already paid this month.
    const paidAlready = !["wanjiru", "mutua", "brian", "esther", "samuel"].includes(m.id);
    if (paidAlready) pay(m.id, current, DEMO_RULES.monthlyContribution);
  }
  // Akinyi saved extra (lump-sum shares), which is why she is a strong guarantor.
  if (pastMonths.length) pay("akinyi", pastMonths[0]!, 15_000);

  const loans: Loan[] = [];
  if (pastMonths.length >= 2) {
    const started = pastMonths[pastMonths.length - 2]!;
    const [y, mo] = started.split("-").map(Number) as [number, number];
    const amount = 30_000;
    const months = 3;
    const total = amount + amount * DEMO_RULES.loanMonthlyRate * months;
    loans.push({
      id: "loan_seed_peter",
      memberId: "peter",
      amount,
      months,
      monthlyRate: DEMO_RULES.loanMonthlyRate,
      guarantorId: "joseph",
      cover: 15_000,
      status: "active",
      requestedAt: new Date(Date.UTC(y, mo - 1, 10)).toISOString(),
      decidedAt: new Date(Date.UTC(y, mo - 1, 10, 12)).toISOString(),
      repaid: Math.ceil(total / months) * Math.min(2, pastMonths.length - 1),
      via: "app",
    });
  }

  ledger.load({ members, contributions, loans });
}

export function createDemoLedger(clock?: () => Date): Ledger {
  const ledger = new Ledger(DEMO_RULES, clock);
  seedLedger(ledger);
  return ledger;
}
