# Chama Line: shot list for the real call footage

Capture this once the Twilio line is live. It feeds the footage slots in `SCRIPT.md` (slots F1 to F10); `STORYBOARD.md` §5 says how each slot is cut and staged. Everything here is a **real call through Twilio ConversationRelay with Claude**. If any precondition below fails, stop: footage from the simulator or the typed text box can't fill a "live call" slot.

Total time: about **1 hour 15 minutes** (30 min setup, 30 min of takes, 15 min checking).

---

## 0. Preconditions (5 min). Check all of them before you press record

- [ ] The page header shows two pills: **Claude Opus 5.5** and **Twilio live**.
  If it says **Simulator mode** or **Offline demo brain**, don't record. That's the browser-speech simulator, not a phone line.
- [ ] `GET {PUBLIC_URL}/healthz` reports that the offline backup is **not** active. Check again after each take. If the backup took a turn mid-call, that turn wasn't Claude, so retake.
- [ ] Press **Reset my demo chama**, so the books start clean.
- [ ] Do a 30-second test call and listen back to the recording. Both voices should be clear and in sync.

## 1. Cast

- **Borrower:** Wanjiru Kamau, PIN **1234**.
- **Guarantor:** Akinyi Otieno, PIN **2468**.
- Two different people make the two calls easy to tell apart. When phone 2 is answered, the page puts phone 1 on hold, so one microphone works for both people. If Ryan records alone, he plays both parts.
- The narration never says a member's name, so you can recast. For example, Ryan could be **Peter Njoroge, PIN 2020**. Do a dry run first to check that 30,000 is within that member's limit. Then change the lower-third names in the edit; you don't need to re-record any narration.

## 2. Screen and recording settings

