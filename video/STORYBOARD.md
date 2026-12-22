---
format: 1920x1080
fps: 30
duration: 160.833s
message: "Ask Chama Line for a loan, and it rings your guarantor while you wait on the line."
arc: Live ring (hook) → the problem → the two-call loan from the top → the books → Kiswahili and barge-in → how it is built → speed → try it
audience: viewers of a Twilio Voice AI Hackathon entry (Track 1, Voice AI Agent) on YouTube, and developers
look: the ledger by daylight
---

# Chama Line: film storyboard (v2)

This is the production plan for the demo film. Another person or agent should be able to build the film from it without asking questions.

- **Owns:** picture, timing, transitions, type, 3D, sound design, subtitles, thumbnail, the team, and the build and render order.
- **Unchanged:** the narration. All nine Kokoro clips in `narration/` stay as they are (voice `af_heart`). No line has to change. N05 changes only if the backup Kiswahili take is used; `SHOTLIST.md` covers that case.
- **Supersedes:** the "Full timeline" table in `narration/timing.md` and the v1 animatic in `animatic/`. The clip durations in `timing.md` are still correct, but every start time from 0:40.5 on moves by about +1.0 s (see §3).
- **Footage slots:** `SHOTLIST.md` says how to record each take. §5 here says how each slot is cut and staged.

**Planned length: 2:40.8** (4,825 frames at 30 fps). That is narration 91.3 s, breaths 4.5 s, real call audio 62.0 s and the end hold 3.0 s. It leaves 9.2 s of headroom before 2:50 and 19.2 s before the 3:00 limit.

**What changed from the v1 plan:**
1. The film opens on the guarantor's phone ringing (F1 now starts at the borrower's last line before the ring).
2. The loan question moved into F2. F2 is now the keypad PIN plus the loan request, and the balance exchange is cut. F2 is 10.0 s, which is 1.0 s longer.
3. The "PAUSED" freeze frame under N03 became a 3D illustration of the two calls.
4. A music bed now plays under the narration, never under call audio.
5. The picture is staged: daylight 3D, focus lifts, tracked callouts, and transitions that mean something.

**Revised 22 Dec (12:30):** Blender now renders layered stills that HyperFrames moves in 2.5D (§4.0), so the real recording never goes through Blender. Blender renders on laptop nights; cloud renders happen only if approved, within a budget (§9.4–9.5). Music is our own score, or CC0 only (§7.1).

---

## 1. Look bible: "the ledger by daylight"

The world of the film is a chama's table on a bright morning: cream paper, a ruled ledger, green ink, window light. Every 2D card is printed on that paper. Every 3D shot is lit by that same window, and the real screens are left exactly as they are. Brisk, practical and exact.

### 1.1 Palette

| Role | Hex | Used for |
|---|---|---|
| Paper (ground) | `#f5efe3` | every 2D ground, the 3D ledger paper, end card |
| Paper highlight | `#fbf7ee` | the film's "white" (never `#fff`), callout tag fill, caption text |
| Ink | `#1b2a22` | body type, phone bodies (3D), the film's "black" (never `#000`) |
| Forest green | `#0f5c40` | the borrower's call: lines, lower-third rules, caption scrims, ledger ruling (at 35%) |
| Gold | `#e0a53a` | money and highlights: underlines, the speed bar, "hold" dots, kickers |
| Rust | `#b8502c` | **everything about the guarantor's call**: the branch line, rust lower-thirds, rust caption scrims, the dashed answer-back line |
| Muted | `#6b6355` | fine print, sources, tags |
| Live screen | `#123d2d → #0d2b20` | the page's own "live" phone screen. The 3D phones copy it, so the illustration matches the UI |
| Ringing screen | `#6b4708 → #3f2a05` | the page's own "ringing" screen. Phone 2 in 3D copies it |
| Caller wave | `#8fe0b7` | the page's caller waveform colour, reused in S09 |

The demo page's own tokens (`public/styles.css`) are within 1–3 points of these (paper `#f6f1e6`, gold `#e3a93b`, clay `#b8502b`), so real screens and designed frames sit in one palette without grading the UI.

### 1.2 Type

| Face | Licence | Bundled in HyperFrames | Role |
|---|---|---|---|
| **Playfair Display** 700 / 900 | SIL Open Font License 1.1 | yes | headlines, the title, kinetic words, the end-card name. It stands in for the page's Fraunces. |
| **Inter** 400 / 700 | SIL OFL 1.1 | yes | captions, lower-thirds, labels, body, sources |
| **JetBrains Mono** 400 / 700 | SIL OFL 1.1 | yes | code and tool names only (`request_loan`, `/relay`, `sw-KE`) |

Use only the bundled weights, so no font file is fetched or shipped and renders match on the laptop and on a runner. No italics: translations are set in Inter 400 at 80% opacity in parentheses, and the S11 quote is Playfair 700 with curly quotes. Size floors at 1080p:
- headlines 64–168 px, kinetic hero numerals up to 220 px;
- body and captions 30–36 px, labels 22–26 px;
- fine print 20 px, on the end card only.

Tracking is −0.02 em on Playfair from 96 px up. Figures use tabular numerals.

### 1.3 Light

There is one sun for every world.
- **Key:** a window at upper left, 32° up, about 5200 K, warm-neutral.
- **Window shadows:** a mullion gobo casts soft frame shadows diagonally across the paper.
- **Fill:** a soft cool fill at frame right, about 6500 K and 10% of the key.

This applies to the Blender scenes and the three.js data path (directional light from the same azimuth). It also applies to the 2D cards, whose ground is a Blender render of the same paper in the same light (§4, D1). Nothing is lit from below, nothing glows like neon, and there is no night.

### 1.4 Grade and grain

- **3D (Blender stills):**
  - AgX view transform, look "Medium High Contrast", exposure +0.2.
  - Soft (out-of-focus) layer versions are made from the graded stills, so sharp and soft match exactly.
  - A compositor curve lifts blacks to about 4% and rolls whites to about 96%, so nothing is pure black or white.
  - 12% corner vignette.
- **2D cards:** no grade of their own. They inherit it from the D1 paper plate, and type is ink `#1b2a22`, never black.
- **Real screen recordings:** **left untouched.** No LUT, no colour change: real UI keeps its exact colours (the "keep the brand colors exact" lane in `media-use`). Framing and motion only. The one exception is the dimmed and blurred *duplicate* layer behind a focus lift (§1.5), made with `npx hyperframes media-treatment` on that duplicate, never with CSS filters.
- **Grain:** the registry component `grain-overlay` sits on top of every frame. It is monochrome, seeded, and changes every second frame. It runs at 4% opacity over designed frames and 2% over real-UI frames, so small UI text stays crisp.
- **None of these:** no bloom, halation, light leaks, chromatic aberration or glitch.

### 1.5 Lens, depth of field and camera

- **Blender (layered stills moved in 2.5D, §4.0):**
  - 50 mm (36 mm sensor) for the desk, 85 mm for the hero.
  - Depth of field comes from sharp and soft versions of each layer; a focus move is a 0.5 s crossfade between them. The hero's plate is rendered at f/4 so both phones read.
  - Focus is always on the thing the narration names. Depth of field never blurs text the viewer must read.
  - Stills carry no motion blur; fast 2.5D moves use `data-motion-blur` like the 2D ones.
- **2D virtual camera on real screens:**
  - A wrapper inside the clip tweens `scale`, `x` and `y` (hyperframes-keyframes).
  - Punch-ins are at most 1.5× on a 1080p capture, or 2.0× on a 1440p capture (§5.2).
  - Moves take 0.5–0.9 s with `power2.inOut`, and holds are dead still while captions or callouts are read.
- **Focus lift:** this is the film's signature way to stage UI, after the spotlight variant of the `device-surface-showcase` blueprint. Two layers of the same `<video>` play in sync:
  - the back copy carries a `media-treatment` blur of about 8 px and −0.5 EV;
  - the front copy is cropped with `clip-path` to the card in focus, scaled 1.03, with a soft paper shadow (`0 18px 40px` at 25% ink) on its wrapper.
  - Racking focus means moving the crop from one card to the other in 0.5 s.
- **Motion blur on fast 2D moves:** `data-motion-blur="on"` on the root, then run `hyperframes check` and measure the cost on the first draft. Real-UI holds opt out with `data-motion-blur="off"`.
- **three.js:** 35° FOV and no depth of field. It is a diagram and every label must read.

### 1.6 Transition grammar

The film uses five kinds of transition, and each has a cause. Worlds never crossfade into each other, and there are no dissolves anywhere.

| Transition | How | Meaning | Where |
|---|---|---|---|
| **Ledger-line cover** (signature) | The outgoing scene has 0.18 s for a 3 px green rule to draw left to right across the lower third, then 0.22 s for the cream page to sweep up from that rule and cover the frame (`power3.in`). The seam frame is cream paper with the rule at the top. The incoming scene has 0.25 s for the page to carry on up and off (`power3.out`). | A new entry in the ledger | F1→title, questions→page, books→Kiswahili, F7→barge-in, speed→close |
| **Match cut, illustration ↔ real** | The last frame of one world and the first of the next share the subject's screen position and size | "This is the real thing" / "this is what is happening between the two phones" | real phone 1 → 3D phone 1 (0:50.5), 3D phone 2 → real phone 2 (0:58.5). At 0:02.6 and 2:31.4 the real recording sits in the 3D laptop's screen, so desk ↔ flat page is one continuous move, not a cut. |
| **Hard cut on speech** | A cut at a sentence end or a pause found with `silencedetect` | Brisk; the call keeps moving | inside footage, and N01→N02, N02→F2, N05→F7, N06→F8 |
| **Object becomes the world** | A push into a thing until its fill becomes the next frame | Going inside | the old ledger page → the ruled card (0:22.6), the phone 1 screen → the data path (1:56.6) |
| **The rust branch / the answer back** | A rust line grows out of the green call line. A dashed rust line runs back along it | The second call; the answer returning | F1 ring, N03, F4→F5, N07 |

There are also two one-offs, each with a cause:
- `text-match-cut` (registry) from "English" to "Kiswahili" in N05.
- A "carry across" from the data path's green lane into the axis of the speed bar (2:21.6).

Hard cuts are 4 of the 16 seams between beats, inside the one-third limit.

**Every seam between render chunks is a hard cut, a match cut or the cream seam frame of a ledger-line cover.** This is deliberate, so the film can render as independent scene chunks in the cloud (§9.4).

### 1.7 How 2D and 3D match

- **One ground.** Every 2D card sits on **D1, a Blender render of the same ledger paper in the same window light** (with ruling, or blank). The 2D cards therefore show the same fibres, the same diagonal shadow band and the same white point as the 3D shots.
- **One set.** The same exercise book, the same basic phone and the same green and rust ink lines appear in Scene A (desk), Scene B (the two calls), the three.js data path and the 2D cards.
- **Same light direction everywhere.** Upper left.
- **Same type.** All type is set in HyperFrames, never baked into renders, so it is always the same Playfair and Inter at the same sizes.
- **Real screens carry their own colours.** They already match because the film's palette *is* the page's palette.

### 1.8 Not like the author's other entry

That film is "dusk at the baobab": slow and warm, night violet `#1d1130`, ember `#f2a541`, EB Garamond and Nunito, slow dissolves.

| | This film | Never here |
|---|---|---|
| Time of day | bright morning, window light | dusk, night, firelight |
| Ground | cream paper, ruled ledger | violet or dark grounds |
| Accents | forest green, gold, rust | ember orange glow |
| Type | Playfair Display and Inter | EB Garamond, Nunito |
| Cuts | ledger-line covers, match cuts, hard cuts on speech, moves of 0.3–0.6 s | dissolves, slow fades |
| Pace | brisk; narration is about 57% of the runtime | lingering holds |
| Music | bright 108 BPM guitar and marimba | slow warm pads |

