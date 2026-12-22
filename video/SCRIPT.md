# Chama Line: demo video script

**Planned length: 2:40.8** (narration 91.3 s + breaths 4.5 s + real call footage 62.0 s + end hold 3.0 s). The hard limit is 3:00 and the target is under 2:50, so there are 9.2 s of headroom. The measured durations are in `narration/timing.md`.

**`STORYBOARD.md` is the production plan:** the look, every shot timed to 0.1 s, the 3D scenes, how each footage slot is staged, type, sound, subtitles, the thumbnail and the render plan. This file keeps the words: the narration, what each footage slot must contain, and the upload text.

- **Narrator:** the local Kokoro TTS, voice `af_heart`, at speed 1.0. The `.wav` files in `narration/` are the final voice. The narrator speaks only *between* call audio, never over a caller or Chama Line.
- **Call audio:** only from real calls through Twilio ConversationRelay with Claude. Each slot is marked `[REAL CALL FOOTAGE: …]` and is recorded from `SHOTLIST.md`. Until then, the animatic shows a striped FOOTAGE SLOT card in its place.
- **Rules:** YouTube, under 3:00, a live call on screen from the first frame, English subtitles for every Kiswahili word.

## Look and pace: "the ledger by daylight"

The two entries' films must not look alike. This one is the brisk, practical one. The full look bible is `STORYBOARD.md` §1; in short:

