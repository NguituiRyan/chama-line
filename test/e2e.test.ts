// End to end without Twilio: the real server, two simulated phones over /sim,
// and the offline scripted brain standing in for Claude.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import WebSocket from "ws";
import { createApp } from "../src/app.ts";
import { ScriptedLlm } from "../src/agent/scripted.ts";
import { createDemoLedger } from "../src/chama/seed.ts";
import { bus, type LiveEvent } from "../src/events.ts";
import { Telephony } from "../src/telephony.ts";

const clock = () => new Date("2027-01-12T09:00:00Z");
const telephony = new Telephony();
// Goodbyes are timed from an estimate of speaking time; keep it short here.
const app = createApp({ makeLedger: () => createDemoLedger(clock), llm: new ScriptedLlm(1), telephony, idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 5 } });
/** Each demo page has its own books. */
const bookFor = (pageId: string) => app.books.get(`page:${pageId}`);
let base = "";
const events: LiveEvent[] = [];
bus.on((e) => void events.push(e));

before(async () => {
  await new Promise<void>((r) => app.server.listen(0, r));
  base = `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(() => app.close());

type Msg = { type: string; token?: string; last?: boolean; description?: string };

class Phone {
  ws: WebSocket;
  inbox: Msg[] = [];
  private cursor = 0;
  constructor() {
    this.ws = new WebSocket(`${base}/sim`);
    this.ws.on("message", (d) => this.inbox.push(JSON.parse(d.toString())));
  }
  open() {
    return new Promise<void>((r, j) => {
      this.ws.once("open", () => r());
      this.ws.once("error", j);
    });
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  say(text: string) {
    this.send({ type: "prompt", voicePrompt: text, lang: "en-US", last: true });
  }
  /** Waits for the next complete reply (tokens up to last:true) and returns its text. */
  async reply(timeout = 4000): Promise<string> {
    const end = Date.now() + timeout;
    let text = "";
    while (Date.now() < end) {
      while (this.cursor < this.inbox.length) {
        const m = this.inbox[this.cursor++]!;
        if (m.type === "text") {
          text += m.token ?? "";
          if (m.last && text.trim()) return text.trim();
        }
        if (m.type === "error") throw new Error(m.description);
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`no reply; got so far: ${JSON.stringify(text)}`);
  }
  /** Reads replies until one matches (events from other calls arrive between turns). */
  async replyMatching(re: RegExp, tries = 6): Promise<string> {
    const seen: string[] = [];
    for (let i = 0; i < tries; i++) {
      const r = await this.reply(8000);
      if (re.test(r)) return r;
      seen.push(r);
    }
    throw new Error(`no reply matched ${re}; saw ${JSON.stringify(seen)}`);
  }
  async until(pred: (m: Msg) => boolean, timeout = 12000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const hit = this.inbox.slice(this.cursor).find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("timed out");
  }
}

async function waitEvent<T extends LiveEvent["type"]>(type: T, pred: (e: Extract<LiveEvent, { type: T }>) => boolean = () => true, timeout = 3000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const e = events.find((x) => x.type === type && pred(x as Extract<LiveEvent, { type: T }>));
    if (e) return e as Extract<LiveEvent, { type: T }>;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`no ${type} event`);
}

test("member call: greeting, PIN on the keypad, statement", async () => {
  const p = new Phone();
  await p.open();
  p.send({ type: "setup", customParameters: { memberId: "wanjiru", route: "sim:page-one" } });
  assert.match(await p.reply(), /Hi Wanjiru!.*PIN/);
  for (const d of "1234") p.send({ type: "dtmf", digit: d });
  assert.match(await p.reply(), /^One moment\./);
  assert.match(await p.reply(), /Thank you, Wanjiru/);
  p.say("What is my balance?");
  await p.reply(); // filler
  const statement = await p.reply();
  assert.match(statement, /You have saved twenty thousand shillings/);
  assert.match(statement, /January contribution of five thousand shillings is due/);
  p.ws.close();
});

test("account tools are refused until the PIN is right", async () => {
  const p = new Phone();
  await p.open();
  p.send({ type: "setup", customParameters: { memberId: "mutua", route: "" } });
  await p.reply();
  p.say("nine nine nine nine");
  await p.reply();
  // Mutua prefers Swahili, so Chama Line answers him in Swahili.
  assert.match(await p.reply(), /PIN hiyo haikulingana. Umebaki na nafasi 2/);
  p.ws.close();
});

test("interrupting stops the reply mid-sentence", async () => {
  const slowApp = createApp({ makeLedger: () => createDemoLedger(clock), llm: new ScriptedLlm(40), telephony: new Telephony() });
  await new Promise<void>((r) => slowApp.server.listen(0, r));
  const ws = new WebSocket(`ws://127.0.0.1:${(slowApp.server.address() as AddressInfo).port}/sim`);
  const got: Msg[] = [];
  ws.on("message", (d) => void got.push(JSON.parse(d.toString())));
  await new Promise((r) => ws.once("open", r));
  ws.send(JSON.stringify({ type: "setup", customParameters: { memberId: "brian" } }));
  await new Promise((r) => setTimeout(r, 50));
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: "hello there", last: true }));
  await new Promise((r) => setTimeout(r, 130)); // a few words in
  ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "Please tell" }));
  await new Promise((r) => setTimeout(r, 60)); // let words already on the wire land
  const before = got.length;
  await new Promise((r) => setTimeout(r, 400));
  const tokensAfter = got.slice(before).filter((m) => m.type === "text" && m.token);
  assert.equal(tokensAfter.length, 0, "no more words after the interrupt");
  const cut = events.find((e) => e.type === "transcript" && e.speaker === "agent" && e.text.endsWith("…"));
  assert.ok(cut, "transcript marks the cut-off reply");
  ws.close();
  await slowApp.close();
});