**Screen layout (one frame, no scrolling during the calls):**
```
┌──────────────────────── Chrome, 1920×1080, no bookmarks bar ───────────────────────┐
│ header pills: [Claude Opus 5.5] [Twilio live]                                     │
│ ┌─ phone 1 (borrower) ─┐ ┌─ phone 2 (guarantor) ─┐ ┌─ Live call feed ──────────┐ │
│ │  keypad · transcript │ │  rings mid-call       │ │ transcript + tool chips   │ │
│ │                      │ │                       │ │ "first word ### ms"       │ │
│ └──────────────────────┘ └───────────────────────┘ └───────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────────────┘
```
- Scroll the page to the **Call Chama Line** section, with the header pills visible. Set the browser zoom (usually 80–90 %) so that **both phones and the Live call feed fit in one frame**. Before the takes, scroll once to **The chama's books, live** and note where it is.
- Use a clean Chrome profile: no extensions, no bookmarks bar, no autofill pop-ups, one tab. Turn on Windows Focus Assist (no notifications) and hide the taskbar.
- **OBS Studio** (free):
  - Canvas and output: 1920×1080 at 30 fps. Source: Window Capture of Chrome, or Display Capture.
  - Recording: MKV, then *File → Remux* to MP4 afterwards. Encoder: NVENC (CQ 18) or x264 (CRF 18).
  - Audio: 48 kHz. Track 1 is the mix. Track 2 is Desktop Audio only (Chama Line's voice and the ringtone). Track 3 is the mic only (the caller). Set this in *Edit → Advanced Audio Properties*.
  - Mic filters: Noise Suppression (RNNoise), then a Limiter at −1 dB.
- **Wear headphones.** Speakers leak the agent's voice back into the mic, which spoils barge-in and the audio.
- Keep the cursor still while people talk. Move it slowly and on purpose when you click.
- **For the film edit** (`STORYBOARD.md` §5.2):
  - If a 1440p (or larger) monitor is available, record the browser at 2560×1440 so the edit can push in further. On a 1080p screen, punch-ins stay at 1.5× or less.
  - Keep the scroll position the same through Takes 1–3 and note it, so callouts measured once stay in place.
  - Hold 2 s of stillness before and after each spoken line (handles for clean cuts).
  - At the start of the session, record 10 s of room tone and a 5 s **clean plate**: the stage idle, both phones, the feed and the header pills, with no pointer.
  - Keep OBS tracks 2 (desktop) and 3 (mic) separate in every take: the mix and the live-line timing measurement both need them.

## 3. Takes

Say the lines plainly and wait for each reply to finish, except in Take 3. Dead air is cut in the edit. **Never cut words out of a reply to change what it said.**

### Take 1: the loan and the guarantor call (fills F1, F2, F4, F5, F6, F9). About 4 min per take; do 2–3 takes.

| # | Do or say exactly | What should happen | Used in |
|---|---|---|---|
| 1 | Pick **Wanjiru Kamau**. Press **Call Chama Line** on phone 1. | Greeting; it asks for her PIN. | Pre-roll (silent, under N02) |
| 2 | Tap **1 2 3 4** on phone 1's keypad. Don't say the PIN. | It confirms who she is. Keypad tones are heard. | F2 |
| 3 | "**What's my balance?**" | Savings, and what's due before the next meeting. | — (not in the film; keeps the call natural) |
| 4 | "**Can I borrow thirty thousand shillings over three months?**" | It checks the rules and reads the monthly repayment. | F2 |
| 5 | "**My guarantor is Akinyi.**" If it asks you to confirm: "**Yes, please call her.**" | "I'm calling Akinyi now…" and **phone 2 starts ringing**. | **F1 (cold open)** |
| 6 | Let phone 2 ring for **two full rings (about 4 s)**, then press **Answer** on phone 2. | Phone 1 goes on hold. Chama Line greets the guarantor. | F1, F4 |
| 7 | As Akinyi: "**Hello?**", then when asked: "**Yes, it's me.**" | It asks for her PIN. | F4 |
| 8 | Say "**two four six eight**". | It reads the request: the amount, and how much of her savings stands behind it. | F4 |
| 9 | "**Yes, I accept.**" | It thanks her; phone 2's call ends. | F4 |
| 10 | Stay silent on phone 1. | **Phone 1 hears straight away that Akinyi accepted.** | F5 |
| 11 | "**Thank you. Goodbye.**" | It says goodbye and hangs up. | — |
| 12 | Scroll to **The chama's books, live**. Hold 3 s on the **Loans** card ("awaiting treasurer"). Press **Approve as treasurer**. Hold 3 s on the new status. | The loan status changes. | F6 (shown silent) |
| 13 | Scroll back to the **Live call feed**. Hold 5 s on the transcript and the tool rows (`identify_member` … `request_loan`, `record_guarantor_decision`). | The tool calls behind the two calls, as text. | F9 (shown silent, as an inset in the data-path scene) |

Pick the take where the ring, the answer and the hand-back are clean.
**Don't use the feed's per-reply "first word" chips as a speed claim** in the film. The speed card shows the README's local test numbers; a live-line row is added only if it is measured from these recordings' separate audio tracks (`STORYBOARD.md` §5.4).

### Take 2: Kiswahili, switching mid-call (fills F7). About 2 min; do 2 takes.

| # | Say exactly | English (for the subtitles) |
|---|---|---|
| 1 | Pick **Wanjiru Kamau**, call, tap **1 2 3 4**. Then: "**What's my balance?**" | — (it answers in English) |
| 2 | "**Tuongee Kiswahili.**" | "Let's speak Kiswahili." |
| 3 | "**Nadaiwa kiasi gani?**" | "How much do I owe?" |
| 4 | "**Mkutano ujao ni lini?**" | "When is the next meeting?" |
| 5 | "**Asante. Kwaheri.**" | "Thank you. Goodbye." |

- Its replies must be in Kiswahili after step 2. If it keeps answering in English, that's a bug: stop and report it, and don't fake the switch.
- After the take, **copy Chama Line's Kiswahili replies word for word from the Live call feed**. The subtitles are translated from that text, not from memory.
- Backup: **Mutua Kilonzo, PIN 1357** starts in Kiswahili. Narration line 05 ("Ask, and Chama Line switches language mid-call") then no longer matches the picture, so re-generate it as "Members can also use Kiswahili, for listening and for speaking." with the same Kokoro command.
- Kiswahili is a supporting beat in this film, not the headline. Keep F7 to about 12 s.

### Take 3: barge-in (fills F8). About 1 min; do 3 takes.

| # | Do or say exactly |
|---|---|
| 1 | Any member. Call, tap the PIN, then: "**What's my balance?**" |
| 2 | While it is **in the middle of its second sentence**, say clearly: "**Sorry, just tell me what's due before the next meeting.**" |
| 3 | It should stop within about a second and answer the new question. |

Keep the take where the stop is obvious, and include half a second of the cut-off sentence before it.

### Take 4 (optional): a real handset (B-roll for the close, F10). About 10 min including setup.

Do this only if the budget allows. An outbound call to a +254 mobile costs about USD 0.46 a minute.
- Use **Or let Chama Line call your mobile** with Ryan's number. Film the mobile with a second phone: it rings, Ryan answers on speaker, and you hear the greeting and the PIN prompt. That's about 8 s.
- In the edit this plays **muted** under the closing narration, with the lower-third "A real phone: Chama Line calling a mobile". Never put audio from another call under it.

### Take 5: screen-only cutaways, no call audio needed (5 min)
- 6 s, slow scroll from the hero ("Call your chama. Kwa Kiingereza au Kiswahili.") down to the facts row (**Any phone**). Used under narration 01.
- 8 s, a still hold on the hero headline with no pointer. Used at the close, and as the screen texture of the 3D desk shot.

## 4. After recording (15 min)

1. Remux each MKV to MP4. Name them `T1-loan-take2.mp4` and so on, and keep all the takes.
2. Note the in and out timecodes for each slot (F1–F10) in a small table in `SCRIPT.md` → *Edit log*.
3. Measure the live-line timing from the separate OBS tracks (`STORYBOARD.md` §5.4) and log it in `video/film/LIVE-TIMING.md`. The feed's "first word" chips are not used.
4. Copy the Kiswahili lines from the Live call feed for the subtitles.
5. Check `/healthz`: no backup turns in the takes you're using.
6. Press **Reset my demo chama**, so judges don't see your test loan. (Each visitor gets their own copy anyway.)
7. **Privacy check** before any clip goes into the public repo or a public release for cloud rendering: no personal phone number or real name visible or audible (Take 4 especially). Mask it, or keep that clip local and render its scene on this machine.
