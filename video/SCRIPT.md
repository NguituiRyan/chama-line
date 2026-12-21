# Chama Line: demo video script

**Planned length: 2:40.7** (narration 92.2 s + breaths 4.5 s + real call footage 61.0 s + end hold 3.0 s). The hard limit is 3:00 and the target is under 2:50, so there are 9.3 s of headroom. The measured durations are in `narration/timing.md`.

- **Narrator:** the local Kokoro TTS, voice `af_heart`, at speed 1.0. The `.wav` files in `narration/` are the final voice. The narrator speaks only *between* call audio, never over a caller or Chama Line.
- **Call audio:** only from real calls through Twilio ConversationRelay with Claude. Each slot is marked `[REAL CALL FOOTAGE: …]` and is recorded from `SHOTLIST.md`. Until then, the animatic shows a striped FOOTAGE SLOT card in its place.
- **Rules:** YouTube, under 3:00, a live call in the first 13 s, English subtitles for every Kiswahili word.

## Look and pace: "the ledger by daylight"

The two entries' films must not look alike. This one is the brisk, practical one.

| | Chama Line |
|---|---|
| Opens on | The guarantor's phone ringing in the middle of a live call. There's no title first. |
| Palette | Cream paper `#f5efe3`, forest green `#0f5c40`, gold `#e0a53a`. Rust `#b8502c` marks everything about the **guarantor's call**, matching the rust lane in `docs/architecture.png`. |
| Type | Playfair Display for headlines (standing in for the page's Fraunces); Inter for body text, lower-thirds and captions. |
| Motion | Hard cuts on speech. Lower-thirds slide in over 200 ms. A split screen when both phones matter. The diagram builds in the order of its numbered steps 1–5. |
| Pace | Brisk. Narration is about 57 % of the runtime, and lines follow each other closely. |
| Captions | Burned in for **all** call speech, in Inter 34 px, white on a 75 % green bar in the lower third. Kiswahili gets an English line underneath in italics. Transcribe every caption from the recording (the page's Live call feed has the exact words). |
| Sound | Calls and narration only. No music. The ringtone is the one "effect", and it's real. |
| Labels | Every call slot carries a lower-third saying what it is, e.g. **Live call · Chama Line demo page · Twilio Voice SDK**. Browser calls are never called "phone calls". |

## Scene table

N = Kokoro narration (file in `narration/`). F = real call footage slot.

| # | Time | On screen | Narration (Kokoro `af_heart`) | On-screen text | Subtitles / English for Kiswahili |
|---|---|---|---|---|---|
| **1 · Cold open** | 0:00.0–0:13.0 | **F1** `[REAL CALL FOOTAGE: cold open, the loan request and the guarantor's phone ringing mid-call, 13 s]`. The demo page: both phones and the Live call feed. The borrower asks for the loan and names Akinyi. Chama Line says it's calling her now. **Phone 2 rings** (two rings, with the real ringtone), and the guarantor answers. | *(none; call audio only)* | Lower-third (0:01): **Live call · Chama Line demo page · Twilio Voice SDK**. Tag over phone 2 when it rings: **The guarantor's phone**. | Captions of both speakers, transcribed. |
| **2 · The problem** | 0:13.0–0:31.8 | Title card "Chama Line" on cream (2 s), then the page's hero scrolling to **Pick who you are**, and the members table in the books (silent cutaways, SHOTLIST Take 5). The three questions pop on as they're spoken. | **N01** "This is Chama Line: a treasurer you can phone, for chamas, Kenya's savings groups. About one in three Kenyan adults is in one. The treasurer answers the same questions every week. Did my M-Pesa arrive? How much do I owe? Can I borrow? And every member, smartphone or not, can make a call." | **Chama Line**: *a treasurer you can phone*. Source line: *About 1 in 3 Kenyan adults are in an informal group (FinAccess 2024)*. Then: *Did my M-Pesa arrive?* · *How much do I owe?* · *Can I borrow?* | — |
| **3 · The two-call loan** | 0:31.8–0:39.0 | Silent Take 1 pre-roll: **Wanjiru Kamau** is picked and **Call Chama Line** is pressed. | **N02** "Here is that call from the start, on the demo page. Nothing about the account is said until the PIN matches." | Chip: **From the top** | — |
| | 0:39.0–0:48.0 | **F2** `[REAL CALL FOOTAGE: PIN typed on the keypad, then "What's my balance?", 9 s]`. Keypad tones are heard. | *(none)* | Lower-third: **Wanjiru Kamau · PIN on the keypad** | Captions. |
| | 0:48.0–0:56.0 | **Freeze frame** from Take 1 step 6: phone 1 waiting, phone 2 ringing. Both are outlined: green for the borrower, rust for the guarantor. | **N03** "The guarantor's own savings stand behind this loan. So Chama Line phones the guarantor now, while the borrower stays on the line." | Tag: **PAUSED**. Labels: **Phone 1: borrower, waiting** · **Phone 2: guarantor, ringing** | — |
| | 0:56.0–1:12.0 | **F4** `[REAL CALL FOOTAGE: the guarantor's call, from identity check to "Yes, I accept.", 16 s]`. Phone 2 is in focus; phone 1 shows *on hold*. | *(none)* | Lower-third (rust): **Second live call · placed by Chama Line through Twilio** | Captions; the PIN is said aloud as "two four six eight" (a demo PIN). |
| | 1:12.0–1:18.0 | **F5** `[REAL CALL FOOTAGE: back in the borrower's call; Chama Line tells the borrower the guarantor accepted, without being asked, 6 s]` | *(none)* | Lower-third: **Same live call, resumed** | Captions. |
| | 1:18.0–1:27.2 | **F6** (screen only, no call audio): **The chama's books, live**. The Loans card reads *awaiting treasurer*. **Approve as treasurer** is pressed and the status changes. | **N04** "The answer goes straight back into the borrower's call. The loan lands in the chama's books, and the treasurer approves it. Chama Line never moves money." | Highlight box on the Loans card. Small text from the page: *The treasurer approves and pays out.* | — |
| **4 · Kiswahili and barge-in** (supporting beats) | 1:27.2–1:34.6 | A silent frame from Take 2: the call connected, before the switch. | **N05** "Members can also use Kiswahili. Ask, and Chama Line switches language mid-call, for listening and for speaking." | Small chip: **English · Kiswahili** | — |
| | 1:34.6–1:46.6 | **F7** `[REAL CALL FOOTAGE: Kiswahili mid-call, "Tuongee Kiswahili" then "Nadaiwa kiasi gani?", 12 s]` | *(none)* | Lower-third: **Live call · demo page** | **"Tuongee Kiswahili."** → *Let's speak Kiswahili.* **"Nadaiwa kiasi gani?"** → *How much do I owe?* Chama Line's Kiswahili replies: transcribe from the Live call feed and translate. `⟨fill in after recording⟩` |
| | 1:46.6–1:49.6 | Card on cream: **Talk over it.** | **N06** "And if you talk over it, it stops and listens." | **Talk over it.** | — |
| | 1:49.6–1:54.6 | **F8** `[REAL CALL FOOTAGE: barge-in; half a second of the cut-off sentence, then the new question and its answer, 5 s]` | *(none)* | Lower-third: **Barge-in** | Captions. Show the cut-off words with a trailing "—". |
| **5 · How it's built** | 1:54.6–2:19.1 | `docs/architecture.png`, full frame, built up in step order: (1) borrower ⇄ ConversationRelay, (2) server ⇄ Claude, (3) the rust guarantor lane, (4) the guarantor, (5) the dashed arrow back into the borrower's call. Two 2-second cutaways: **F9** (the Live call feed with the `request_loan` and `record_guarantor_decision` rows, from Take 1 step 13) and a code card: `src/chama/ledger.ts`, the loan-limit check (`savings * maxLoanMultiple`). | **N07** "Twilio ConversationRelay handles the call: speech to text, text to speech, interruptions and the keypad. Each turn goes over a WebSocket to the server, where Claude streams its reply and calls tools on the chama's ledger. The money rules live in code, not in the prompt. For a loan, the server places a second call through Twilio, and the guarantor's answer goes straight into the borrower's live call." | Labels follow the diagram. On the code card: **src/chama/ledger.ts**. | — |
| **6 · Speed** | 2:19.1–2:29.3 | Stat card on cream. | **N08** "In our local tests, the server had its first spoken words ready in about seven to nine tenths of a second. Before any lookup, Chama Line says a few words first." | **≈ 0.7–0.9 s** · *In our local tests: from the server to the first spoken words* · small: *`npm run smoke`, Claude Opus 5.5, not a phone-call latency figure.* `⟨If SUBMISSION.md gains the builder's measured median, put that figure here and re-generate N08.⟩` | — |
| **7 · Close** | 2:29.3–2:37.7 | End card. Optionally, **F10** plays **muted** behind it: `[REAL CALL FOOTAGE (optional): a real mobile receiving Chama Line's call, filmed, 8 s]` (SHOTLIST Take 4). | **N09** "Chama Line. Any phone, and a guarantor who can say yes in the middle of your call. Try it on the demo page, or call the number." | **Chama Line** · *A treasurer you can phone. It rings your guarantor mid-call.* · Demo `⟨URL⟩` · Call `⟨number⟩` · Code `⟨repo URL⟩` · *Ryan Nguitui · Nairobi* · *Built by Rytrix · rytrix.co.ke*. If F10 is used: *A real phone: Chama Line calling a mobile (muted)*. | — |
| | 2:37.7–2:40.7 | The end card holds. | *(none)* | (same) | — |

## Footage slots: what each one must show

Every slot is cut from the takes in `SHOTLIST.md`. Trim dead air with clean cuts. **Never splice words from different replies, and never put audio from one call under the picture of another.**

| Slot | Length | From | Must contain | Reject the take if |
|---|---|---|---|---|
| **F1** | 13 s | Take 1, steps 4–7 | The loan question (trim it to its end if needed), "My guarantor is Akinyi", Chama Line saying it's calling her, **two audible rings on phone 2**, and the answer. The **Twilio live** and **Claude Opus 5.5** pills are visible in the first frame. | The header says *Simulator mode* or *Offline demo brain*; or the ring isn't on screen. |
| **F2** | 9 s | Take 1, steps 1–3 | Keypad presses with tones; "What's my balance?"; the start of the answer (cut after the first full sentence). | The PIN is spoken instead of typed (that's fine in Take 1 step 8, but not here). |
| **F4** | 16 s | Take 1, steps 6–9 | "Yes, it's me", the PIN, the request read out (amount and cover), "Yes, I accept." Trim inside the request read-out only at sentence ends. | The guarantor's call drops, or the decision is unclear. |
| **F5** | 6 s | Take 1, step 10 | Chama Line telling the borrower the outcome without being asked. | The borrower had to ask first. (Still honest, but it loses the point; retake.) |
| **F6** | under N04 | Take 1, step 12 | Silent screen: *awaiting treasurer* → Approve → the new status. | — |
| **F7** | 12 s | Take 2 | "Tuongee Kiswahili", a reply in Kiswahili, "Nadaiwa kiasi gani?", and the start of the answer. | Replies stay in English after the switch. That's a bug: report it, don't fake it. |
| **F8** | 5 s | Take 3 | The cut-off sentence, the interruption, and the new answer starting within about 1 s. | It talks over the caller for more than about 1.5 s. |
| **F9** | 2 s cutaway | Take 1, step 13 | The feed rows for `request_loan` and `record_guarantor_decision`. | — |
| **F10** | optional, muted | Take 4 | A real mobile ringing and being answered. | Its own audio can't be used and you're tempted to lay other audio under it: don't. |

## Honesty checklist (before export)

- [ ] Every call frame comes from a Twilio + Claude take: the pills say **Twilio live** and **Claude Opus 5.5**, and `/healthz` shows no backup turns.
- [ ] Every browser call is labelled as the demo page and the Twilio Voice SDK, not as "a phone call". Only F10, if used, is called a real phone.
- [ ] The freeze frame at 0:48 says **PAUSED**.
- [ ] The only speed figure is the local test card. No per-call "first word" chips are presented as call latency.
- [x] `docs/architecture.png` now reads "first word ≈ 0.8 s / median in local tests" (re-exported 22 Dec).
- [ ] No claim about SMS or anything the build doesn't do.
- [ ] All Kiswahili has English subtitles, translated from the feed's exact words.
- [ ] The end card has **Built by Rytrix**.

## Animatic

`animatic/` is a HyperFrames skeleton: title cards, the narration at its planned times, the architecture scene, and a striped card for every footage slot. Preview it with:

```bash
cd video/animatic
npx hyperframes preview        # or: npm run dev
```

It was generated from the measured WAV lengths, so it shows the real pacing. When the footage exists, replace each striped card with its clip (same `data-start`, same length), or simply cut the film in any editor, using the timeline in `narration/timing.md`.

## Edit log (fill in after recording)

| Slot | File | In | Out | Notes |
|---|---|---|---|---|
| F1 | | | | |
| F2 | | | | |
| F4 | | | | |
| F5 | | | | |
| F6 | | | | |
| F7 | | | | Kiswahili lines + translations: |
| F8 | | | | |
| F9 | | | | |
| F10 | | | | optional |

## YouTube upload

- Title: **Chama Line: a phone treasurer that calls your guarantor mid-call (Twilio Voice AI Hackathon)**
- Visibility: **Public** (the rules require a public YouTube video). Duration must read under 3:00.
- Description: one line on what it is, the demo URL, the number, the repo, and "Narration: Kokoro TTS (af_heart). Call audio: real calls through Twilio ConversationRelay and Claude."
- Upload an `.srt` too (the same captions as the burned-in ones), so YouTube's own captions are in English.