### 1.9 Banned in this film

- Crossfades between worlds, gradient text, purple or blue gradients, glass cards, neon.
- Click rings, and titles that float or breathe after they land.
- Pure `#000` or `#fff`.
- Third-party logos. Twilio, Claude, M-Pesa and ElevenLabs are named in plain type only.
- Any UI drawn onto a 3D phone. 3D screens are a flat colour plus a simple glyph.
- Any number that is not in §10.
- Narration over call speech.

---

## 2. The first 5 seconds, and a live call by 0:13

The opening picture is a real call at the moment the second phone rings, staged on a real-looking desk in daylight. The ring is the hook, and it is real.

| Time | Picture | Sound |
|---|---|---|
| **0.00** (first frame, no fade, no logo) | **Scene A (Blender layers, 2.5D, §4.1).** A low view across cream ledger paper on a pale wood desk. Morning light rakes from the left and throws window-frame shadows. A generic laptop (our own model, no logo) fills the right 60% of the frame. Its screen plays **the real F1 screen recording**: phone 1 is live (green LED) and its caption shows the borrower's words. An open exercise book in the soft foreground; f/2.0, focus on the screen. Tag at the bottom left, Inter 18 px, muted: *screen: real recording · desk: 3D*. | Real call audio, the borrower's last line before the ring: "My guarantor is Akinyi." (or "Yes, please call her."). |
| 0.0–2.6 | The stage dollies straight in; the screen already faces the camera, and the book in front slides out of frame first. The ease is `power2.in`, so it is still moving at about 35% speed when it hands over. | |
| 1.0 | Lower-third (`lt-kicker-name`, restyled): kicker **LIVE CALL** in Inter 700 caps, green. Line: **Chama Line demo page · Twilio Voice SDK**. A drawn green baseline. | Chama Line: "I'm calling Akinyi now…" (real) |
| **2.6** | **No cut.** The screen hole now fills the frame exactly, so the F1 recording behind it is at 1:1 and simply carries on as the flat page. The 2D virtual camera continues at the same speed toward phone 2, then eases out (`power2.out`) by 3.4. | |
| **2.5–3.0** (the take is trimmed so the ring starts here) | **Phone 2 rings.** Its card turns the page's real amber and shakes, which is the page's own animation. At ring onset a **rust branch line** draws in 0.5 s from the edge of phone 1's card to phone 2's card, as an SVG overlay at measured UI coordinates. A focus lift moves to phone 2. A rust chip lands: **The guarantor's phone**. | **The real ringtone.** No music and no effects. |
| 3.6–5.0 | A tracked label in green: **Phone 1 · borrower · on the line**. In rust: **Phone 2 · guarantor · ringing**. Both hold dead still. | Second ring |

**Why it works as a poster:**
- One real moment.
- A lit place.
- Two cards, with a rust line between them that says "a second call".

**The live call is on screen from frame 0.** The hackathon asks for a live call in the first 10–15 s, and this one is labelled as a call from the demo page through the Twilio Voice SDK, never as a "phone call".

**If the Scene A layers aren't ready:** S01 opens flat on the footage with the same virtual camera move and focus lift. Everything after 2.6 s is unchanged.

---

## 3. Shot-by-shot storyboard

**Key:**
- **REAL** = a real call recording (with its audio), or a real silent screen recording.
- **BL** = Blender layered stills moved in 2.5D (§4.0), **3JS** = the three.js scene, **2D** = HyperFrames design.
- **Music** states: *out* (no bed), *bed* (bed at 0.14 with a carve under the voice), *sparse* (guitar only).
- Narration anchor times come from `silencedetect` on each WAV, plus the beat's start. Refine them at build time with `npx hyperframes transcribe`.

