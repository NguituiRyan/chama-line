# Devpost submission draft: Chama Line

Status: **draft, not submitted.** Ryan submits by **Sat 23 Jan 2027, 20:00 EAT** (hard deadline Tue 26 Jan, 04:00 EAT).
Items marked ⟨…⟩ are filled in at deployment or after Ryan decides. The text is written in the first person singular, because this is an individual entry. Every claim below must be visible in the demo or the repo. Don't add anything a judge can't check.

---

**Project name:** Chama Line

**Track:** Track 1, Voice AI Agent

**Elevator pitch (≤200 chars):**
A bilingual voice treasurer for Kenyan savings groups: check balances, log M-Pesa contributions and request loans by phone, while it calls your guarantor mid-call for a yes.

**Entrant:** Ryan Nguitui, entering **as an individual** (decided Mon 21 Dec 2026). Not as Rytrix Technologies Ltd, and not as a team. Ryan registers and submits from his own Devpost account, with no teammates added. "Built by Rytrix" stays as a footer credit only; the rules allow it.

**Try it out:**
- Live demo: ⟨https://chamaline.rytrix.co.ke or the host URL⟩
- Phone number: ⟨+1 …⟩
- Repo: ⟨https://github.com/NguituiRyan/chama-line⟩ (MIT, licence visible in About)
- Video: ⟨YouTube link, under 3:00⟩

**Built with:** twilio, conversationrelay, twilio-voice-sdk, claude, anthropic, node.js, typescript, express, websockets, elevenlabs, deepgram

---

## About the project

### Inspiration
Around a third of Kenyan adults take part in informal groups (FinAccess 2024), and the chama is the best known: a group that pools a fixed amount every month and lends to its own members. The books are usually an exercise book and a WhatsApp group, and the treasurer spends evenings answering the same calls: *how much do I owe? did my M-Pesa reach you? can I borrow?* Many members don't have smartphones or data, but everyone can make a phone call. ⟨Optional, Ryan to confirm: "I built it with a real chama in my own family in mind."⟩

### What it does
Members call Chama Line in English or Kiswahili and can switch at any time. After a PIN check (spoken or on the keypad), it can:
- read out their savings, any arrears by month, and what is due before the next meeting;
- record an M-Pesa contribution: it checks the transaction code, spells it back, and applies it to the oldest unpaid month, pending the treasurer's confirmation;
- check the chama's loan rules (up to 3× savings, 1–6 months, 5% a month) and read out the repayment;
- **request the loan and phone the guarantor while the member waits.** The guarantor hears the amount and how much of their own savings stands behind it, and accepts or declines. Their answer comes straight back into the borrower's call.

The treasurer sees everything land in a live ledger and approves loans there; Chama Line never moves money. The treasurer can also send a reminder call to a member in arrears, which ends with a recorded promise to pay.

### How I built it
- **Twilio ConversationRelay** handles the phone side: Deepgram speech-to-text, ElevenLabs text-to-speech, barge-in, DTMF, and mid-call language switching with an English and a Swahili `<Language>` block.
- A **Node/TypeScript server** holds one WebSocket session per call. It streams **Claude**'s reply token by token, so speech starts on the first sentence. On an `interrupt` it aborts the model stream at once and tells the model exactly which words the caller heard.
- **Claude** calls typed tools over the chama ledger. All the money rules live in code, and every amount it speaks comes from a tool, already written out in English and Swahili words.
- The guarantor call is a **second, outbound ConversationRelay call** placed through the Twilio REST API, with its own guarantor persona. A call registry lets one call inject an event into another, which is how the guarantor's answer reaches the borrower mid-conversation.
- The demo page uses the **Twilio Voice JS SDK**, so judges can call from a browser and the guarantor's phone rings on the same page.
- There's also a simulator that speaks the same ConversationRelay protocol, plus an end-to-end test suite that runs whole calls, guarantor included, without a phone line, and a smoke test that plays two whole calls against the real model and times every reply.
- **Built for judging.** Every visitor gets their own copy of the demo chama, so testers never trip over each other's loans. If the model API fails mid-call, an offline brain takes the turn, so the line never goes silent.

### Challenges I ran into
- **Two live calls that need to talk to each other.** The borrower waits on the line while a second call happens, and that call's outcome (accept, decline, no answer, hung up) has to reach the first call as a natural spoken update.
- **Interruptions.** I had to stop speech and the model at the same moment and keep the conversation history consistent, so the next reply doesn't repeat what the caller already heard.
- **Speaking numbers.** "KSh 30,000" has to be said as "thirty thousand shillings" or "shilingi elfu thelathini", consistently, in both languages.
- **Silence on a phone feels broken.** Measured on the real model, the slowest turns were the PIN checks, where the model thought before calling its tool. A spoken filler ("Asante, let me check that.") brought the slowest first word in a 12-turn test from 3.7 s to under 1 s.
- ⟨Add real challenges from live Twilio testing, e.g. Swahili recognition quality, latency.⟩

### Accomplishments that I'm proud of
- A loan request that goes out to a guarantor and back, across two live phone calls, in under a minute.
- Switching between English and Kiswahili mid-call, voice and recognition both.
- Security that fits a phone: nothing about an account is said before the PIN matches, and three wrong PINs lock the call and alert the treasurer.

### What I learned
⟨Fill in after live testing.⟩

### What's next
- SMS receipts for confirmed payments and loan decisions.
- Pulling contributions straight from the M-Pesa statement, so the treasurer doesn't confirm codes by hand.
- A pilot with a real chama, and more Kenyan languages.

---

## Video plan (under 3:00, Kokoro `af_heart` narration, English subtitles for any Kiswahili)

| Time | Shot |
|---|---|
| 0:00–0:12 | Cold open on a **live call**: "Can I borrow thirty thousand?" … "I'm calling Akinyi now." The second phone rings. |
| 0:12–0:30 | The problem: chamas, the treasurer's evenings, no smartphone needed. |
| 0:30–1:40 | Full demo: PIN on the keypad, balance, loan, the guarantor answers on the second phone, the answer reaches the borrower, the treasurer approves in the live books. |
| 1:40–2:10 | Kiswahili: a member switches mid-call. A barge-in moment. |
| 2:10–2:40 | Architecture diagram (`docs/architecture.png`, also the Devpost image): ConversationRelay ⇄ WebSocket ⇄ Claude tools; the outbound guarantor call. |
| 2:40–2:55 | How to try it (link, number); "Ryan Nguitui, Nairobi", with the Built by Rytrix credit. |
