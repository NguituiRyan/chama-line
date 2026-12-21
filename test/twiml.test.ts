// The TwiML Twilio runs for every call: ConversationRelay with an English and a
// Kiswahili <Language> block, so a mid-call switch has a voice and recogniser ready.

import assert from "node:assert/strict";
import { test } from "node:test";

// Config is read once at import, so set the public URL first.
process.env.PUBLIC_URL = "https://chamaline.example.test/";
const { relayTwiml, sayTwiml } = await import("../src/twiml.ts");

test("relay TwiML: one ConversationRelay, both languages, keypad and barge-in on, values escaped", () => {
  const xml = relayTwiml({ params: { role: "member", memberId: "mutua", greeting: `Habari "Mutua" & karibu` }, greeting: "Habari Mutua", lang: "sw", hints: ["chama", "M-Pesa"] });
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?><Response><Connect action="https:\/\/chamaline\.example\.test\/twiml\/relay-ended"><ConversationRelay /);
  assert.match(xml, /url="wss:\/\/chamaline\.example\.test\/relay"/, "wss on the public host, trailing slash dropped");
  assert.match(xml, / language="sw-KE"/, "starts in the member's language");
  assert.match(xml, /interruptible="any"/);
  assert.match(xml, /dtmfDetection="true"/);
  assert.match(xml, /hints="chama,M-Pesa"/);
  assert.equal(xml.match(/<Language /g)?.length, 2);
  assert.match(xml, /<Language code="en-US" ttsProvider="ElevenLabs" voice="[^"]+" transcriptionProvider="Deepgram" speechModel="nova-3-general"\/>/);
  assert.match(xml, /<Language code="sw-KE" ttsProvider="ElevenLabs" voice="[^"]+-v4" transcriptionProvider="Deepgram"/);
  assert.match(xml, /<Parameter name="greeting" value="Habari &quot;Mutua&quot; &amp; karibu"\/>/);
  assert.doesNotMatch(xml, /speaker-events/, "speaker events stay off unless RELAY_SPEAKER_EVENTS=1");
});

test("fallback TwiML says sorry and hangs up", () => {
  assert.equal(sayTwiml("Sorry & bye"), `<?xml version="1.0" encoding="UTF-8"?><Response><Say>Sorry &amp; bye</Say><Hangup/></Response>`);
});
