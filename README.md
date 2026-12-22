# Chama Line

**A voice treasurer for Kenyan savings groups, in English and Kiswahili.**
Members phone Chama Line to check their balance and arrears, report an M-Pesa contribution, or ask for a loan. When a loan needs a guarantor, Chama Line **phones the guarantor during the call**, asks them to accept, and brings their answer back into the borrower's call.

Built on **Twilio ConversationRelay** (speech in and out, barge-in, keypad) and **Claude** (tool calling over a chama ledger).

> Around a third of Kenyan adults take part in informal groups such as chamas ([FinAccess 2024](https://www.fsdkenya.org/blogs-publications/finaccess-2024-spotlight-1/)). Most of the records live in exercise books and WhatsApp groups, and the treasurer answers the same questions every week. Chama Line works on any phone: no app, no smartphone, no data bundle.

- **Live demo:** _link added at deployment_
- **Call it:** _number added at deployment_
- **Video (under 3 min):** _link added at submission_

---

## Try it (for judges)

You don't need an account. The demo chama, *Tujenge Pamoja Chama*, has 15 fictional members, and their PINs are shown on the page. **Every visitor gets their own fresh copy of the chama**, so the steps below work for every judge, and nothing you do affects anyone else. **Reset my demo chama** puts your copy back to the start.

### Option A: call from your browser (recommended, 2 minutes)

1. Open the live demo and allow the microphone.
2. Under **Pick who you are**, choose **Wanjiru Kamau** (PIN 1234).
3. Press **Call Chama Line**. When asked, say "one two three four" or type it on the keypad.
4. Say: *"What's my balance?"* You'll hear her savings and what is due before the next meeting.
5. Say: *"Can I borrow 30,000 over 3 months?"* Chama Line checks the chama's rules and reads out the monthly repayment.
6. Say: *"My guarantor is Akinyi."* **The second phone on the page rings.** Answer it. You are now Akinyi.
7. As Akinyi: *"Yes, it's me"*, then PIN *"two four six eight"*, then *"Yes, I accept."*
8. Akinyi's call ends, and **Wanjiru's call hears the answer straight away**. The loan appears in **The chama's books, live** as *awaiting treasurer*. Press **Approve as treasurer**.

More to try:
- **Kiswahili:** pick **Mutua Kilonzo** (PIN 1357), or say *"Tuongee Kiswahili"* at any point. Chama Line switches its speech recognition and its spoken language to Kiswahili (sw-KE). For now both languages use the same ElevenLabs voice; choosing a separate Kiswahili voice is a go-live step (GO-LIVE.md).
- **Report a payment:** *"I've paid 5,000, the code is TK4X7Q2PZ9."* Chama Line spells the code back, applies it to the oldest unpaid month, and asks the treasurer to confirm it.
- **Interrupt it:** start talking while it speaks. It stops mid-sentence and listens.
- **Payment reminder:** in the books, press **Remind** next to Mutua. Chama Line phones him (the second phone rings), reads his arrears kindly, and records a promise to pay.
- **Wrong PIN three times:** the call locks and the treasurer is alerted.
- **Speed:** with Claude, each reply in the live call feed shows our server's time from receiving the caller's words to sending the first word back (phone speech recognition and the voice add to this). The offline brain shows no timing.

### Option B: call the number

Call the number above from any phone. Chama Line asks for your name and PIN. Any member from the page works.

**Dialling in uses a separate demo chama that isn't shown on the page.** Your phone number gets its own copy of the chama, so the call doesn't appear in the page's live feed or books, and it can't ring the page's second phone for a guarantor. To watch a call live on the page, use option C (**Call me**), or option A.

### Option C: let Chama Line call your mobile

On the demo page, enter your number under **Or let Chama Line call your mobile**. You play the member you picked on your own phone. The call belongs to your page: it shows in full in the live feed, uses your page's demo chama, and the guarantor call still rings on the page.

### No microphone?

Press **No microphone? Type instead** on the first phone. You get the same agent over the same ConversationRelay protocol, with typed lines and suggested phrases you can tap.

---

## How it works

```mermaid
flowchart LR
    A["Member's phone<br/>or browser (Twilio Voice SDK)"] -- voice --> B["Twilio<br/>ConversationRelay<br/>STT · TTS · barge-in · DTMF"]
    B -- "WebSocket /relay<br/>prompt · interrupt · dtmf" --> C["Chama Line server<br/>(Node, Express, ws)"]
    C -- "text tokens, streamed" --> B
    C <-- "streaming + tool use" --> D["Claude"]
    C <--> E[("Chama ledger<br/>savings · arrears · loans · guarantees")]
    C -- "loan request:<br/>calls.create" --> F["Twilio outbound call<br/>to the guarantor"]
    F -- "second ConversationRelay session" --> C
    C -. "guarantor's answer injected<br/>into the borrower's live call" .-> B
    C -- "SSE" --> G["Live demo page<br/>books · transcript · tools"]
```

- **One WebSocket per call.** Twilio turns speech into text and sends `prompt` messages. The server streams Claude's reply back as `text` tokens, so speech starts within the first sentence.
- **Real barge-in.** On an `interrupt` message, the server aborts the Claude stream at once. It tells the model which words the caller actually heard, so the next reply picks up correctly.
- **Two live calls, one conversation.** `request_loan` creates the loan and places an outbound call to the guarantor through the Twilio REST API. That call gets its own ConversationRelay session with a guarantor persona. When the guarantor decides, the result is injected into the borrower's call as an event, and Chama Line tells them without being asked. If nobody picks up, or the guarantor wants time to think, the request is closed and the borrower is told, so they can ask again.
- **Money rules live in code, not in the prompt.** Contribution months, arrears, loan limits (3× savings, up to 6 months, 5% a month flat) and guarantor cover all live in `src/chama/ledger.ts`. The model only talks, and every amount it says comes from a tool, in words written for speech ("thirty thousand shillings" / "shilingi elfu thelathini").
- **Identity before anything.** Every account tool refuses to run until `identify_member` has matched the PIN (spoken or keypad). Three wrong PINs lock the call. Chama Line never moves money: the treasurer approves loans and pays out by M-Pesa.
- **Bilingual.** `switch_language` sends a ConversationRelay `language` message, which swaps both the TTS voice and the speech recognition language mid-call.

### Tools the agent can call

| Tool | Who | What it does |
|---|---|---|
| `identify_member` | all calls | PIN check (spoken digits in English or Swahili, or keypad); locks after 3 tries |
| `get_statement` | member, reminder | savings, arrears by month, what's due before the next meeting, active loan |
| `record_payment` | member, reminder | logs an M-Pesa contribution (code validated, duplicates refused) as *pending* for the treasurer |
| `check_loan_eligibility` | member | applies the chama's loan rules, returns repayment and cover |
| `request_loan` | member | creates the loan and **phones the guarantor now** |
| `get_loan_request` / `record_guarantor_decision` | guarantor | reads the request, records accept / decline / undecided, and tells the borrower's live call as soon as the guarantor's call ends (so two voices never overlap) |
| `record_promise` | reminder | "I'll pay on Friday" goes to the treasurer |
| `notify_treasurer`, `switch_language`, `end_call` | all | hand-off, language, a polite hang-up |

---

## Run it yourself

Requires Node 22.9 or later (the `engines` field in `package.json`).

```bash
npm install
npm run build
npm start            # http://localhost:8080
```

With no keys at all, the server runs in **simulator mode**. The page's phones use your browser's speech over the same protocol, and an offline rule-based brain stands in for Claude, so everything is testable without accounts. The terminal simulator works too:

```bash
npm run sim -- wanjiru      # type to talk; /dtmf 1234, /interrupt, /answer, /back, /hangup
```

Tests (ledger rules plus end-to-end calls over the simulator socket, including the guarantor call):

```bash
npm test
```

With an Anthropic key in `.env`, a smoke test plays two whole calls against the real model (a loan with its guarantor call in English, an M-Pesa payment in Kiswahili) and prints how long each reply takes to start. It costs a few US cents per run:

```bash
npm run smoke     # two whole calls: a loan with its guarantor call, and a payment in Kiswahili
npm run mixing    # code-mixed English, Kiswahili and Sheng ("Nataka loan ya elfu ishirini for three months"), a mid-call language switch and a barge-in
```

What is measured is the time to first spoken words **from our server, in local tests**: from the caller's words arriving to the first words of the reply leaving the server, before phone speech recognition and the voice are added. On Claude Opus 5.5 at low effort, the median was under a second (815 ms), p90 1.1 s and the slowest 1.6 s, over 33 turns in three runs of these two scripts on 22 Dec 2026. The time on a real phone line is longer and is still to be measured. Before any lookup, the PIN check included, the agent says a short filler such as "Asante, let me check that.", and before switching language it says a short line in the new language, so the caller never waits in silence.

If the Claude API fails mid-call (an outage, a rate limit, credit running out), the turn is re-run on the offline brain before the caller has heard a word. Later turns stay on it for a short cool-off, so the line keeps talking (`src/agent/fallback.ts`; `/healthz` shows when the backup is active).

### Going live with Twilio and Claude

Copy `.env.example` to `.env` and fill in:

| Variable | What |
|---|---|
| `ANTHROPIC_API_KEY` | turns on Claude (`LLM_MODEL`, default `claude-opus-5-5`; `LLM_EFFORT`, default `low` for snappy voice turns) |
| `PUBLIC_URL` | the public https URL of this server (Twilio must reach it) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | account credentials (ConversationRelay needs an upgraded account and the AI/ML features addendum accepted in the Console) |
| `TWILIO_PHONE_NUMBER` | a voice number. Set its **A call comes in** webhook to `POST {PUBLIC_URL}/twiml/inbound` |
| `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_TWIML_APP_SID` | browser calling: create an API key, and a TwiML App whose Voice URL is `POST {PUBLIC_URL}/twiml/inbound` |

Host it anywhere that runs a long-lived Node 22 process with WebSockets. Serverless functions won't hold the call socket. **[DEPLOY.md](DEPLOY.md)** has copy-paste commands for Azure App Service (the main host) and a Render fallback (`render.yaml`); **[GO-LIVE.md](GO-LIVE.md)** is the ordered checklist from a Twilio account to a submitted entry. `npm run check:live -- <url>` checks a deployed copy from outside. Twilio webhooks and the `/relay` socket are checked against `X-Twilio-Signature`. The tests check this with signatures made by Twilio's own algorithm (`test/relay.test.ts`); it gets confirmed with real Twilio traffic on the live line at go-live.

If a caller goes quiet, Chama Line asks "Are you still there?" (in the call's language) after 20 seconds of silence, and says goodbye and hangs up only after a second 20 seconds of silence (`IDLE_NUDGE_MS`, `IDLE_HANGUP_MS`). ConversationRelay doesn't report when its voice has finished speaking unless speaker events are on, so the timer starts from an estimate of when the last words finish playing. The timer pauses while a caller is waiting: during the guarantor's call, and while phone 1 is on hold because phone 2 is in a call. The page holds its own browser and simulated phones; a **Call me** call to a real mobile is held by the server instead, so anything the caller says meanwhile is answered once phone 2's call ends, not over it.

Demo safety limits (all configurable): outbound "call me" only to `+1`, `+44` and `+254` numbers, 20 an hour overall and 4 per visitor; each call is capped at 7 minutes; at most 12 simulator sessions at once. The seeded members' phone numbers are fictional and never dialled.

---

## Project layout

```
src/
  server.ts            entry point
  app.ts               HTTP API, Twilio webhooks, /relay (Twilio) and /sim (simulator) sockets
  relay/session.ts     one live call: streaming turns, barge-in, DTMF, tool rounds, event injection
  relay/protocol.ts    ConversationRelay message types
  agent/llm.ts         Claude streaming client
  agent/tools.ts       the tools above, with zod validation and the identity gate
  agent/prompts.ts     member, guarantor and reminder personas
  agent/scripted.ts    offline stand-in brain for tests and the no-key demo
  agent/fallback.ts    hands a failed Claude turn to the offline brain so a live call never goes silent
  chama/ledger.ts      chama rules: contributions, arrears, loans, guarantees
  chama/books.ts       one demo chama per visitor (browser page or caller number), so judges never collide
  chama/money.ts       amounts in spoken English and Swahili
  chama/seed.ts        the fictional demo chama
  telephony.ts         outbound calls (Twilio or simulated phones)
  twiml.ts             <Connect><ConversationRelay> TwiML with English and Swahili <Language>s
web/app.ts             the demo page (Twilio Voice SDK and the browser-speech simulator)
public/                page shell and styles
test/                  ledger, session (barge-in, silence, protocol edges, model failures), flow and end-to-end call tests;
                       claude-smoke.ts and claude-mixing.ts run against the real model
scripts/               package.mjs (zip for Azure), check-live.mjs (checks a deployed copy)
```

## Licence

MIT. Demo data is fictional.

Built by Ryan Nguitui ([@NguituiRyan](https://github.com/NguituiRyan)) in Nairobi, as an individual entry to the Twilio Voice AI Hackathon. Built by [Rytrix](https://rytrix.co.ke).
