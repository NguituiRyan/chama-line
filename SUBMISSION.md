# Devpost submission draft: Chama Line

Status: **draft, not submitted.** Ryan submits by **Sat 23 Jan 2027, 20:00 EAT** (hard deadline Tue 26 Jan, 04:00 EAT).

The four ⟨placeholders⟩ (live URL, phone number, repo URL, video) can only exist after deployment and recording; GO-LIVE.md steps 5–8 produce them. Everything else is ready to paste. The text is in the first person singular, because this is an individual entry. Every claim below can be checked in the demo or the repo, and every number in it was measured.

**Before pasting** (GO-LIVE step 6), check two things on the live line:
1. **Kiswahili.** Check that speech recognition and the voice work. If recognition had to move from Deepgram to Google, change "Deepgram" in *How I built it*.
2. **Timing.** Add the measured live-line timing to *Challenges* and *What I learned*: one sentence each, using only the measured numbers.

Optional, Ryan's call: if it's true, add one line to *Inspiration* about a chama Ryan knows personally.

---

**Project name:** Chama Line

**Track:** Track 1, Voice AI Agent

**Elevator pitch (≤200 chars):**
A bilingual voice treasurer for Kenyan savings groups: check balances, log M-Pesa contributions and request loans by phone, while it calls your guarantor mid-call for a yes.

**Entrant:** Ryan Nguitui, entering **as an individual** (decided Mon 21 Dec 2026), not as Rytrix Technologies Ltd and not as a team. Ryan registers and submits from his own Devpost account, with no teammates added. "Built by Rytrix" stays as a footer credit only; the rules allow it.

**Try it out (links):**
- Live demo: ⟨live URL, e.g. https://chamaline-xxxx.azurewebsites.net⟩
- Phone number: ⟨+1 number⟩
- Repo: ⟨https://github.com/NguituiRyan/chama-line⟩ (MIT, licence visible in About)

**Video demo link:** ⟨YouTube link, under 3:00⟩

**Image gallery:** `docs/architecture.png` (1600×900), plus 2–3 stills from the recorded takes: both phones mid-call, and the books with the loan *awaiting treasurer*.

**Built with:** twilio, twilio-conversationrelay, twilio-voice-sdk, twilio-programmable-voice, claude, anthropic, node.js, typescript, express, websockets, elevenlabs, deepgram, azure

---

## About the project

### Inspiration
Around a third of Kenyan adults take part in informal groups (FinAccess 2024). The chama is the best known: a group that pools a fixed amount every month and lends to its own members. The books are usually an exercise book and a WhatsApp group. The treasurer spends evenings answering the same calls: *how much do I owe? did my M-Pesa reach you? can I borrow?* Many members don't have smartphones or data, but everyone can make a phone call. And a chama loan needs a guarantor, which usually means a second round of phone calls.

### What it does
Members call Chama Line in English or Kiswahili, and can switch at any time, even mid-sentence. After a PIN check (spoken or on the keypad), it can:
- read out their savings, any arrears by month, and what is due before the next meeting;
- record an M-Pesa contribution: it checks the transaction code, spells it back, and applies it to the oldest unpaid month, pending the treasurer's confirmation;
- check the chama's loan rules (up to 3× savings, 1–6 months, 5% a month) and read out the repayment;
- **request the loan and phone the guarantor while the member waits.** The guarantor hears the amount and how much of their own savings stands behind it, then accepts or declines. Their answer comes back into the borrower's call as soon as the guarantor's call ends.

The treasurer sees everything land in a live ledger and approves loans there; Chama Line never moves money. The treasurer can also send a reminder call to a member in arrears, which ends with a recorded promise to pay. A member can only hear about their own account, and three wrong PINs lock the call and alert the treasurer.

### How I built it
- **Twilio ConversationRelay** handles the phone side: speech-to-text (Deepgram), text-to-speech (ElevenLabs), barge-in and keypad (DTMF). The TwiML carries an English and a Kiswahili `<Language>` block, so a mid-call switch changes both what it listens for and how it speaks.
- **A Node/TypeScript server** holds one WebSocket session per call. It streams **Claude**'s reply token by token, so speech starts on the first sentence. On an `interrupt` it aborts the model stream at once and tells the model exactly which words the caller heard.
- **Claude** (Opus 5.5 at low effort) calls typed tools over the chama ledger. All the money rules live in code, and every amount it speaks comes from a tool, already written out in English and Kiswahili words.
- **The guarantor call** is a second, outbound ConversationRelay call, placed through the Twilio REST API, with its own guarantor persona. A call registry lets one call pass an event into another. That is how the guarantor's answer reaches the borrower, and it is held until the guarantor's call has ended, so two voices never overlap.
- **The demo page** uses the **Twilio Voice JS SDK**, so judges can call from a browser, and the guarantor's phone rings on the same page.
- **A simulator** speaks the same ConversationRelay protocol. On top of it sit **56 offline tests**, which play whole calls with a scripted or fault-injecting model: barge-in in four places, silent callers, malformed and duplicate protocol messages, wrong PINs and wrong callers, and model stalls, failures, refusals and cut-offs. Two live scripts play whole calls against the real model and time every reply. One is in code-mixed English, Kiswahili and Sheng.
- **Built for judging:**
  - Every visitor gets their own copy of the demo chama, so testers never trip over each other's loans.
  - Phone numbers are masked everywhere on the page.
  - If the model API fails mid-call, an offline brain takes the turn, so the line never goes silent.

