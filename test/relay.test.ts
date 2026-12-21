// The two sockets as a client sees them: /relay (Twilio, signature-checked)
// and /sim (the demo page), including frames no honest client would send.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import twilio from "twilio";
import WebSocket from "ws";
import { createApp } from "../src/app.ts";
import { createDemoLedger } from "../src/chama/seed.ts";
import { config } from "../src/config.ts";
import { Telephony } from "../src/telephony.ts";
import { ScriptLlm, clock, sleep, waitFor } from "./helpers.ts";

// Twilio "configured" for this test process only (each test file runs in its own process).
Object.assign(config.twilio, { accountSid: "ACtest", authToken: "test-auth-token", phoneNumber: "+15550001111", validateSignatures: true });
(config as { publicUrl: string }).publicUrl = "https://chamaline.example";

const llm = new ScriptLlm((req) => {
  const last = JSON.stringify(req.messages.at(-1));
  return /PIN|2 4 6 8/.test(last) && !/tool_result/.test(last)
    ? { text: "One moment.", tools: [{ name: "identify_member", input: { pin: "2468", name: "Akinyi" } }] }
    : { text: "Okay." };
});
const app = createApp({ makeLedger: () => createDemoLedger(clock), llm, telephony: new Telephony(), idle: { nudgeMs: 0, hangupMs: 0, msPerChar: 0 } });
let port = 0;
before(async () => {
  await new Promise<void>((r) => app.server.listen(0, r));
  port = (app.server.address() as AddressInfo).port;
});
after(() => app.close());

type Msg = { type: string; token?: string; last?: boolean };
function connect(path: string, headers: Record<string, string> = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
  const inbox: Msg[] = [];
  ws.on("message", (d) => inbox.push(JSON.parse(d.toString())));
  const opened = new Promise<number>((resolve) => {
    ws.once("open", () => resolve(101));
    ws.once("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
    ws.once("error", () => resolve(0));
  });
  const spoken = () => inbox.filter((m) => m.type === "text").map((m) => m.token).join("");
  return { ws, inbox, opened, spoken };
}

test("/relay refuses a socket without a valid Twilio signature", async () => {
  assert.equal(await connect("/relay").opened, 403);
  assert.equal(await connect("/relay", { "X-Twilio-Signature": "forged" }).opened, 403);
});

test("/relay with a valid signature: caller ID says Wanjiru, Akinyi verifies with her own PIN", async () => {
  const sig = twilio.getExpectedTwilioSignature(config.twilio.authToken, "wss://chamaline.example/relay", {});
  const c = connect("/relay", { "X-Twilio-Signature": sig });
  assert.equal(await c.opened, 101);
  c.ws.send(JSON.stringify({ type: "setup", sessionId: "VX1", callSid: "CA_relay_1", from: "+254700000101", to: "+15550001111", direction: "inbound", customParameters: { role: "member", book: "tel:+254700000101", route: "", lang: "en", greeting: "Hello" } }));
  c.ws.send(JSON.stringify({ type: "prompt", voicePrompt: "This is Akinyi, my PIN is 2 4 6 8", lang: "en-US", last: true }));
  await waitFor(() => c.spoken().includes("Okay."), 2000, "reply");
  const ledger = app.books.get("tel:+254700000101");
  assert.ok(ledger.notices.some((n) => /Akinyi \w+ passed the PIN check on a call from Wanjiru/.test(n.text)));
  c.ws.close();
});

test("/sim survives malformed frames and a second setup; the call carries on", async () => {
  const c = connect("/sim");
  assert.equal(await c.opened, 101);
  c.ws.send(JSON.stringify({ type: "setup", customParameters: { memberId: "wanjiru", route: "sim:page12345" } }));
  for (const raw of ["not json", "[1,2,3]", "null", '{"type":"prompt","voicePrompt":5}', '{"type":"dtmf","digit":{}}', '{"type":"setup","customParameters":{"book":"page:someoneelse","role":"guarantor"}}', '{"type":"interrupt","utteranceUntilInterrupt":7}', '{"type":"mystery"}']) {
    c.ws.send(raw);
  }
  await sleep(50);
  assert.equal(c.ws.readyState, WebSocket.OPEN, "the socket is still open");
  const before = llm.requests.length;
  c.ws.send(JSON.stringify({ type: "prompt", voicePrompt: "What's my balance?", lang: "en-US", last: true }));
  await waitFor(() => llm.requests.length === before + 1, 2000, "a normal turn");
  const res = await fetch(`http://127.0.0.1:${port}/healthz`);
  assert.equal(res.status, 200, "the server is still up");
  c.ws.close();
});