| Shot | In–out (s) | Picture | Source | Camera and ease | Transition in | On-screen type | Callouts | Music | SFX |
|---|---|---|---|---|---|---|---|---|---|
| **S01 · Cold open** · F1 (no narration) | | | | | | | | | |
| S01.1 | 0.0–2.6 | Laptop on the daylight desk, real page on its screen, phone 1 live | BL layers A + REAL F1 behind the screen hole | 2.5D dolly straight in (stage `z`), parallax by layer, `power2.in` | none (first frame) | tag *screen: real recording · desk: 3D*; lower-third **LIVE CALL · Chama Line demo page · Twilio Voice SDK** at 1.0 | — | out | none (real call audio only) |
| S01.2 | 2.6–3.4 | Flat page; camera carries on toward phone 2; ring onset; rust branch line draws | REAL F1 | wrapper push 1.00→1.18, `power2.out` | continuous (the recording was already in the screen) | chip **The guarantor's phone** (rust) at ring + 0.3 | branch line from phone 1's card to phone 2's card | out | real ringtone |
| S01.3 | 3.4–7.0 | Phone 2 ringing (real shake), focus lift on phone 2, phone 1 soft | REAL F1 | hold, dead still | — | labels **Phone 1 · borrower · on the line** (green), **Phone 2 · guarantor · ringing** (rust) at 3.6; captions | tracked to both cards | out | real ringtone |
| S01.4 | 7.0–13.0 | Answered: phone 1 shows *on hold* (real); camera eases out to both phones and the Live call feed | REAL F1 | 1.18→1.00, 0.8 s `power2.inOut`, then hold | — | lower-third swaps at 7.3 to rust **SECOND LIVE CALL · placed by Chama Line through Twilio**; captions with rust scrim | — | out | 12.75 `whoosh-short` (after speech ends) |
| **S02 · Title and problem** · N01 | | | | | | | | | |
| S02.1 | 13.0–18.0 | Title on the ruled paper plate | 2D on D1 | plate drifts 1.00→1.02 and +8 px x; type dead still once landed | ledger-line cover (from F1) | **Chama Line**, Playfair 700 168 px, letter by letter from 13.08 (opacity 0.3→1 with a slight blur, 0.1 s apart). Green rule draws under it, 13.6–13.9. **a treasurer you can phone**, Inter 400 48 px, word by word from 14.40. At 16.0: *chama (n.) a savings group: members pool money every month and lend to each other.* Inter 30. | — | **bed enters** on a downbeat at 13.0 | 13.05 `impact-bass-1` |
| S02.2 | 18.0–22.6 | The old way: an exercise-book ledger and a basic phone on the desk (entries illegible, defocused) | BL still D2 | slow push 1.00→1.06 (`power1.inOut`), then from 22.0 an accelerating zoom into the page (`power3.in`, to 1.6×) | hard cut in the pause (17.8–18.3) | **About 1 in 3**, Playfair 900 220 px, blurs in at 18.31. *Kenyan adults are in an informal group like a chama* (Inter 36) at 18.8. Source *FinAccess 2024* (Inter 22, muted) at 19.0. Tag *Illustration*. | — | bed | 22.4 `whoosh` (zoom-through) |
| S02.3 | 22.6–29.5 | Ruled ledger card | 2D on D1 (ruled) | the plate steps up one ruling per question (40 px, 0.4 s `power2.inOut`) | object becomes the world (book page → ruled card) | kicker **EVERY WEEK, THE TREASURER IS ASKED:** (Inter 700 26, green) at 22.9. Then on their words, Playfair 700 76, per word light grey→ink: *Did my M-Pesa arrive?* 25.93 · *How much do I owe?* 27.45 · *Can I borrow?* 28.67. Gold underline under "borrow" at 29.0. | — | bed | `key-press` at 25.95, 27.47, 28.69 |
| S02.4 | 29.5–33.3 | Real page hero (Take 5), down to the facts row | REAL (silent) | slow push from the headline to the facts row; focus lift on **Any phone** at 30.9 ("smartphone or not") | ledger-line cover | lower-third, small: **Chama Line demo page** | outline on the *Any phone* fact | bed | 29.35 `whoosh-short` |
| **S03 · From the top** · N02 | | | | | | | | | |
| S03.1 | 33.3–35.1 | **Pick who you are**: member cards; Wanjiru Kamau picked | REAL Take 1 pre-roll (silent) | focus lift on Wanjiru's card | hard cut | chip **FROM THE TOP** (Inter 700 caps 22, gold) at 33.4 | — | bed | `click-soft` on the real click (about 34.2) |
| S03.2 | 35.1–36.6 | Camera eases back to the stage: both phones and the feed | REAL | 1.25→1.00, 0.7 s `power2.inOut` | — | lower-third **Chama Line demo page · calling from the browser (Twilio Voice SDK)** | — | bed | — |
| S03.3 | 36.6–40.5 | Push to phone 1 as **Call Chama Line** is pressed | REAL (greeting muted) | 1.00→1.4 on phone 1, 0.8 s | — | gold lock chip **Account tools stay locked until the PIN matches** at 37.0 | chip anchored to phone 1's keypad | bed, fades by 40.4 | `click-soft` on the Call press; 37.0 `pop` |
| **S04 · PIN and loan** · F2 (no narration) | | | | | | | | | |
| S04.1 | 40.5–44.5 | Keypad tight: 1 2 3 4 tapped, keypad tones; identity confirmed | REAL F2 | 1.4×, hold | hard cut (match on action) | lower-third **Wanjiru Kamau · PIN on the keypad**; captions (green scrim) | feed row `identify_member` → **PIN checked first, in code** (about 43.5) | out | real keypad tones only |
| S04.2 | 44.5–50.5 | "Can I borrow thirty thousand shillings over three months?" and the start of the eligibility reply | REAL F2 | 1.4→1.25, re-centred on phone 1's card by 50.2 (the S05 match position) | hard cut at a sentence end | lower-third **Live call · loan request**; captions | feed row `check_loan_eligibility` → **Loan rules: in code, not the prompt** (about 48.0) | out | — |
| **S05 · Two calls, one line** · N03 | | | | | | | | | |
| S05.1 | 50.5–53.8 | 3D: phone 1 on the open ledger, the green call line along the ruling, live | BL layers B | 2.5D slow track right (stage `x`) | **match cut** (real phone 1 card → 3D phone 1) | tag *Illustration*; label **Phone 1 · borrower** (green), placed from `b-anchors.json` and moving with the stage | — | **sparse** | — |
| S05.2 | 53.8–56.3 | The rust line branches off the green line and runs to phone 2 (revealed by a mask along its projected path), which turns amber and buzzes | BL layers B (optional true-3D version, §4.2) | the stage follows the line's growing tip; focus moves to phone 2 (sharp/soft crossfade, 0.5 s) | — | kicker **Two live calls. One conversation.** (Playfair 700 64, top left, per word) at 53.8; **Phone 2 · guarantor · ringing** (rust) at 55.0 | tracked | sparse | 53.85 `pop` (soft) |
| S05.3 | 56.3–58.5 | Pull back to both phones (phone 1 still live, a gold *hold* dot); phone 2 answers (amber → live green); short push to phone 2 | BL layers B | pull back 0.9 s `power2.inOut`, both phones sharp; final 0.5 s push to the F4 framing | — | **on the line** (gold) at phone 1, 56.4 | tracked | sparse, **cut on the beat at 58.5** | — |
| **S06 · The guarantor's call** · F4 + F5 (no narration) | | | | | | | | | |
| S06.1 | 58.5–74.5 | Phone 2 card lifted with a rust focus outline; phone 1 dimmed and *on hold* (real). Identity, PIN said aloud, the request read out, "Yes, I accept." | REAL F4 | hold; a slow 1.00→1.06 push while the request is read | **match cut** (3D phone 2 → real phone 2 card) | rust lower-third **SECOND LIVE CALL · placed by Chama Line through Twilio**; captions (rust scrim); a rust tick draws beside "Yes, I accept." | feed rows `get_loan_request` → **reads the request**, `record_guarantor_decision` → **decision recorded** | out | — |
| S06.2 | 74.5–80.5 | Back in the borrower's call: Chama Line tells the borrower the answer, without being asked | REAL F5 | focus lift racks from phone 2 to phone 1 (0.5 s) | the **dashed rust answer-back line** runs from phone 2's card to phone 1's card (74.5–75.1) | green lower-third **Same live call, resumed**; captions (green scrim) | — | out | — |
| **S07 · The books** · N04 + F6 | | | | | | | | | |
| S07.1 | 80.5–83.1 | Phone 1 after the reply (footage muted); the dashed line pulses once into phone 1 | REAL (muted) | hold | continuous (the chunk seam is a held frame) | — | — | **bed** | — |
| S07.2 | 83.1–86.9 | The real scroll from the stage to **The chama's books, live**, speed-ramped, landing on the Loans card: *awaiting treasurer* → **Approve as treasurer** → new status | REAL F6 (silent) | a `rate` lane at 2.5× during the scroll; then a `ui-focus-zoom` push to the Loans card (1.35×) | the real scroll is the transition | — | gold outline on *awaiting treasurer* (84.0); **Treasurer approves** on the button | bed | 83.1 `whoosh-short`; `click-soft` on the real Approve click (aim for about 86.2, "approves it") |
| S07.3 | 86.9–89.7 | Type strip over the lower third of the books | 2D over REAL | strip slides in 0.35 s `expo.out`, then holds | — | **Chama Line never moves money.** (Playfair 700 64) at 87.40 + *The treasurer approves and pays out.* (Inter 30) | — | bed | 87.42 `pop` (soft) |
| **S08 · Kiswahili** · N05 + F7 | | | | | | | | | |
| S08.1 | 89.7–92.0 | Take 2: phone 1 connected, in English | REAL (silent) | focus lift on phone 1 | ledger-line cover | chip **English** (Inter 700 caps) on the caption area | — | bed | 89.6 `whoosh` |
| S08.2 | 92.0–95.0 | The language word changes mid-move | 2D strip over REAL | `text-match-cut`: "English" rides a slide left and at its fastest point "Kiswahili" takes over (93.4) | — | **English → Kiswahili** (Playfair 700 120); mono chip `switch_language → sw-KE` at 94.0 | — | bed | 93.4 `pop` |
| S08.3 | 95.0–97.2 | Same frame | 2D over REAL | hold | — | **Listening: Kiswahili speech recognition (sw-KE)** at 95.04 · **Speaking: Kiswahili voice (sw-KE)** at 95.9 | — | bed, out by 97.1 | — |
| S08.4 | 97.2–109.2 | Live Kiswahili: "Tuongee Kiswahili." → reply → "Nadaiwa kiasi gani?" → reply | REAL F7 | focus lift on phone 1; small re-frames between lines (0.5 s) | hard cut on "Tuongee" | lower-third **Live call · demo page · Kiswahili with English subtitles**; Kiswahili captions with the English underneath (Inter 400, 80%, in parentheses) | the feed's language row, if the feed shows one | out | — |
| **S09 · Barge-in** · N06 + F8 | | | | | | | | | |
| S09.1 | 109.2–112.1 | Paper card: gold waveform bars (the page's "agent speaking" motif) stream left to right, **stop dead** at 110.38, then the green caller bars rise | 2D on D1 | — | ledger-line cover | **Talk over it.** (Playfair 700 96) at 109.2 → **It stops and listens.** at 110.45 | — | bed, **cut dead at 110.38** (the music acts out the stop) | `key-press` ×3 at 109.2–110.1, then silence |
| S09.2 | 112.1–117.1 | Real barge-in: half a second of the cut-off sentence, the interruption, the new answer | REAL F8 | hold; from 116.5 push into phone 1's green screen (`power3.in`, 0.6 s) | hard cut | lower-third **Barge-in · live call**; captions, cut-off words ending in "—" | small green **listening** tag at the stop | out | 116.6 `whoosh-cinematic` (after the speech ends) |
| **S10 · How it's built** · N07 (three.js, §4 Scene C) | | | | | | | | | |
| S10.1 | 117.1–120.0 | From the green screen into the 3D ledger world: caller's phone → **Twilio ConversationRelay** (green slab) | 3JS | camera flight, dwell on the station | object becomes the world (green screen → scene) | **Twilio ConversationRelay** (Playfair 700 40) at 117.9 | labels track 3D anchors | bed **lifts +2 dB** | 117.9 `pop` |
| S10.2 | 120.0–124.3 | Four capability tiles flip up from the slab, one per phrase | 3JS | dwell, slight orbit (3°/s) | — | *speech to text* 120.0 · *text to speech* 121.2 · *interruptions* 122.3 · *keypad* 123.0 (Inter 28) | — | bed | `click-soft` and `pop` alternating on the tiles |
| S10.3 | 124.3–126.9 | A pulse travels the green tube to the **Chama Line server** | 3JS | the camera travels with the pulse, 0.9 s `power2.inOut` | — | mono **WebSocket /relay** | — | bed | — |
| S10.4 | 126.9–130.4 | The camera rises: **Claude** block; tool chips rise from the server's Tools layer; gold token pulses stream back; the **real Live call feed** floats in beside the server | 3JS + REAL F9 inset | rise 1.0 s | — | **Claude** · chips `identify_member` `get_statement` `check_loan_eligibility` `request_loan` `record_guarantor_decision` · inset label **Live call feed (from the call above)** | inset tracked to the server anchor | bed | — |
| S10.5 | 130.4–134.2 | The server explodes into three layers; the Ledger layer lights gold; a code card slides in | 3JS + 2D code card | small dolly | — | **Money rules: in code, not in the prompt.** · code card `src/chama/ledger.ts` lines 370–379, line 372 highlighted (registry `code-highlight`, restyled to paper and ink) | — | bed | 131.1 `whoosh-short` |
| S10.6 | 134.2–137.8 | The layers collapse; the rust lane grows from the server to the **Twilio outbound call** slab, then to the guarantor's phone | 3JS | track along the rust lane | — | **For a loan: a second call** · mono `calls.create` → **second ConversationRelay session** | — | bed | 134.3 `whoosh` |
| S10.7 | 137.8–141.6 | Dashed rust answer runs guarantor → server → into the borrower's lane; crane to top-down (the layout of `docs/architecture.png`); dive into the green lane line | 3JS | crane 1.4 s `power2.inOut`, hold 0.4 s, dive 0.3 s `power3.in` | — | **the answer goes into the borrower's live call** | — | bed | 139.9 `whoosh-cinematic` (soft) |
| **S11 · Speed** · N08 | | | | | | | | | |
| S11.1 | 141.6–142.9 | The green lane line becomes the axis of a ledger-rule bar | 2D on D1 | — | carry across (lane → axis) | kicker **IN OUR LOCAL TESTS** · *npm run smoke · npm run mixing* | — | bed | 141.45 `whoosh-short` |
| S11.2 | 142.9–147.2 | The gold bar fills from 0 to 815 ms on a 0–2 s scale; ticks at p90 1.1 s and slowest 1.6 s | 2D | — | — | **815 ms** (Playfair 900 160, `count-up` 1.4 s, lands at 144.4) · *median, from the caller's words reaching our server to the first words leaving it* · *p90 1.1 s · slowest 1.6 s · 33 turns in 3 runs · Claude Opus 5.5, low effort · 22 Dec 2026* · *Server only: phone speech recognition and the voice add to this.* **Live-line row (only if measured, §5.4):** *On a live call through Twilio (demo page): median ⟨x.x⟩ s from the caller's last word to Chama Line's first word · ⟨n⟩ turns · measured ⟨date⟩* | — | bed | 144.4 `pop` |
| S11.3 | 147.2–150.8 | A quote card at the bar's start | 2D | — | — | **“Asante, let me check that.”** (Playfair 700 64) · *said before any lookup, the PIN check included* | — | bed | — |
| **S12 · Close** · N09 + end hold | | | | | | | | | |
| S12.1 | 150.8–151.4 | Real page hero (Take 5): *Call your chama. Kwa Kiingereza au Kiswahili.* | REAL (silent) | hold | ledger-line cover | — | — | bed | 150.7 `whoosh-short` |
| S12.2 | 151.4–155.9 | Out of the screen, back to the desk: the stage pulls back to the laptop and the desk, focus moves to the open book in front, and the stage drifts down to it | BL layers A + REAL Take 5 behind the screen hole | pull back 2.4 s `power2.inOut`, focus swap 0.5 s, drift down 1.6 s | continuous (the hero hold was already in the screen) | tag *screen: real recording · desk: 3D* | — | bed | — |
| S12.3 | 155.9–157.8 | Push into the book's blank right page until it fills the frame, then the same paper as the D1 blank plate, with the end card set on it | 2D on D1 (blank) | 0.4 s push `power3.in`, then dead still | object becomes the world (book page → D1) | end card (§6.4) builds row by row from 155.9 | — | bed resolves | `key-press` ×3 on the rows |
| S12.4 | 157.8–160.8 | End card holds | 2D | dead still | — | (same) · optional muted F10 inset, §5.1 | — | fade out 159.3–160.8 | — |

**Poster test.** Each row above has:
- a focal subject (a lifted card, a 3D object or a word);
- a second point the eye travels to (a label, a lower-third or a line);
- the paper, the light, or the real UI as the ground.

No frame is an empty card or a bare screen recording.

---

## 4. 3D scenes

Everything is procedural or our own modelling, built by Python scripts, so a scene can be rebuilt from text files. No third-party model, HDRI, texture or font is used (§4.6). Blender is 5.0, the version installed locally (the shared cloud workflow pins 5.0.1 for look-dev stills).

### 4.0 How the Blender side stays light: layered stills, moved in 2.5D

Blender renders **stills, not animation**. Each 3D shot is a few RGBA layers rendered once from one fixed camera at 3840 × 2160. HyperFrames moves them as a 2.5D stage:
- a CSS 3D stage (`perspective` on the parent, `transform-style: preserve-3d`), with each layer at its measured depth (`z`);
- GSAP tweens on the stage's `x`, `y` and `z` only (hyperframes-keyframes, 3D section), so near layers slide past faster than far ones: real parallax, real perspective;
- focus changes are opacity crossfades between a sharp and a pre-blurred version of the same layer. The blurred versions are made offline from the stills with a lens (disc) blur in `blur_layers.py`, in seconds, not in Blender.

What this buys:
- **One night of Blender instead of re-renders.** About 13 stills, about 1.5 h a pass on the laptop (§9.5).
- **The real recording never goes through Blender.** The laptop's screen is rendered as a hole in its layer, and the real recording plays in HyperFrames behind that hole, inside the same stage. It moves with the laptop by construction, so no Blender shot is ever re-rendered for footage.
- **Labels track for free.** Anchors are projected once per layer (`world_to_camera_view`) and move with the stage.

What it costs: no camera orbits or cranes in Blender shots (moves are dollies, tracks and pushes). The one shot that might want a true camera move, S05.2, has an optional animated version (§4.2) that is rendered only if the critic marks S05 as flat.

**Render settings for every still:**
- Cycles on the CPU (the shadow-catcher layers need Cycles), 3840 × 2160, 128 samples, adaptive threshold 0.01, OpenImageDenoise, fixed seed.
- AgX with the Medium High Contrast look. No motion blur (stills).
- Object layers: film transparent, plus a shadow catcher under the object, so each layer brings its own contact shadow.
- Output: 16-bit RGBA PNG. Then `blur_layers.py` makes the soft versions, and opaque plates go to quality-95 JPEG to keep the files small.
- **Eevee** on the integrated Radeon is used for look-dev (960 × 540, a few seconds each) and for the optional animated S05.2, if a side-by-side frame matches the Cycles stills. It can't make the shadow-catcher layers, so the shipped stills are Cycles.
- **Memory:** under 1.5 GB per render.

### 4.1 Scene A: "The desk" (Blender layers, 2.5D)

- **What it explains:** the demo is a real web page that anyone can use from a browser, and it sits where a chama's books live, on a table next to an exercise book and a basic phone. It brackets the film: in at 0:00, out at 2:31.
- **Build** (`video/3d/blender/scene_a_desk.py`, shared materials in `lib_materials.py`):
  - **Desk:** a pale wood desk, a 1.6 × 0.9 m slab with bevelled edges. The wood is a procedural wave and noise texture, mid-tone `#a98a66`, roughness 0.55.
  - **Laptop:** a generic model with no logo. The base is 32 × 22 × 1.5 cm with a bevel and subdivision. The lid has a **16:9 screen** and 6 mm bezels in satin graphite `#2b3530`, roughness 0.45.
  - **Exercise book:** open, with a cream page `#f5efe3` and procedural fibre bump. Green ruling (`#0f5c40` at 35%) every 8 mm and a rust double margin rule (`#b8502c`). The "entries" are random-walk ink curves, seeded and illegible.
  - **Basic phone:** a candy-bar phone, 12 × 5 × 1.4 cm, with 12 bevelled keys, a body in ink `#1b2a22` and cream keys.
  - **Pen:** a ballpoint pen.
- **Camera:** one fixed camera, 50 mm (36 mm sensor), low across the desk. The laptop sits at frame right and its lid is tilted so **the screen plane is parallel to the image plane**. The screen therefore projects as an exact rectangle, and the recording only needs scale and position, never a perspective warp. The desk, book and phone run away at an angle, so the frame still reads three-quarter.
- **Screen:**
  - For the camera, the screen is a **holdout** (a transparent hole in the laptop layer).
  - For light, a hidden emitter behind the glass shows a still of the real demo page (from the clean plate, §5.1), so the keyboard and desk get the right cream-and-green spill.
  - The hole's pixel rectangle is written to `video/film/assets/3d/a-screen.json`.
- **Light:**
  - Sun at 32° elevation from the back left, angle 2°, strength 4, about 5200 K.
  - A **window gobo plane** with 2 × 3 mullion cut-outs sits between the sun and the desk.
  - Area fill: 2 × 2 m at camera right, 40 W, 6500 K.
  - World: Nishita sky (built in) at 0.25.
- **Layers** (one view layer each, rendered in one command):

  | Layer | Holds | Depth in the stage | Versions |
  |---|---|---|---|
  | `a-back` | the desk behind the laptop, the window light; the laptop and the foreground objects are hidden from the camera but still cast their shadows | far | sharp, soft |
  | `a-laptop` | the laptop, with the screen hole | middle | sharp, soft |
  | `a-front` | the exercise book, basic phone and pen in the foreground, with their shadows | near | sharp, soft |
  | `a-glare` | only the window's faint reflection on the screen glass | middle (over the recording, 30% opacity) | one |

- **S01 cold open (0.0–2.6 s):** the stage dollies straight in (`z`, `power2.in`, still moving at about 35% speed at 2.6). The front layer slides out of frame first. The laptop's screen grows until the hole covers 1920 × 1080 exactly, at which point the F1 recording behind it is at 1:1. **No cut is needed:** the same video simply carries on as the flat page, and the 2D camera continues toward phone 2 (S01.2). `a-front` and `a-back` use their soft versions (the screen is in focus).
- **S12 close (151.4–155.9 s):** the reverse with the Take 5 hero hold behind the hole. The stage pulls back from screen-fill to the desk (2.4 s, `power2.inOut`). Then focus moves to the book (0.5 s crossfade: `a-front` soft → sharp, `a-laptop` and `a-back` sharp → soft), and the stage drifts down toward the book's blank right page (1.6 s). S12.3 pushes into that page until it fills the frame, then cuts to the D1 blank plate, where the end card is set.
- **Placeholder before footage:** a still of the demo page behind the hole, labelled PLACEHOLDER in the animatic. When footage exists, the `<video>` replaces it. **Blender is not run again.**
- **If the layers aren't ready:** S01 opens flat on the footage with the same 2D camera move and focus lift. Everything after 2.6 s is unchanged.

### 4.2 Scene B: "Two calls, one line" (Blender layers, 2.5D), the hero

- **What it explains:** the core idea, in 8 seconds:
  - one live call stays open;
  - a second call branches off to the guarantor's phone, which rings;
  - the borrower stays on the line, on hold;
  - the guarantor answers.

  It is cut in by a match cut from the real phone 1 card and out to the real phone 2 card, so the illustration is bracketed by the real thing.
- **Build** (`video/3d/blender/scene_b_branch.py`, `lib_materials.py`):
  - The same desk, book and light as Scene A, close on the open double-page spread.
  - **Phone 1** is the basic keypad phone on the left page ("any phone"). **Phone 2** is a generic smartphone on the right page: a rounded slab with even bezels, no notch and no logo, a graphite body, and a glass top with clearcoat.
  - **Screens:** emission colour only, copying the page's states:
    - live `#123d2d→#0d2b20` with a simple handset glyph;
    - ringing `#6b4708→#3f2a05`.

    No text and no UI.
  - **Call lines:** curve objects with a 1.2 mm tube profile, ink sheen, roughness 0.35, emission 0.15 so they read in shadow.
    - green `#0f5c40` from off-frame left, along a ruling, into phone 1;
    - rust `#b8502c` branching at a junction on the green line, at the book's gutter, and running to phone 2.
- **Camera:** one fixed camera, 85 mm, about 35° down onto the spread, f/4 so both phones are sharp in the plate.
- **Layers:**

  | Layer | Holds | Versions |
  |---|---|---|
  | `b-plate` | desk and open book; phones and lines hidden from the camera but casting shadows | one |
  | `b-phone1` | phone 1, live screen | sharp, soft |
  | `b-phone2-live` | phone 2, live screen | sharp, soft |
  | `b-phone2-ring` | phone 2, ringing screen | sharp, soft |
  | `b-line-green` | the green line, with its shadow | one |
  | `b-line-rust` | the rust line, with its shadow | one |

  `b-anchors.json` holds the projected screen positions of both phone screens and the junction. `b-paths.json` holds each line's projected 2D path, 200 points.
- **Animation in HyperFrames** (t = 0 at 50.467 s):

  | t (s) | Action |
  |---|---|
  | 0.0–2.8 | Phone 1 live. A small gold highlight travels the green line (an HTML dot moved along `b-paths.json`). The stage tracks right slowly. |
  | 3.3–4.5 | The rust line is revealed from the junction (an SVG mask stroke along its path, `stroke-dashoffset`, `power2.inOut`, with a bright head dot). The stage follows the tip. Focus moves to phone 2: `b-phone1` sharp → soft, `b-phone2` soft → sharp. |
  | 4.5 | Phone 2 rings: `b-phone2-live` → `b-phone2-ring` (0.15 s), plus a faint amber spill on the paper (a radial gradient at 10%). |
  | 4.6–5.4, 5.8–6.6 | Two buzz bursts: the phone 2 layers jitter ±0.8° at 18 Hz, from seeded keyframes. |
  | 5.8–6.7 | The stage pulls back so both phones read; both phone layers sharp. A gold hold dot appears on phone 1's screen. |
  | 7.5–8.03 | Phone 2 answers: ring → live (0.2 s); the buzz stops. A 0.5 s push ends exactly on the F4 opening framing of the real phone 2 card, measured on the clean plate. |
- **Optional true-3D S05.2** (rendered only if a critic round marks S05 as flat): the same scene with the camera itself following the rust line's growth (geometry-nodes *Trim Curve* on the line, a real rack focus), 2.5 s = 75 frames at 1920 × 1080. Eevee if its frame matches the stills side by side, otherwise Cycles at 64 samples. Its first and last frames match the 2.5D shot, so it drops in between 53.8 and 56.3 without changing anything else.
- **Also from this scene:** the thumbnail (§8.2) is composed from these layers at the t = 6.2 s pose. No extra render.

### 4.3 Scene C: "The data path" (three.js inside HyperFrames)

- **What it explains:** N07, claim by claim. One turn goes phone → **Twilio ConversationRelay** (speech to text, text to speech, interruptions, keypad) → **WebSocket `/relay`** → **Chama Line server** → **Claude**, which streams and calls tools on the ledger. Then the loan branch: the server places a **second call through Twilio** (`calls.create`), the guarantor's call gets its **own ConversationRelay session**, and the **answer is injected into the borrower's live call**.
- **Why three.js, not Blender:**
  - Its timing must follow 11 narration phrases and stay easy to re-time.
  - Its labels must be crisp DOM text.
  - The geometry is simple.
- **Build** (`video/film/compositions/s10-data-path.html`, module `video/film/assets/three/data-path.js`):
  - The three.js adapter pattern: draw from `e.detail.time` in an `hf-seek` listener, set `data-duration` on the root, and register a `window.__hf.buildReady` promise for setup.
  - three@0.181.2 is vendored under `assets/three/vendor/`, with `RoundedBoxGeometry` from its addons.
  - **Floor:** a paper plane (12 × 7 units) with ruling drawn once into a `CanvasTexture` at setup.
  - **Stations:** rounded slabs (about 1.6 × 1.0 × 0.12, radius 0.08):
    - ConversationRelay is forest green.
    - The server is paper with an ink edge, built as 3 stacked layers: *Relay session · Tools, locked until the PIN matches · Ledger: money rules in code*. They spread apart in S10.5, after the `exploded-stack` idea.
    - Claude is an ink slab.
    - Twilio outbound call is rust.
    - The two phones are the same silhouettes as Scene B (simple rounded boxes in three.js).
  - **Paths:** `CatmullRomCurve3` at y = 0.01 with `TubeGeometry` (r = 0.015). Green is the borrower lane and rust the guarantor lane. The dashed answer-back is an `InstancedMesh` of capsules whose opacity follows t.
  - **Pulses:** small emissive capsules at `getPointAt(frac(t·rate + i/n))`, which is deterministic.
  - **Layout:** the stations sit where `docs/architecture.png` puts them (borrower left, then ConversationRelay, server, Claude; the guarantor lane below), so the closing top-down frame *is* that diagram.
- **Labels:** DOM elements in Playfair, Inter and JetBrains Mono. They are placed by projecting 3D anchors inside the same `renderAt(t)`. The F9 inset (a real feed crop, a silent `<video>`) is a DOM card tracked to the server anchor.
- **Camera:** one continuous flight through the stations, after the `spatial-pan-stations` blueprint and the `3d-camera-flight` rule:
  - it dwells at a station while the narration names it, and pans 0.6–0.9 s `power2.inOut` between stations;
  - the keyframes are the phrase times in §3, S10.1–S10.7;
  - it ends with a crane to top-down, then a 0.3 s dive into the green lane line (the seam to S11).
- **Light:**
  - `HemisphereLight`: sky `#fbf7ee`, ground `#d9cdb5`, 0.9.
  - `DirectionalLight` from the upper left (the same azimuth as the Blender sun), 2.2, `PCFSoftShadowMap` 2048.
  - ACES Filmic tone mapping. `MeshStandardMaterial` with roughness 0.6–0.8 (matte, like paper). No bloom.
- **Render:** inside the HyperFrames chunk S10.
  - On a CI runner (software GL) about 0.4–1.5 s a frame, so 734 frames take about 5–18 min.
  - Faster on the laptop's integrated GPU.
  - Prove determinism with `npx hyperframes snapshot --at 126,0,126 --no-end` (the two stills at 126 s must be identical).

### 4.4 Stills list (Blender, Cycles): one pass

| Still | What | Size | Used in | Laptop (est.) |
|---|---|---|---|---|
| **D1 paper plate**, ruled and blank | top-down ledger page in the window light | 3840 × 2160 | the ground of every 2D card (S02, S09, S11, end card) | 6–12 min each |
| **D2 old books** | the open exercise book and the basic phone, entries illegible | 3840 × 2160 (room for a 1.6× push) | S02.2 | 6–12 min |
| Scene A: `a-back` | §4.1 | 3840 × 2160 | S01, S12 | 6–12 min |
| Scene A: `a-laptop`, `a-front`, `a-glare` | §4.1 | 3840 × 2160 | S01, S12 | 2–5 min each |
| Scene B: `b-plate` | §4.2 | 3840 × 2160 | S05, thumbnail | 6–12 min |
| Scene B: `b-phone1`, `b-phone2-live`, `b-phone2-ring`, `b-line-green`, `b-line-rust` | §4.2 | 3840 × 2160 | S05, thumbnail | 2–5 min each |

That is 13 stills, about 1.1–2.2 h for one full pass on the laptop (§9.5). The soft versions come from `blur_layers.py` in under a minute.

### 4.5 Registry and skill features this plan uses

| Need | Feature |
|---|---|
| Lower-thirds | `lt-kicker-name` (restyled: kicker colour by call, drawn baseline = the ledger rule) |
| Grain | `grain-overlay` |
| Code card | `code-highlight`, with light tokens in place of `github-dark`; reserve the caption band |
| Language swap | `text-match-cut` |
| Push to the Loans card | `ui-focus-zoom` |
| 815 ms | `count-up` |
| Captions base | `caption-weight-shift` (active word 700, others 400), restyled as dialogue subtitles |
| Focus lift | the `device-surface-showcase` blueprint (spotlight lift) and the `focus-rack` idea, built on two synced `<video>` layers + `media-treatment` |
| Camera rules | `multi-phase-camera`, `3d-camera-flight`, `spatial-pan-stations`, `svg-path-draw` (branch lines, ticks, outlines, and the mask that reveals Scene B's lines) |
| 2.5D stage | CSS 3D `perspective` + `preserve-3d`, layers at measured `z`, GSAP on the stage's `x`, `y`, `z` (hyperframes-keyframes, 3D) |
| Speed ramp | `data-automation` `rate` lane on the scroll clip |
| Callout placement | `scripts/locate.mjs` (9×9 then 6×6 grid, about 2% error) to measure UI coordinates on the footage |
| Mix | `<hf-audio-group>`, `data-fx-carve` (`carve.mjs`), `truepeak` on the master chain, `npx hyperframes normalize-audio`, `npx hyperframes audio --json` |
| Checks | `npx hyperframes check`, `snapshot --at`, `keyframes --shot`, `.motion.json` assertions |

Not used, on purpose:
- `vfx-iphone-device` and `ios26-liquid-glass`: real Apple device models are a third-party trademark.
- `rack-focus`: it carries its own night set.
- Shader transitions such as glitch and light-leak: off the look.

### 4.6 Outside assets and licences

No third-party model, HDRI or texture. Every outside file is listed, with its source page and licence, in `video/sound/LICENSES.md` (sound) and `video/film/LICENSES.md` (picture and code).

| Item | Source | Licence | Size | Use |
|---|---|---|---|---|
| three.js 0.181.2 (`three.module.js` + `RoundedBoxGeometry`) | npm (`three`) | MIT | about 1.3 MB | Scene C. Vendored under `video/film/assets/three/vendor/` with its `LICENSE` file, so renders never fetch it. |
| Playfair Display, Inter, JetBrains Mono | bundled with HyperFrames | SIL OFL 1.1 | — | all type (§1.2) |
| Sound effects | the bundled HyperFrames set (from Pixabay) | Pixabay Content License | — | §7.3; terms in §7.1 |
| Optional pen-on-paper and phone-buzz foley | Openverse or Freesound, CC0 only | CC0 | about 200 KB each | under the ledger-line covers and the S05 buzz |

---

## 5. Real footage slots

Every slot comes from a real call through Twilio ConversationRelay and Claude, recorded once the line is live. The takes are in `SHOTLIST.md`.

**Editing rules:**
- Trim dead air with clean cuts. Never splice words from different replies.
- Never put audio from one call under the picture of another.
- Never add sound effects under call speech.
- Each slot is cut with 0.5 s handles. The picture and the call audio come from the same take and the same source frames.

### 5.1 The slots

| Slot | Film time | Length | Take | Must show / say | Staging (§3) | If the take fails |
|---|---|---|---|---|---|---|
| **F1** | 0.0–13.0 | 13.0 s | T1 steps 5–7 | The borrower's last line before the ring ("My guarantor is Akinyi." or "Yes, please call her."); Chama Line saying it is calling the guarantor; **phone 2 ringing on screen for two full rings**; Answer; phone 1 *on hold*; the guarantor greeting, cut at a sentence end ≥ 0.4 s before 13.0. The **Twilio live** and **Claude Opus 5.5** pills are visible. Ring onset at 2.5–3.0 s after the in-point. | Scene A layers (0–2.6), then 2D focus lift, branch line, labels | Use the next take. If no take rings phone 2 live, the film cannot open on it: re-plan the cold open on F2 and report it. Never simulate it. |
| **F2** | 40.5–50.5 | 10.0 s | T1 steps 1–2 and 4 | The keypad PIN with tones; the identity confirmation (first sentence); [clean cut]; "Can I borrow thirty thousand shillings over three months?"; the start of the eligibility reply (to a sentence end) | keypad tight, then phone 1 card; feed-row callouts | If keypad tones fail twice, use a take where the PIN is said aloud and change the lower-third to **PIN said aloud**. |
| **F4** | 58.5–74.5 | 16.0 s | T1 steps 7–9 | "Yes, it's me", the PIN said aloud (the demo PIN "two four six eight"), the request read out (amount and cover), "Yes, I accept." Trim only at sentence ends. | phone 2 card lifted, rust outline, feed callouts | Use another take. If the decision is unclear, retake; never re-voice it. |
| **F5** | 74.5–80.5 | 6.0 s | T1 step 10 | Chama Line telling the borrower that the guarantor accepted, **without being asked** | dashed rust answer-back, focus to phone 1 | Retake. Keep a take where the borrower asked only if no clean take exists, and then the lower-third says **Same live call, resumed** (no "without being asked" claim). |
| **F6** | 83.1–86.9 (silent) | about 4 s used | T1 step 12 | The real scroll to the books; *awaiting treasurer* → **Approve as treasurer** → the new status | speed-ramped scroll, `ui-focus-zoom` | Re-record step 12 on its own, silent, after any take. |
| **F7** | 97.2–109.2 | 12.0 s | T2 | "Tuongee Kiswahili.", a reply in Kiswahili, "Nadaiwa kiasi gani?", the start of the answer | focus lift on phone 1, Kiswahili captions + English | Backup take with Mutua (starts in Kiswahili). N05 then has to be regenerated (`SHOTLIST.md`), and S08.2 drops the "English →" half. If replies stay English, it's a bug: report it, don't fake it. |
| **F8** | 112.1–117.1 | 5.0 s | T3 | 0.5 s of the cut-off sentence, the interruption, the new answer starting within about 1 s; the answer's sentence ends ≥ 0.5 s before 117.1 | captions with "—", **listening** tag | Use the clearest of three takes. If none stops within 1.5 s, drop S09 (−8.0 s) and report it. |
| **F9** | 126.9–130.4 (silent inset) | 3.5 s | T1 step 13 | The feed rows `identify_member` … `request_loan`, `record_guarantor_decision` | DOM card tracked in Scene C | Re-scroll in any later take, silent. |
| **F10** (optional) | under S12.3–S12.4, muted | about 5 s | T4 | A real mobile ringing and answered, filmed with a second phone | inset bottom right: *A real phone: Chama Line calling a mobile (muted)* | Skip it. It costs call minutes to a +254 number. |
| **Take 5** (silent) | 29.5–33.3, 150.8–151.4, and behind the desk's screen 151.4–155.9 | about 6 s + 8 s | T5 | the hero scrolling to the facts row; an 8 s pointer-free hold on *Call your chama. Kwa Kiingereza au Kiswahili.* | focus lift; plays behind Scene A's screen hole | Re-record any time. |
| **Pre-roll** (silent) | 33.3–40.5 | about 5 s used | T1 before step 1 | **Pick who you are** → Wanjiru picked → **Call Chama Line** pressed | focus lift, lock chip | — |
| **Clean plate** (silent) | not shown | 5 s | before T1 | the stage idle: both phones, the feed, the header pills | the framing reference for the S05 match cuts; its still is Scene A's screen light (§4.1) | — |

Total call audio: F1 13.0 + F2 10.0 + F4 16.0 + F5 6.0 + F7 12.0 + F8 5.0 = **62.0 s**.

### 5.2 Capture additions to `SHOTLIST.md`

- **Resolution:** if a 1440p (or larger) monitor is available, record the browser at 2560 × 1440 so punch-ins can reach 2.0×. On the 1080p laptop screen, keep punch-ins at 1.5× or less.
- **Scroll:** keep the scroll position fixed through Takes 1–3, so measured coordinates hold. Note the scroll offsets.
- **Holds:** hold 2 s of stillness before and after each spoken line. These are the handles.
- **Room tone:** record 10 s of room tone on each OBS audio track at the start of the session.
- **Tracks:** OBS track 2 (desktop: Chama Line and the ringtone) and track 3 (the mic: the caller) stay separate. They feed the mix (§7) and the live-line timing (§5.4).

### 5.3 How the footage is staged

Each slot is a `<video muted>` (picture) plus an `<audio>` of the same take (sound, in the `calls` group). Over them sit:
- **the 2D virtual camera:** a wrapper inside the clip;
- **the focus lift:** the duplicate layer, `media-treatment` blur and −0.5 EV, and a `clip-path` crop;
- **tracked callouts:** SVG outlines and leader lines plus a paper tag (Inter 700 caps 20 kicker + Inter 400 26). The outline draws in 0.3 s, the callout holds dead still, and it exits with a 0.15 s blur-out. Coordinates come from `locate.mjs` on the slot's first frame (scrolling shots: 3 keyframes);
- **captions** (§6.5) and lower-thirds.

The UI pixels themselves are never altered.

### 5.4 Live-line timing slot (no figure until measured)

The speed card (S11.2) has a reserved second row. It appears **only** if this measurement exists before the final render. Otherwise the row is left out, and no placeholder ever ships.

- **Method:** for every caller turn in the Take 1–3 recordings, measure the end of the caller's speech on OBS track 3 (mic) and the start of Chama Line's next speech on track 2 (desktop). Use `ffmpeg silencedetect` at −35 dB and 0.3 s, and leave keypad turns out.
- **Gap:** the time from the end of caller speech to the start of Chama Line's speech, which includes speech-recognition endpointing, our server, Claude and the voice.
- **Report:** the median, p90 and n.
- **Wording:** *On a live call through Twilio (demo page): median ⟨x.x⟩ s from the caller's last word to Chama Line's first word · ⟨n⟩ turns · measured ⟨date⟩*.
- **Where it is kept:** log the raw table in `video/film/LIVE-TIMING.md`. The README can quote it afterwards.

---

## 6. Titles and type

### 6.1 Title card (S02.1, 13.0–18.0)

- **Ground:** D1 ruled paper.
- **Title:** **Chama Line** in Playfair Display 700, 168 px, ink. Left-aligned at x = 192, baseline at y = 470.
- **Rule:** a 3 px forest-green rule, 860 px wide, draws under the title (0.3 s, `power3.inOut`).
- **Subtitle:** *a treasurer you can phone* in Inter 400, 48 px, word by word on the narration.
- **Dictionary line:** at y = 640, Inter 400 30 px; the head word *chama (n.)* is Inter 700.

### 6.2 Lower-thirds and chips

- **Lower-thirds** (`lt-kicker-name`): bottom left, inside title-safe.
  - Kicker: Inter 700 caps 22 px, tracking +0.08 em, in the call's colour (green for the borrower's call, rust for the guarantor's, gold for neutral).
  - Line: Inter 400 30 px, ink on a paper-highlight tag (`#fbf7ee` at 92%, radius 10).
  - A 3 px drawn baseline in the call colour.
  - Entry is a 0.2 s clip-wipe and exit a 0.12 s fade. They never move after landing.
- **Chips** (*FROM THE TOP*, *The guarantor's phone*, *English*): Inter 700 caps 22, pill radius 999, solid call-colour fill with paper text. They pop at scale 0.92→1 in 0.18 s (`expo.out`).

### 6.3 Kinetic-type moments

| Moment | Words | Treatment |
|---|---|---|
| K1 | **Chama Line** | letter by letter, 0.1 s apart, opacity 0.3→1 with a 4 px blur clearing |
| K2 | **About 1 in 3** | whole-line blur-in, 8 px→0 in 0.18 s; dead still |
| K3 | the three questions | per word, light grey→ink, 0.08 s apart, landing on successive rulings |
| K4 | **Two live calls. One conversation.** | per word with the blur clearing; the word "Two" in rust |
| K5 | **Chama Line never moves money.** | a paper strip slides in from the left (`expo.out` 0.35 s); the type is already set on it |
| K6 | **English → Kiswahili** | `text-match-cut` (one line rides the move; the second takes over at its fastest frame) |
| K7 | **Talk over it. / It stops and listens.** | the first line is cut mid-motion by the stop; the second lands on silence |
| K8 | **Money rules: in code, not in the prompt.** | over the code card; "in code" in green |
| K9 | **815 ms** | `count-up` over 1.4 s, landing on the narration's "under a second" (144.4) |
| K10 | end-card rows | one row a beat, with leader dots drawn left to right |

### 6.4 End card (S12.3–S12.4, on the D1 blank paper, reached by pushing into the book's blank page)

```
Chama Line                                          (Playfair Display 700, 140 px)
A treasurer you can phone. It rings your guarantor mid-call.   (Inter 400, 40 px)

Demo ··································· ⟨demo URL⟩     (Inter 400 34 px; leader dots in gold)
Call ··································· ⟨number⟩
Code ··································· ⟨repo URL⟩

Ryan Nguitui · Nairobi                                (Inter 400, 28 px)
Built by Rytrix · rytrix.co.ke                        (Inter 400, 24 px, muted)
Narration: Kokoro TTS (af_heart), an AI voice. Call audio: real calls through
Twilio ConversationRelay and Claude. 3D scenes are illustrations.   (Inter 400, 20 px, muted)
```

The ⟨placeholders⟩ are filled at go-live (`GO-LIVE.md`). If F10 is used, it plays muted as an inset at the bottom right, with its label.

### 6.5 Captions (burned in, call speech only)

- **Style:** dialogue subtitles, not hype captions.
  - One spoken sentence per caption, at most 2 lines of 42 characters.
  - Inter 400 34 px in `#fbf7ee`, on a **text-sized scrim** (radius 10, padding 12 × 22) at 80%: forest green for the borrower's call, rust for the guarantor's call.
  - The speaker label above the text in Inter 700 caps 20, gold: **WANJIRU**, **CHAMA LINE**, **AKINYI**.
  - Bottom, 96 px up, centred in a full-width container.
- **Active word:** shown with `caption-weight-shift` (700 vs 400).
- **Kiswahili:** the Kiswahili line, then its English translation underneath in Inter 400 28 px at 80% opacity, in parentheses.
- **Interruptions:** cut-off words end in "—".
- **Timing:** one group visible at a time, with a hard kill at each group's end (`tl.set` visibility).
- **Source of the words:** every caption is transcribed from the recording and checked against the page's Live call feed, which holds the exact words. The narration is **not** burned in; it is in the SRT.

---

## 7. Sound plan

**The idea:** the music belongs to the narrator's world. Under a real call there is no bed, so the call is all you hear.

### 7.1 Music bed

- **Plan A (default): an original bed made by our own script,** `video/sound/make_bed.py` (numpy and scipy, already installed; seed fixed, so reruns match). No model, no download, no licence question: the music is ours.
  - **Instruments, all synthesised:** fingerpicked guitar (Karplus–Strong plucked strings, two detuned voices), a light marimba (modal synthesis, 4 partials), a soft shaker (filtered noise bursts) and sparse hand claps.
  - **Feel:** a benga-inspired ostinato at 108 bpm in a major key, warm and practical, daytime, uncluttered, no vocals. 8-bar loop with variations every 8 bars, plus a *sparse* stem (guitar only) for under the call audio.
  - **Finish:** a short convolution room reverb built in the script, high-pass at 60 Hz, 48 kHz WAV.
  - **Cost:** a few minutes of CPU, well under 1 GB of memory.
- **Plan B: a CC0 track, and only CC0.** Brisk acoustic, around 108 bpm. Sources:
  - Openverse with the licence filter set to CC0;
  - Freesound with the CC0 filter (downloading there needs a Freesound sign-in);
  - a shared CC0 find in `C:\Users\phant\Desktop\hackathons-jan\film-studio\music\` that no other film uses. Claim it there, so no two films share a track.
- **Nothing else:** no generated-music model, no catalogue that needs an account, no track that isn't CC0.
- **Licences in the repo:** `video/sound/LICENSES.md` lists every track and every effect: the file name, its source page, its licence and the licence's page, and the date it was fetched. Plan A's entry says the bed is our own, made by `make_bed.py`, and gives the seed.
- **Sound effects:** the bundled HyperFrames set, from Pixabay. Its licence note was checked: the Pixabay Content License allows free use, commercial included, with no attribution, but not redistributing the files on their own. So the effect files are never committed; they reach the repo only inside the rendered mix. `LICENSES.md` gives the source (https://pixabay.com/sound-effects/, via the HyperFrames bundled set) and the licence page (https://pixabay.com/service/license-summary/). The bundle has no page per file, so any effect that needs its own source page is swapped for a CC0 one from the plan B sources, with its page recorded.
- **Not like the other film:** brisk 108 BPM daylight guitar, not slow warm pads.

### 7.2 Music states and ducking

| Time | State | Level |
|---|---|---|
| 0.0–13.0 | **out**: the cold open is the call and the real ringtone only | — |
| 13.0–40.4 | **bed** enters on a downbeat with the title | 0.14 (about −17 dB) + carve |
| 40.4–50.5 | out (F2) | 0.25 s fade to 0 ending at the cut |
| 50.5–58.5 | **sparse** (guitar stem) under the 3D hero; cut on the beat at the match cut | 0.16 + carve |
| 58.5–80.5 | out (F4, F5) | — |
| 80.5–97.1 | bed | 0.14 + carve |
| 97.2–109.2 | out (F7) | — |
| 109.2–110.38 | bed, then **cut dead at 110.38** on "it stops" | 0.14 |
| 110.38–117.1 | out (silence, then F8) | — |
| 117.1–141.6 | bed, lifted for the data path | 0.18 + carve |
| 141.6–157.8 | bed | 0.14 + carve |
| 157.8–160.8 | the final bar resolves; fade 159.3–160.8 | — |

**Narration:** the `voiceover` group, an `<hf-audio-group>` with `compressor` (−18 dB threshold, ratio 3) and `peaking` (3 kHz +1.5 dB).
- The bed carries `data-fx-carve='{"enabled":true,"sources":["voiceover"],"strength":0.8}'`, written by `carve.mjs` against the **group**, never against single clips.
- The carve releases in the pauses, so the bed breathes between sentences.

**Call audio:** the `calls` group. Each slot's audio is the OBS track 1 mix from the same take, at 48 kHz. The chain is:
- `highpass` at 90 Hz;
- `peaking` at 3 kHz, +2 dB, Q 1 (the *Add Clarity* job);
- `compressor` at −20 dB, ratio 2.5;
- `gain`, so the call speech matches the narration (short-term about −16 LUFS).

There is no gate (it would chop the line's own ambience). The ringtone stays as recorded. **The bed is at 0 under every call slot**, written as a `volume` lane on the bed with 0.25 s ramps at the slot edges. That keeps the call intelligible: nothing competes with narrowband phone speech.

**Sound effects:** the `sfx` group. These are the bundled set (Pixabay Content License: free use, no attribution needed). They are copied from the installed `hyperframes` package at build time and not committed (§9.4).
- Each hit sits 3–6 dB over the bed and peaks one frame after its picture (check with `npx hyperframes audio <file> --json`).
- Repeated sounds rotate between takes.

**Master:**
- `truepeak` with a −1.5 dBTP ceiling as the last node of the root's `data-fx-chain`.
- Then `npx hyperframes normalize-audio` to an integrated −14 LUFS (±1, YouTube's reference), true peak at or below −1 dBTP.
- Verify the rendered file with `npx hyperframes audio film.mp4 --json` (sound present, hits where the picture hits, loudness in range). It is measured, not heard: say so.

### 7.3 Sound effects by time code

No effect ever plays under call speech. Every effect has a cause on screen.

| Time (s) | File | Cause | Volume |
|---|---|---|---|
| 12.75 | `whoosh-short.mp3` | ledger-line cover, F1 → title (after F1's speech ends) | 0.30 |
| 13.05 | `impact-bass-1.mp3` | the title lands (the film's one impact) | 0.35 |
| 22.40 | `whoosh.mp3` | zoom-through into the book page | 0.25 |
| 25.95 / 27.47 / 28.69 | `key-press.mp3`, `click-soft.mp3`, `key-press.mp3` | each question lands on its ruling | 0.20 |
| 29.35 | `whoosh-short.mp3` | ledger-line cover to the page | 0.22 |
| about 34.2 / about 36.7 | `click-soft.mp3` | the real clicks: Wanjiru picked; Call pressed (matched to the frame) | 0.35 |
| 37.00 | `pop.mp3` | the lock chip | 0.20 |
| 53.85 | `pop.mp3` | "Two live calls. One conversation." | 0.18 |
| 83.10 | `whoosh-short.mp3` | the speed-ramped scroll | 0.22 |
| about 86.2 | `click-soft.mp3` | the real Approve click | 0.35 |
| 87.42 | `pop.mp3` | the type strip | 0.18 |
| 89.60 | `whoosh.mp3` | ledger-line cover | 0.22 |
| 93.40 | `pop.mp3` | English → Kiswahili | 0.20 |
| 109.2–110.1 | `key-press.mp3` ×3 | the "Talk over it." line arriving | 0.18 |
| 110.38 | — | **silence**: the bed stops dead | — |
| 116.60 | `whoosh-cinematic.mp3` | the push into phone 1's screen (after F8's speech ends) | 0.28 |
| 117.9–123.0 | `pop.mp3` and `click-soft.mp3`, alternating ×5 | the station label and the 4 capability tiles | 0.15 |
| 131.10 | `whoosh-short.mp3` | the server layers spread | 0.20 |
| 134.30 | `whoosh.mp3` | the rust lane grows | 0.20 |
| 139.90 | `whoosh-cinematic.mp3` | crane to top-down | 0.18 |
| 141.45 | `whoosh-short.mp3` | carry across to the speed bar | 0.20 |
| 144.40 | `pop.mp3` | 815 ms lands | 0.22 |
| 150.70 | `whoosh-short.mp3` | ledger-line cover to the close | 0.22 |
| 155.9–157.0 | `key-press.mp3` ×3 | end-card rows | 0.18 |

---

## 8. Subtitles and thumbnail

### 8.1 SRT

The file is `video/film/subtitles/chama-line.en.srt`. It is uploaded to YouTube as English captions, and it matches the burned-in call captions word for word.

- **Narration:** from `narration/*.txt`, one cue per sentence. Times come from the WAV pauses (§3) plus the beat starts, refined with `npx hyperframes transcribe` (`--model small.en`).
- **Call lines:**
  - The words come from the page's Live call feed.
  - Timings come from `npx hyperframes transcribe` on each slot's audio: `--model small.en` for English slots, and **`--model small --language sw`** for F7. The default model translates Kiswahili into English, which must not happen.
  - Transcript words are matched to the feed's words by position.
  - Sound cues: `[phone 2 ringing]` and `[keypad tones]`.
- **Speakers:** a name prefix on each line: `NARRATOR:`, `WANJIRU:`, `CHAMA LINE:`, `AKINYI:`.
- **Kiswahili:** the original line, with the English under it in `<i>…</i>`. The translation is made from the feed's exact text, not from memory. For example:

```
41
00:01:37,300 --> 00:01:38,700
WANJIRU: Tuongee Kiswahili.
<i>(Let's speak Kiswahili.)</i>
```
- **Limits:** 42 characters a line, 2 lines, at least 1.0 s a cue, at most 17 characters a second.

### 8.2 Thumbnail (1280 × 720; master 2560 × 1440)

There are two candidates. Choose after viewing both at **320 × 180** (phone size).

- **A (preferred): the 3D plate.**
  - Scene B's layers at the t = 6.2 s pose (both phones on the ledger, the rust branch line, phone 2 amber) fill the right 60%, focus on phone 2. No extra render.
  - Left 40% is paper: **Rings your guarantor** / ***mid-call*** in Playfair Display 900, about 118 px at 1280 wide, ink, with *mid-call* in rust.
  - Kicker at the top left: **CHAMA LINE · TWILIO VOICE AI** (Inter 700 26 px, green).
  - A small *illustration* tag at the bottom right (Inter 400 16 px, muted).
- **B: a real frame.** The F1 ring frame cropped to phone 2's card (real UI) with the rust branch line and the same title. Use it if A doesn't read at phone size.

Both are composed in HyperFrames as a still composition and written with `npx hyperframes snapshot` (or `render --format png-sequence` on a 1-frame scene) to `video/film/thumbnail/`.

---

## 9. Team, build and render order

### 9.1 The film team

Each role is a separate agent with its own files. No two roles edit the same file. Mechanical jobs go to a small, cheaper model.

| Role | Model class | Owns (writes only these) |
|---|---|---|
| **Director** | top (Opus class) | `video/STORYBOARD.md`, `video/SCRIPT.md`, `video/SHOTLIST.md`, `video/narration/*.txt` + `timing.md`, `video/film/frame.md` (the look tokens from §1 as a design spec), `video/film/boards/` (the storyboard stills page), `video/film/LIVE-TIMING.md`, `video/film/RENDER-LOG.md` (runner-hours and laptop-night hours), the honesty checklist (§10). Signs off each round. |
| **3D artist** | top or mid | `video/3d/blender/**` (builders `scene_a_desk.py`, `scene_b_branch.py`, `stills.py`, `lib_materials.py`, `render_layers.py`, `blur_layers.py`, README), `video/film/assets/3d/**` (the layer stills, `a-screen.json`, `b-anchors.json`, `b-paths.json`), `video/film/compositions/s10-data-path.html`, `video/film/assets/three/**`, `video/film/LICENSES.md` |
| **Motion designer** | top or mid | `video/film/index.html`, `hyperframes.json`, `package.json`/lock, `compositions/s01…s09, s11, s12` (all except s10 and audio), `compositions/components/**` (2.5D stage, ledger-line cover, focus lift, tracked callout, lower-third, caption line), `assets/coords/**`, `assets/captions/**`, `scripts/contact-sheet.mjs`, and, if the cloud is approved, the `film` branch clone (`film/hf.render.json`, `film/*.blender.json`, the `max-parallel` edit) |
| **Sound designer** | mid (Sonnet class) | `video/sound/**` (`make_bed.py`, seeds, `MIX.md`, `LICENSES.md`), `video/film/compositions/audio-mix.html` (all `<audio>`, groups, carve, the master chain), `video/film/assets/audio/**`, `video/film/subtitles/*.srt`, `video/film/CREDITS.md`, `scripts/copy-sfx.mjs` |
| **Mechanical helper** | small (Haiku class) | no source files. It runs the jobs it is given and writes only their outputs: trims and track extraction from the OBS takes, `transcribe` runs, `locate.mjs` coordinate passes (written into the motion designer's `assets/coords/` on request), contact sheets, cloud pushes and fetches (`go.sh`, `get.sh`), loudness reports. |
| **Critic** | top; a fresh agent that has **never seen the film's files** | `video/film/critique/round-N.md` only |

### 9.2 The critic loop

- **The critic is given only:**
  - `renders/film-rN.mp4`;
  - `renders/contact-sheet-rN.jpg` (one frame every 2.5 s, 65 frames in a 9 × 8 grid, each with its time code);
  - `renders/audio-rN.json` (the output of `npx hyperframes audio film-rN.mp4 --json`, because the critic can't listen);
  - this one-paragraph rubric.

  It may pull more frames from the MP4 itself. It is **not** given the storyboard, the script or the code, so its read isn't anchored on the plan.
- **It scores** 1–10 on: **hook** (the first 5 s), **composition**, **3D and light**, **motion**, **type**, **sound**, **clarity** (does a stranger understand the two-call loan?).
- **It names the weakest five shots** by time code, with one line each on why.
- **Redo:** each owner redoes their shots from the weakest five. The director checks that no fix changes a claim (§10). Then re-render (only the affected parts, §9.4–9.5), make a new contact sheet, and run the next round with a **new** critic.
- **Ship** when every score is 9 or more, or after round 3, whichever comes first. Rounds 1–3 run on the real film after the footage exists. An optional round 0 on animatic v2 judges design only; footage plates are excluded and it doesn't count toward the three.

### 9.3 Order of work

**Building starts Wed 23 Dec 09:30 at the earliest.** On this laptop, run one heavy job at a time and only with at least 1.5 GB free. Close browsers and servers after use. **Blender runs only on laptop nights** (22:00–08:00, free for this film from Thu 31 Dec), or in the cloud for look-dev stills if the cloud is approved.

**Before the line is live** (from 23 Dec):

| # | Step | Owner | Est. |
|---|---|---|---|
| 1 | `frame.md` look tokens; storyboard stills page (`boards/storyboard.html`) posing each shot in §3 at its key moment, with placeholder plates where footage goes | Director | 3 h |
| 2 | Blender builders as Python scripts (D1, D2, Scene A, Scene B), each writing its layers and anchor JSON; `blur_layers.py` | 3D artist | 5 h |
| 3 | Look-dev stills at 960 × 540: in the cloud if approved (§9.4, run 1), otherwise at the start of the first laptop night | 3D artist | 0.5 h |
| 4 | Scene C (three.js data path) with labels and narration-keyed camera; three.js vendored with its MIT `LICENSE` | 3D artist | 4 h |
| 5 | Scaffold `video/film/` (HyperFrames pinned to one version); components: 2.5D stage, ledger-line cover, focus lift, tracked callout, lower-third, caption line. Until the stills exist, layers are flat placeholders of the right size. | Motion | 4 h |
| 6 | Designed scenes that need no footage: S02.1–S02.3, S05 (2.5D), S09.1, S10 overlays and code card, S11, the S12 end card; S08.2–S08.3 type | Motion | 5 h |
| 7 | Our own music bed and sparse stem (`make_bed.py`); `video/sound/LICENSES.md` (bed, effects, fonts, three.js); `audio-mix.html` with the narration, bed, carve and effects | Sound | 3 h (minutes of compute) |
| 8 | **Laptop night, Thu 31 Dec:** the 13 final stills and their soft versions (§9.5 (a)) | 3D artist | 1 night |
| 9 | **Animatic v2** with the final stills and designed FOOTAGE SLOT plates (never shipped): checked locally with `snapshot` and a draft render (720p, `--quality draft`, `h264_amf`), never in the cloud | Motion | about 1 h |
| 10 | Contact sheet v2; optional critic round 0 on design only | Mechanical, critic | 1 h |

**After the line is live** (early January; record per `SHOTLIST.md`):

| # | Step | Owner | Est. |
|---|---|---|---|
| 11 | Record Takes 1–5 and the clean plate | Ryan (acting both callers) | 1 h 15 min |
| 12 | **Privacy check** of every clip (no personal phone number or name visible or audible), then cut the slot clips with handles. Only cleared clips may go to the public `film` branch. | Mechanical, director checks | 45 min |
| 13 | Live-line timing measurement (§5.4) → `LIVE-TIMING.md` | Mechanical, director | 30 min |
| 14 | Transcribe and caption JSON (feed text plus transcript timings); coordinates with `locate.mjs` | Mechanical | 2 h |
| 15 | Place the footage: in the 2D slots, and behind Scene A's screen hole. **No Blender re-render** (§9.5 (b)). | Motion | 4 h |
| 16 | Call-audio chain, levels, loudness; render `mix.wav` locally (light, minutes); SRT | Sound | 2.5 h |
| 17 | **Full render r1** (cloud run 2 if approved, else laptop night 2) → **contact-sheet checkpoint**: look at every frame and redo any that would look plain as a poster before calling the critic | All | 1–2.5 h + 1 h |
| 18 | Critic rounds 1–3: critique, redo the weakest five, re-render only their parts; a changed still goes to a laptop night (§9.5 (c)) | Critic + owners | 3–4 h a round |
| 19 | Honesty checklist (§10), thumbnail A/B at phone size, the final SRT, YouTube text; runner-hours and laptop-night hours logged in `video/film/RENDER-LOG.md` | Director | 1 h |

### 9.4 Cloud renders (GitHub Actions): only if approved

**Whether demo films may use GitHub Actions at all is still waiting on Ryan.** Nothing in this section runs until that is a yes. If it is a no, everything goes to laptop nights (§9.5), and the film still ships.

**Limits, if approved:**
- Only this repo's own demo film, rendered from files committed in this repo.
- At most 5 jobs at a time, one film at a time.
- **At most 10 runner-hours for this film in total, retries included.** Preview locally at low size first and send only final frames. Log the hours of every run in `video/film/RENDER-LOG.md`.
- Short 3D only: in the cloud, Blender renders look-dev stills and nothing else. HyperFrames (including the three.js data path) renders the film.
- If GitHub warns, limits or stops a job: stop all cloud renders and tell the coordinator at once.
- Nothing paid; no keys or private files on the branch.

**Workflow:** the shared one in `film-studio\RENDER.md` and `film-studio\cloud\` (proven on 22 Dec). It runs on an orphan branch `film` of this repo, so `master` is never touched; the working clone sits at `film-studio\chama-film\`. Our copy adds **`max-parallel: 5`** to the job matrix in both `film-hyperframes.yml` and `film-blender.yml`, because the shared files start every part at once. A run starts with a push through `film/tools/go.sh` and is fetched with `film/tools/get.sh`. Nothing is written under `.github` on `master`.

**`film/hf.render.json`** (written later): `project` `film/hf`, `duration` 160.8333, `fps` 30, `crf` 14, `workers` 3, `audio` `film/audio/mix.wav`, the pinned `hyperframes` version, and `cuts` on the scene seams below. A redo sends `"only": [the part numbers]`.

**Scene split (12 parts, all HyperFrames).** Every edge sits on a hard cut, a match cut or the cream seam frame of a ledger-line cover (§1.6):

| Part | Scene | Film time (s) | Frames | Est. runner minutes |
|---|---|---|---|---|
| 00 | S01 cold open (2.5D desk + F1) | 0.000–13.000 | 0–389 (390) | 5–7 |
| 01 | S02 title and problem | 13.000–33.267 | 390–997 (608) | 6–8 |
| 02 | S03 from the top | 33.267–40.467 | 998–1213 (216) | 3 |
| 03 | S04 PIN and loan | 40.467–50.467 | 1214–1513 (300) | 3–4 |
| 04 | S05 two calls, one line (2.5D) | 50.467–58.500 | 1514–1754 (241) | 3–4 |
| 05 | S06 the guarantor's call | 58.500–80.500 | 1755–2414 (660) | 7–9 |
| 06 | S07 the books | 80.500–89.733 | 2415–2691 (277) | 3–4 |
| 07 | S08 Kiswahili | 89.733–109.167 | 2692–3274 (583) | 6–8 |
| 08 | S09 barge-in | 109.167–117.133 | 3275–3513 (239) | 3 |
| 09 | S10 data path (three.js, software GL) | 117.133–141.600 | 3514–4247 (734) | 12–25 |
| 10 | S11 speed | 141.600–150.833 | 4248–4524 (277) | 3–4 |
| 11 | S12 close and end card (2.5D desk) | 150.833–160.833 | 4525–4824 (300) | 4 |

These assume about 0.5–0.8 s per frame for the 2D and footage parts and 1–2 s for three.js on a 4-vCPU runner, plus about 30 s of set-up per job. The first run's step summary prints the real seconds per part; if a full pass comes out over 2 runner-hours, part 09 moves to a laptop night and the budget is re-done.

**Runner-hour budget:**

| Run | When | Jobs (≤ 5 at once) | Runner-hours |
|---|---|---|---|
| 1. Blender look-dev stills: the 13 stills at 960 × 540, 16 samples (`"stills"`, `"scale": 50`) | 23–30 Dec, before the laptop night | 3 | 0.3 |
| 2. Full film r1, final frames | after the footage | 12 parts + plan + join | 1.5 |
| 3. Critic round 1: the weakest five shots' parts (`only`) + join | | ≤ 5 + 2 | 0.8 |
| 4. Critic round 2, same | | ≤ 5 + 2 | 0.8 |
| 5. Critic round 3, same | | ≤ 5 + 2 | 0.8 |
| 6. Delivery pass: the whole film again, only if the redos touched more than half the parts | | 12 + 2 | 1.5 |
| Retries and failed jobs (25% of the above) | | | 1.4 |
| **Total** | | | **7.1** (5.1 with one critic round) |

**Committed on the `film` branch for a run** (all public-safe):
- `film/hf/`: a copy of `video/film/` from `master`, meaning the compositions and components, `package.json` and its lockfile, caption and coordinate JSON, the Blender stills and their JSON, three.js with its MIT `LICENSE`, and the footage clips that passed the privacy check.
- `film/audio/mix.wav`: the finished mix, rendered locally. Effect files are never committed on their own; they reach the branch only inside this mix.
- `film/hf.render.json`, `film/chama.blender.json` (look-dev stills only) and `film/blender/*.py` (the builders).
- Fonts: only HyperFrames' bundled fonts are used (§1.2), so no font files are needed.
- **Never committed:** `.env`, raw OBS takes, `.blend` files, and any clip that shows or says a personal phone number or name. Mask such a clip, or render its part on the laptop (`render --start --end`) and swap it in before the join. F10 is the likely case.

### 9.5 Laptop nights: Blender, and everything if the cloud is refused

The laptop: Ryzen 5 7530U (6 cores, 12 threads), integrated Radeon, 15 GB shared RAM, no dedicated GPU. Nights run 22:00–08:00, one render at a time, and are free for this film from **Thu 31 Dec**. Before each render, check that at least 1.5 GB is free and nothing else heavy is running. By day, no Blender renders on the laptop.

**Speeds** (estimates; the first night renders one still and 10 frames first and replaces these with measured numbers in `RENDER-LOG.md`):

| Render | Seconds per frame | One pass |
|---|---|---|
| Cycles still, 3840 × 2160, 128 samples, full plate (`a-back`, `b-plate`, D1 ×2, D2) | 360–720 | 30–60 min for the five |
| Cycles still, object layer (mostly transparent) | 120–300 | 16–40 min for the eight |
| **All 13 stills** | | **1.1–2.2 h** |
| Look-dev still 960 × 540: Cycles 32 samples, or Eevee | 20–40, or 2–5 | about 0.3 h a round |
| Optional true-3D S05.2, 75 frames at 1080p: Eevee | 3–8 | 4–10 min |
| Optional true-3D S05.2: Cycles, 64 samples | 45–90 | 1–2 h |
| HyperFrames, whole film at 1080p30 (fallback only) | 1.4–1.9 per film frame (scaled from a 60 s film that rendered here in 40 min, plus the two-layer focus lift) | 1.9–2.5 h |
| HyperFrames, one critic round's redo parts (fallback only) | | 0.5–0.8 h |

**Blender nights needed:**

| | What | Hours | Nights |
|---|---|---|---|
| **(a) now** | a look-dev round (skipped if run 1 went to the cloud), the 13 final stills, soft versions, and a 10-frame Eevee test of S05.2 kept for later | 2–3 h | **1** (Thu 31 Dec), with Fri 1 Jan held as a spare |
| **(b) after the real footage** | nothing: the recording plays behind Scene A's screen hole in HyperFrames, and every other footage shot is 2D | 0 h | **0** |
| **(c) critic redos** | up to five changed stills (≤ 0.5 h), or the optional true-3D S05.2 (Eevee about 10 min, Cycles 1–2 h) | 0.5–2 h | **1** |

**If the cloud is refused, everything renders on laptop nights:**

| Night | Renders | Hours |
|---|---|---|
| 1 (Thu 31 Dec) | Blender (a); animatic v2 at draft quality, 720p, `h264_amf` (about 1 h) | 3–4 |
| 2 (after the footage) | full film r1 at 1080p30; critic round 1 redo parts | 2.5–3.3 |
| 3 | Blender (c) if needed; critic rounds 2–3 redo parts; the delivery pass | 3.5–6 |
| **Total** | | **about 9–13 h over 3 nights** |

Three nights rather than two, because each critic round needs the previous render and a day of work in between, not because a night runs out.

---

## 10. Honesty check

### 10.1 Every claim on screen, with its source

| On screen | Source |
|---|---|
| About 1 in 3 Kenyan adults are in an informal group like a chama (FinAccess 2024) | `README.md:8`, `public/index.html:39` |
| chama (n.): members pool money every month and lend to each other | `SUBMISSION.md:32` |
| Any phone: no app, no data bundle, no smartphone needed (real page) | `public/index.html:40` |
| Chama Line demo page · Twilio Voice SDK (calling from the browser) | `README.md:59`, `SUBMISSION.md:48` |
| Account tools stay locked until the PIN matches / PIN checked first, in code | `README.md:74`, `src/agent/tools.ts:2,53`, `public/index.html:131` |
| Loan rules: in code, not the prompt / Money rules: in code, not in the prompt | `README.md:73`, `src/chama/ledger.ts:370–379` (line 372: `savings * this.rules.maxLoanMultiple`), `src/chama/seed.ts:10–12` |
| Second live call · placed by Chama Line through Twilio / `calls.create` / second ConversationRelay session | `README.md:64–65,72`, `src/telephony.ts:86` |
| Two live calls. One conversation. | `docs/architecture.html:26` ("how a loan request becomes two live calls, one conversation") |
| The guarantor's answer goes into the borrower's live call (Same live call, resumed) | `README.md:66,72`, `SUBMISSION.md:47` |
| The demo PIN "two four six eight" | `README.md:28` (a fictional demo PIN) |
| Chama Line never moves money · The treasurer approves and pays out | `README.md:74`, `public/index.html:131` |
| `switch_language → sw-KE` · Listening and speaking in Kiswahili | `README.md:32,75`, `src/twiml.ts:51` |
| Barge-in: it stops and listens | `README.md:71`, `src/relay/session.ts:153` |
| Tool names on chips and callouts (`identify_member`, `get_statement`, `check_loan_eligibility`, `request_loan`, `get_loan_request`, `record_guarantor_decision`, `switch_language`) | `src/agent/tools.ts:86,145,196,232,315,345,460` |
| ConversationRelay: speech to text, text to speech, interruptions, keypad · WebSocket `/relay` · Claude streams and calls tools on the ledger | `README.md:59–60,70`, `docs/architecture.html` |
| 815 ms median · p90 1.1 s · slowest 1.6 s · 33 turns in 3 runs · Claude Opus 5.5, low effort · 22 Dec 2026 · local tests, server only | `README.md:121`, `src/config.ts:25` |
| "Asante, let me check that." said before any lookup, the PIN check included | `README.md:121`, `src/agent/prompts.ts:11` |
| Live-line timing row (only if measured) | `video/film/LIVE-TIMING.md`, from the recordings (§5.4) |
| Everything said in a call slot | the recordings themselves, checked against the Live call feed |

### 10.2 What is labelled

- *Illustration*: S02.2 (old books, D2), S05 (two calls, Scene B), thumbnail A.
- *screen: real recording · desk: 3D*: S01.1 and S12.2 (Scene A).
- The data path (S10) is a diagram and carries no tag. Its F9 inset is labelled *Live call feed (from the call above)*.
- Animatic plates say FOOTAGE SLOT and never ship.

### 10.3 Before export (the director ticks each item)

- [ ] Every call frame comes from a Twilio + Claude take: the pills read **Twilio live** and **Claude Opus 5.5**, and `/healthz` shows no backup turns.
- [ ] Browser calls are called the demo page / Twilio Voice SDK, never "a phone call". Only F10 is called a real phone.
- [ ] 3D phones show no UI or text, and every 3D illustration carries its tag.
- [ ] No number on screen outside §10.1. The live-line row appears only with a real measurement.
- [ ] No feed "first word ms" chips are presented as call latency.
- [ ] Captions and SRT match the recordings word for word. The Kiswahili translations come from the feed text.
- [ ] No narration over call speech; no effects under call speech; no audio from one call under another's picture.
- [ ] No third-party logos, only names in plain type.
- [ ] The end card has **Built by Rytrix** and the AI-voice disclosure line.
- [ ] Every clip on the public `film` branch passed the privacy check, and every track and effect is in `video/sound/LICENSES.md`.

---

## 11. Decisions that need Ryan

1. **Cloud renders for demo films:** still waiting on Ryan. The plan works either way: about 7 runner-hours if approved (§9.4), or about 9–13 hours over 3 laptop nights if not (§9.5).
2. **F10** (a real handset via **Call me**) costs about USD 0.46 a minute to a +254 number. It is optional.
3. **Recording on a 1440p monitor** if one is available (sharper punch-ins).
4. **A Freesound sign-in**, only if a plan B file exists only on Freesound.

Settled, no longer open: the music is our own score or a CC0 track (§7.1); three.js is vendored with its MIT licence; no extra fonts are needed.