### Challenges I ran into
- **Silence on a phone feels broken, and the server can't hear the voice.** ConversationRelay doesn't report when its voice has finished playing unless speaker events are on. So a silent caller is detected with a timer that starts from an estimate of when the last words finish: "Are you still there?", then a polite goodbye. Measured on the real model:
  - the slowest turns were the ones where the model worked before saying anything (the PIN turn's first word came after 3.7 s). Now a short spoken filler starts the PIN turn while the check runs;
  - a short line in the new language before a language switch took that turn from 3.1 s of silence to 0.7 s.
- **History that can't be edited.** With Claude's preserved thinking, the conversation must be append-only. So an interrupted reply is never trimmed: the next caller turn carries a note of what the caller actually heard. A reply that was refused or cut off is never stored; the caller hears an apology instead.
- **Interruptions in awkward places.** The tests found a real one: if the caller spoke while a goodbye's tools were still running, the call never hung up. Barge-in mid-sentence, during a tool call, twice in a row and right at the end of a turn are now all covered by tests.
- **A public socket must never take the line down.** One malformed message on the demo's simulator socket could crash the whole server. I reproduced it, then fixed it with a validating parser and per-message error handling.
- **Not every speed-up is one.** Caching the whole conversation sounded faster. Back to back on the same 12-turn test, it was slower (median 903 ms against 817 ms), though about 40% cheaper in tokens. On a voice line speed wins, so I left it off and kept caching only the system prompt and tools.

### Accomplishments that I'm proud of
- A loan request that goes out to a guarantor and comes back, across two calls, while the borrower stays on the line.
- Code-mixed Kenyan speech handled the way people actually talk. In a live-model test of 10 turns, every reply had the right numbers and a sensible language. Examples:
  - "Niko na arrears ngapi?" got back *shilingi elfu kumi*, in Kiswahili;
  - "Nataka loan ya elfu ishirini for three months" got back a correct eligibility check for 20,000 over 3 months;
  - "Sawa, niko sure" didn't trigger the loan before a guarantor was named.
- Replies start fast. In local tests, the time from the caller's words reaching my server to the first words of the reply leaving it had a median under a second (0.8 s over 33 turns in my runs, p90 1.1 s). That is before phone speech recognition and the voice are added.
- Security that fits a phone:
  - nothing about an account is said before the PIN matches;
  - a member can only hear their own account;
  - a caller ID is a hint, not an identity;
  - three wrong PINs lock the call and alert the treasurer.

### What I learned
- On a voice line, the gaps matter more than the averages. The fixes that helped most were small words said early ("Asante, let me check that."), not a faster model.
- Keep the money out of the model. With every amount computed and spelled out by a tool in both languages, the model never does arithmetic. It also never says "KSh 30,000" in a way a voice can't read.
- Opus 5.5 at low effort follows code-mixed Kiswahili and Sheng well. The hard parts were the protocol's edge cases, not the language.
- Test the plumbing without the phone. A simulator that speaks the real protocol, plus a fake model that can stall, fail or be interrupted on cue, found bugs that a few manual calls would never have hit.

### What's next
- SMS receipts for confirmed payments and loan decisions. In the demo these appear as notices in the treasurer's inbox; nothing is sent.
- Pulling contributions straight from the M-Pesa statement, so the treasurer doesn't confirm codes by hand.
- A pilot with a real chama, a Kenyan +254 number, and more Kenyan languages.

---

## Testing instructions for judges

No account is needed. The demo chama is fictional, and every member's PIN is shown on the page. Each visitor gets their own fresh copy of the chama; **Reset my demo chama** starts it again.

1. **Browser call (recommended, 2 min).** Open ⟨live URL⟩ and allow the microphone.
   1. Pick **Wanjiru Kamau** (PIN 1234) and press **Call Chama Line**.
   2. Say the PIN, or type it on the keypad, then ask: "What's my balance?"
   3. Then: "Can I borrow 30,000 over 3 months?", and next: "My guarantor is Akinyi."
   4. **The second phone on the page rings.** Answer it as Akinyi: "Yes, it's me", then PIN "two four six eight", then "Yes, I accept."
   5. When Akinyi's call ends, Wanjiru hears the answer. The loan shows in the books as *awaiting treasurer*. Press **Approve as treasurer**.
2. **Kiswahili.** Pick **Mutua Kilonzo** (PIN 1357) and ask "Niko na arrears ngapi?". Or say "Tuongee Kiswahili" in any call.
3. **Call the number** ⟨+1 number⟩ from any phone. Give a member's name and PIN from the page. Dialling in uses a separate demo chama that isn't shown on the page, and it can't ring the page's second phone. To watch a phone call live, use **Call me**.
4. **Call me:** enter your mobile number on the page. Chama Line rings you as the member you picked. The call shows live on the page, and a guarantor call rings the page's second phone.
5. **Also try:** interrupting it mid-sentence; three wrong PINs; staying silent after a reply; **Remind** next to a member in arrears.

No microphone? **No microphone? Type instead** gives the same agent over the same protocol.

---

## Video plan

The script, timings and narration are in **`video/SCRIPT.md`**, written by the video workstream. The real-call takes it needs are in **`video/SHOTLIST.md`**, and GO-LIVE step 8 covers recording them.
- Under 3:00.
- Narrated with the local Kokoro voice `af_heart`.
- A live call in the first 13 s: the guarantor's phone rings mid-call.
- English subtitles for every Kiswahili word.
- Only real Twilio call audio in the call slots, with browser calls labelled as browser calls.
- `docs/architecture.png` for the how-it-works beat.