test("loan with a live guarantor call: the guarantor's yes reaches the borrower's call", async () => {
  const member = new Phone();
  await member.open();
  member.send({ type: "setup", customParameters: { memberId: "wanjiru", route: "sim:page-two" } });
  await member.reply();
  member.say("my pin is 1 2 3 4");
  await member.reply();
  await member.reply();
  member.say("I'd like a loan of 30,000 over 3 months");
  await member.reply();
  assert.match(await member.reply(), /You can borrow thirty thousand shillings over 3 months.*Who will be your guarantor/);
  member.say("Akinyi");
  await member.reply();
  assert.match(await member.reply(), /calling Akinyi right now/);

  const ring = await waitEvent("sim-incoming", (e) => e.pageId === "page-two");
  assert.equal(ring.call.role, "guarantor");

  const guarantor = new Phone();
  await guarantor.open();
  guarantor.send({ type: "setup", customParameters: { simCallId: ring.call.simCallId } });
  assert.match(await guarantor.reply(), /Am I speaking with Akinyi/);
  guarantor.say("yes it's me");
  assert.match(await guarantor.reply(), /PIN/);
  guarantor.say("2468");
  await guarantor.reply();
  await guarantor.reply();
  assert.match(await guarantor.reply(), /Wanjiru has asked to borrow thirty thousand shillings over 3 months.*Do you accept/);
  guarantor.say("yes I accept");

  // The guarantor's call ends itself after saying goodbye; only then does the borrower's call speak.
  await guarantor.until((m) => m.type === "end");
  const update = await member.replyMatching(/^Good news!/);
  assert.match(update, /Akinyi has just accepted/i);
  const ledger = bookFor("page-two");
  const loan = ledger.loans.find((l) => l.memberId === "wanjiru")!;
  assert.equal(loan.status, "awaiting_treasurer");
  assert.ok(ledger.notices.some((n) => /Akinyi/.test(n.text) && /accept/i.test(n.text)));
  member.ws.close();
});