| | Chama Line |
|---|---|
| Opens on | The guarantor's phone ringing in the middle of a live call. There's no title first. |
| Palette | Cream paper `#f5efe3`, forest green `#0f5c40`, gold `#e0a53a`. Rust `#b8502c` marks everything about the **guarantor's call**, matching the rust lane in `docs/architecture.png`. |
| Type | Playfair Display for headlines (standing in for the page's Fraunces); Inter for body text, lower-thirds and captions; JetBrains Mono for code and tool names only. |
| World | A desk in morning window light. 3D scenes (Blender, three.js) share that light and the same ledger paper as the 2D cards. Real screens are never graded. |
| Motion | Ledger-line covers between beats, match cuts between the 3D illustrations and the real screen, hard cuts on speech, and a rust line whenever the second call branches off. No dissolves. |
| Pace | Brisk. Narration is about 57 % of the runtime, and lines follow each other closely. |
| Captions | Burned in for **all** call speech: Inter 34 px on a scrim sized to the text, green for the borrower's call, rust for the guarantor's. Kiswahili gets its English translation on a lighter line underneath. Transcribe every caption from the recording (the page's Live call feed has the exact words). |
| Sound | A light music bed (generated locally) under the narration only. It drops out completely under every real call, so the call is all you hear. The ringtone is real. A few quiet sound effects on visible actions, never under speech. |
| Labels | Every call slot carries a lower-third saying what it is, e.g. **Live call · Chama Line demo page · Twilio Voice SDK**. Browser calls are never called "phone calls". 3D scenes carry an *Illustration* tag. |

## Scene table

N = Kokoro narration (file in `narration/`). F = real call footage slot. Shot numbers (S01…S12) refer to `STORYBOARD.md` §3, which has the picture, type, callouts and sound for each.

| # | Time | Picture (short) | Narration (Kokoro `af_heart`) |
|---|---|---|---|
| **1 · Cold open** (S01) | 0:00.0–0:13.0 | **F1** `[REAL CALL FOOTAGE: the borrower names the guarantor, Chama Line says it's calling her, phone 2 rings twice and is answered, 13 s]`, opening on the real recording staged on a 3D desk. | *(none; call audio only)* |
| **2 · The problem** (S02) | 0:13.0–0:33.3 | Title card on ledger paper; an illustration of the old exercise-book ledger with *About 1 in 3*; the three questions; the real page hero (Take 5). | **N01** "This is Chama Line: a treasurer you can phone, for chamas, Kenya's savings groups. About a third of Kenyan adults are in an informal group, such as a chama. The treasurer answers the same questions every week. Did my M-Pesa arrive? How much do I owe? Can I borrow? And every member, smartphone or not, can make a call." |
| **3 · The two-call loan** (S03) | 0:33.3–0:40.5 | Silent Take 1 pre-roll: **Wanjiru Kamau** is picked and **Call Chama Line** is pressed. | **N02** "Here is that call from the start, on the demo page. Nothing about the account is said until the PIN matches." |
| (S04) | 0:40.5–0:50.5 | **F2** `[REAL CALL FOOTAGE: PIN typed on the keypad, identity confirmed, then "Can I borrow thirty thousand shillings over three months?", 10 s]` | *(none)* |
| (S05) | 0:50.5–0:58.5 | 3D illustration: one live call; a rust line branches off it to the guarantor's phone, which rings, while the borrower stays on the line. | **N03** "The guarantor's own savings stand behind this loan. So Chama Line phones the guarantor now, while the borrower stays on the line." |
| (S06) | 0:58.5–1:14.5 | **F4** `[REAL CALL FOOTAGE: the guarantor's call, from identity check to "Yes, I accept.", 16 s]` | *(none)* |
| (S06) | 1:14.5–1:20.5 | **F5** `[REAL CALL FOOTAGE: back in the borrower's call; Chama Line tells the borrower the guarantor accepted, without being asked, 6 s]` | *(none)* |
| (S07) | 1:20.5–1:29.7 | **F6** (screen only): the books; *awaiting treasurer* → **Approve as treasurer** → the new status. | **N04** "The answer goes straight back into the borrower's call. The loan lands in the chama's books, and the treasurer approves it. Chama Line never moves money." |
| **4 · Kiswahili and barge-in** (S08) | 1:29.7–1:37.2 | Take 2, silent, before the switch; "English → Kiswahili". | **N05** "Members can also use Kiswahili. Ask, and Chama Line switches language mid-call, for listening and for speaking." |
| (S08) | 1:37.2–1:49.2 | **F7** `[REAL CALL FOOTAGE: Kiswahili mid-call, "Tuongee Kiswahili" then "Nadaiwa kiasi gani?", 12 s]` | *(none)* |
| (S09) | 1:49.2–1:52.1 | Card: **Talk over it.** / **It stops and listens.** | **N06** "And if you talk over it, it stops and listens." |
| (S09) | 1:52.1–1:57.1 | **F8** `[REAL CALL FOOTAGE: barge-in; half a second of the cut-off sentence, then the new question and its answer, 5 s]` | *(none)* |
| **5 · How it's built** (S10) | 1:57.1–2:21.6 | The data path in 3D (three.js), station by station, ending on the layout of `docs/architecture.png`; **F9** (the real Live call feed) as an inset; a code card from `src/chama/ledger.ts`. | **N07** "Twilio ConversationRelay handles the call: speech to text, text to speech, interruptions and the keypad. Each turn goes over a WebSocket to the server, where Claude streams its reply and calls tools on the chama's ledger. The money rules live in code, not in the prompt. For a loan, the server places a second call through Twilio, and the guarantor's answer goes straight into the borrower's live call." |
| **6 · Speed** (S11) | 2:21.6–2:30.8 | The local test card (README figures), plus a live-line row only if it has been measured. | **N08** "In our local tests, the server usually had its first spoken words ready in under a second. Before any lookup, Chama Line says a few words first." |
| **7 · Close** (S12) | 2:30.8–2:37.8 | The real page hero, then back out to the 3D desk; the end card on the open book. Optional **F10**, muted. | **N09** "Chama Line. Any phone, and a guarantor who can say yes in the middle of your call. Try it on the demo page." |
| | 2:37.8–2:40.8 | The end card holds. | *(none)* |

## Footage slots: what each one must show

Every slot is cut from the takes in `SHOTLIST.md`; how each is staged is in `STORYBOARD.md` §5. Trim dead air with clean cuts. **Never splice words from different replies, and never put audio from one call under the picture of another.**

| Slot | Length | From | Must contain | Reject the take if |
|---|---|---|---|---|
| **F1** | 13 s | Take 1, steps 5–7 | "My guarantor is Akinyi" (or "Yes, please call her"), Chama Line saying it's calling her, **phone 2 ringing on screen for two full rings**, starting 2.5–3.0 s into the slot, then the answer and the guarantor greeting (cut at a sentence end). The **Twilio live** and **Claude Opus 5.5** pills are visible in the first frame. | The header says *Simulator mode* or *Offline demo brain*; or the ring isn't on screen. |
| **F2** | 10 s | Take 1, steps 1–2 and 4 | Keypad presses with tones and the identity confirmation; a clean cut; "Can I borrow thirty thousand shillings over three months?" and the start of the eligibility answer (to a sentence end). The balance exchange (step 3) isn't used. | The PIN is spoken instead of typed (that's fine in Take 1 step 8, but not here). |
| **F4** | 16 s | Take 1, steps 6–9 | "Yes, it's me", the PIN, the request read out (amount and cover), "Yes, I accept." Trim inside the request read-out only at sentence ends. | The guarantor's call drops, or the decision is unclear. |
| **F5** | 6 s | Take 1, step 10 | Chama Line telling the borrower the outcome without being asked. | The borrower had to ask first. (Still honest, but it loses the point; retake.) |
| **F6** | under N04 | Take 1, step 12 | Silent screen: *awaiting treasurer* → Approve → the new status. | — |
| **F7** | 12 s | Take 2 | "Tuongee Kiswahili", a reply in Kiswahili, "Nadaiwa kiasi gani?", and the start of the answer. | Replies stay in English after the switch. That's a bug: report it, don't fake it. |
| **F8** | 5 s | Take 3 | The cut-off sentence, the interruption, and the new answer starting within about 1 s. | It talks over the caller for more than about 1.5 s. |
| **F9** | 3.5 s inset | Take 1, step 13 | The feed rows for `request_loan` and `record_guarantor_decision`. | — |
| **F10** | optional, muted | Take 4 | A real mobile ringing and being answered. | Its own audio can't be used and you're tempted to lay other audio under it: don't. |

## Honesty checklist (before export)

- [ ] Every call frame comes from a Twilio + Claude take: the pills say **Twilio live** and **Claude Opus 5.5**, and `/healthz` shows no backup turns.
- [ ] Every browser call is labelled as the demo page and the Twilio Voice SDK, not as "a phone call". Only F10, if used, is called a real phone.
- [ ] Every 3D illustration carries its tag (*Illustration*, or *screen: real recording · desk: 3D*), and 3D phones show no UI.
- [ ] The only speed figures are the README's local test numbers, plus the live-line row only if it was measured from the recordings (`STORYBOARD.md` §5.4). No per-call "first word" chips are presented as call latency.
- [x] `docs/architecture.png` now reads "first word < 1 s" (re-exported 22 Dec).
- [ ] No claim about SMS or anything the build doesn't do.
- [ ] All Kiswahili has English subtitles, translated from the feed's exact words.
- [ ] The end card has **Built by Rytrix**.
- [ ] The full list, with a source for every on-screen claim, is in `STORYBOARD.md` §10.

## Animatic

`animatic/` is the v1 HyperFrames skeleton: title cards, the narration at its v1 times (before F2 grew by 1.0 s), the architecture scene, and a striped card for every footage slot. Preview it with:

```bash
cd video/animatic
npx hyperframes preview        # or: npm run dev
```

It is superseded by the film project planned in `STORYBOARD.md` §9 (`video/film/`), whose animatic v2 uses the times above.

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
- Description: one line on what it is, the demo URL, the number, the repo, and "Narration: Kokoro TTS (af_heart). Call audio: real calls through Twilio ConversationRelay and Claude. 3D scenes are illustrations." Add the music credit from `STORYBOARD.md` §7.1.
- Upload the `.srt` too (narration plus every call line, `STORYBOARD.md` §8.1), so YouTube's own captions are in English.
- Thumbnail: `STORYBOARD.md` §8.2.
