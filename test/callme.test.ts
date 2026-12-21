// "Call me": Chama Line rings a visitor's mobile. The call must belong to the
// visitor's page (its books, its live feed, its phone 2 for the guarantor), and
// a page may never point the guarantor call at someone else's page.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";

// Config is read once at import: pretend Twilio is set up (no real call is placed;
// the telephony below only records what would be dialled).
process.env.PUBLIC_URL = "https://chamaline.example.test";
process.env.TWILIO_ACCOUNT_SID = `AC${"0".repeat(32)}`;
process.env.TWILIO_AUTH_TOKEN = "test-token-not-real";
process.env.TWILIO_PHONE_NUMBER = "+15550000000";
process.env.CALL_ME_ALLOWED_PREFIXES = "+1,+254";
const { createApp, ownPageRoute } = await import("../src/app.ts");
const { ScriptedLlm } = await import("../src/agent/scripted.ts");
const { createDemoLedger } = await import("../src/chama/seed.ts");
const { Telephony, parseRoute } = await import("../src/telephony.ts");
type OutboundCall = import("../src/telephony.ts").OutboundCall;

class RecordingTelephony extends Telephony {
  calls: OutboundCall[] = [];
  override async placeCall(call: OutboundCall) {
    this.calls.push(call);
    return { id: `CA${this.calls.length}`, mode: "twilio" as const };
  }
}

const telephony = new RecordingTelephony();
const app = createApp({ makeLedger: () => createDemoLedger(() => new Date("2027-01-12T09:00:00Z")), llm: new ScriptedLlm(1), telephony, idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 1 } });
let base = "";
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(() => app.close());

const callMe = (body: Record<string, string>) =>
  fetch(`${base}/api/call-me`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("'Call me' rings the visitor's mobile with the page's books and the page's phone 2 for a guarantor", async () => {
  const res = await callMe({ number: "+254 712 345 678", memberId: "wanjiru", pageId: "page-abc123", guarantorRoute: "sim:page-abc123" });
  assert.equal(res.status, 200);
  const call = telephony.calls.at(-1)!;
  assert.deepEqual(call.route, { kind: "phone", number: "+254712345678" });
  assert.equal(call.role, "member");
  assert.equal(call.params.book, "page:page-abc123", "the call uses the page's books, so it shows on that page");
  assert.equal(call.params.route, "sim:page-abc123");
  assert.equal(call.params.memberId, "wanjiru");
});

test("'Call me' won't ring a guarantor on another visitor's page", async () => {
  await callMe({ number: "+254712345679", memberId: "wanjiru", pageId: "page-abc123", guarantorRoute: "client:web-someone-else" });
  assert.equal(parseRoute(telephony.calls.at(-1)!.params.route ?? "").kind, "none");
});

test("'Call me' needs the page it was pressed on", async () => {
  const before = telephony.calls.length;
  const res = await callMe({ number: "+254712345670", memberId: "wanjiru" });
  assert.equal(res.status, 400);
  assert.equal(telephony.calls.length, before);
});

test("a page may only route calls to its own phone 2", () => {
  assert.deepEqual(ownPageRoute({ kind: "sim", pageId: "p1-abcdef" }, "p1-abcdef"), { kind: "sim", pageId: "p1-abcdef" });
  assert.deepEqual(ownPageRoute({ kind: "client", identity: "web-p1-abcdef" }, "p1-abcdef"), { kind: "client", identity: "web-p1-abcdef" });
  assert.equal(ownPageRoute({ kind: "sim", pageId: "p2-abcdef" }, "p1-abcdef").kind, "none");
  assert.equal(ownPageRoute({ kind: "client", identity: "web-p2-abcdef" }, "p1-abcdef").kind, "none");
  assert.equal(ownPageRoute({ kind: "phone", number: "+254712345678" }, "p1-abcdef").kind, "none");
});