test("a guarantor who never picks up is reported back to the borrower", async () => {
  const member = new Phone();
  await member.open();
  member.send({ type: "setup", customParameters: { memberId: "grace", route: "sim:page-three" } });
  await member.reply();
  member.say("4321");
  await member.reply();
  await member.reply();
  member.say("loan of 10000 for 2 months");
  await member.reply();
  await member.reply();
  member.say("Fatuma");
  await member.reply();
  await member.reply();
  const ring = await waitEvent("sim-incoming", (e) => e.pageId === "page-three");
  telephony.finishSim(ring.call.simCallId, "no-answer");
  assert.match(await member.replyMatching(/^I've just heard back/), /Fatuma did not pick up, so the loan request has been closed/);
  assert.equal(bookFor("page-three").activeLoan("grace"), undefined, "the unanswered request is closed, not left waiting");
  member.ws.close();
});

const post = (path: string, body: unknown) =>
  fetch(`${base.replace(/^ws/, "http")}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Wanjiru verifies and asks for 30,000 over 3 months with Akinyi as guarantor; returns the ring on phone 2. */
async function wanjiruAsksAkinyi(member: Phone, pageId: string) {
  member.send({ type: "setup", customParameters: { memberId: "wanjiru", route: `sim:${pageId}` } });
  await member.reply();
  member.say("my pin is 1 2 3 4");
  await member.reply();
  await member.reply();
  member.say("I'd like a loan of 30,000 over 3 months");
  await member.reply();
  await member.reply();
  member.say("Akinyi");
  await member.reply();
  assert.match(await member.reply(), /calling Akinyi right now/);
  return waitEvent("sim-incoming", (e) => e.pageId === pageId);
}

test("a guarantor who presses Decline on the ring: the request is closed, the borrower is told once, and can try again", async () => {
  const member = new Phone();
  await member.open();
  const ring = await wanjiruAsksAkinyi(member, "page-five");
  const ledger = bookFor("page-five");
  assert.equal(ledger.activeLoan("wanjiru")?.status, "awaiting_guarantor");

  await post("/api/sim/decline", { simCallId: ring.call.simCallId });
  const told = await member.replyMatching(/^I've just heard back/);
  assert.match(told, /Akinyi could not take the call right now, so the loan request has been closed\. You can try Akinyi again, or name another guarantor\./);
  assert.doesNotMatch(told, /saved|follow up/);
  assert.equal(ledger.activeLoan("wanjiru"), undefined, "nothing left awaiting the guarantor");
  assert.ok(ledger.notices.some((n) => /Akinyi could not take the call right now about Wanjiru's loan request, so the request was closed/.test(n.text)));

  // Not "already has a loan": asking again rings Akinyi again.
  member.say("Please try Akinyi again");
  await member.reply();
  assert.match(await member.reply(), /calling Akinyi right now/);
  const again = await waitEvent("sim-incoming", (e) => e.pageId === "page-five" && e.call.simCallId !== ring.call.simCallId);
  assert.equal(again.call.role, "guarantor");
  assert.equal(ledger.activeLoan("wanjiru")?.status, "awaiting_guarantor");
  telephony.finishSim(again.call.simCallId, "no-answer");
  await member.replyMatching(/Akinyi did not pick up/);
  member.ws.close();
});

test("a guarantor who wants time to think: the request is closed, and the borrower hears one line that says so", async () => {
  const member = new Phone();
  await member.open();
  const ring = await wanjiruAsksAkinyi(member, "page-six");
  const guarantor = new Phone();
  await guarantor.open();
  guarantor.send({ type: "setup", customParameters: { simCallId: ring.call.simCallId } });
  assert.match(await guarantor.reply(), /Am I speaking with Akinyi/);
  guarantor.say("yes it's me");
  await guarantor.reply();
  guarantor.say("2468");
  await guarantor.reply();
  await guarantor.reply();
  assert.match(await guarantor.reply(), /Do you accept/);
  guarantor.say("Let me think about it");
  await guarantor.until((m) => m.type === "end");

  const ledger = bookFor("page-six");
  const told = await member.replyMatching(/wants time to think/);
  assert.match(told, /Akinyi wants time to think before guaranteeing the loan, so the request is closed for now\. You can ask again once Akinyi has decided/);
  assert.equal(ledger.activeLoan("wanjiru"), undefined, "the request is closed, so it can't block the next one");
  assert.ok(ledger.notices.some((n) => /Akinyi \w+ wants time to think about guaranteeing Wanjiru \w+'s loan of 30,000 shillings, so the request was closed/.test(n.text)));
  // The end of the guarantor's call adds nothing that contradicts it.
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!ledger.notices.some((n) => /without an answer|did not pick up|could not take the call/.test(n.text)));
  const allSaid = member.inbox.flatMap((m) => (m.type === "text" ? [m.token ?? ""] : [])).join("");
  assert.equal(allSaid.match(/wants time to think/g)?.length, 1, "told once");
  assert.doesNotMatch(allSaid, /without an answer/);
  member.ws.close();
});

test("treasurer's Remind button: Chama Line phones a member in arrears and records a promise", async () => {
  const http = base.replace(/^ws/, "http");
  const res = await fetch(`${http}/api/reminder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memberId: "brian", route: "sim:page-four", pageId: "page-four" }),
  });
  assert.equal(res.status, 200);
  const ring = await waitEvent("sim-incoming", (e) => e.pageId === "page-four");
  assert.equal(ring.call.role, "reminder");
  const phone = new Phone();
  await phone.open();
  phone.send({ type: "setup", customParameters: { simCallId: ring.call.simCallId } });
  assert.match(await phone.reply(), /Am I speaking with Brian/);
  phone.say("yes, 4 0 4 0");
  await phone.reply();
  await phone.reply();
  assert.match(await phone.reply(), /behind by five thousand shillings.*when can you pay/i);
  phone.say("I will pay on Friday");
  await phone.replyMatching(/noted that for the treasurer/);
  const ledger = bookFor("page-four");
  assert.ok(ledger.promises.some((p) => p.memberId === "brian"));
  assert.ok(ledger.notices.some((n) => /Brian Omondi promised to pay/.test(n.text)));
  await phone.until((m) => m.type === "end");
});

test("every visitor gets their own demo books, and Reset only resets yours", async () => {
  const http = base.replace(/^ws/, "http");
  // page-two's Wanjiru asked for a loan in an earlier test; a new visitor's Wanjiru has none.
  assert.ok(bookFor("page-two").loans.some((l) => l.memberId === "wanjiru"));
  assert.equal(bookFor("page-fresh").loans.some((l) => l.memberId === "wanjiru"), false);
  const res = await fetch(`${http}/api/reset`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pageId: "page-fresh" }) });
  assert.equal(res.status, 200);
  assert.ok(bookFor("page-two").loans.some((l) => l.memberId === "wanjiru"), "another visitor's reset must not touch page-two");
  const noPage = await fetch(`${http}/api/reset`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(noPage.status, 400);
});
