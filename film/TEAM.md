# Chama Line film: team notes (append-only)

Roles: motion designer (MD), 3D artist (3D), sound designer (SD). Append below; never rewrite another role's notes.
Plan: `twilio-voice/video/STORYBOARD.md` (read-only). Paths there under `video/film/` map to `film/hf/` here.

---

## [MD 12:45] Scene and slot list v2 (the master clock)

30 fps, 1920x1080, **4825 frames = 160.833 s**. Film time in seconds, frames in brackets. Narration starts exactly at its beat start (WAV durations from ffprobe). Every part edge is a hard cut, a match cut or a ledger-line seam frame. These are the `cuts` in `film/hf.render.json`.

| Part | Scene | In (s) [frame] | Out (s) [frame] | Len | Narration / call audio |
|---|---|---|---|---|---|
| 00 | S01 cold open: 2.5D desk (Scene A) + F1 | 0.000 [0] | 13.000 [390] | 13.000 | **F1 call audio** 0.000-13.000 (silence now) |
| 01 | S02 title + problem | 13.000 [390] | 33.267 [998] | 20.267 | **N01** 13.000-32.776 |
| 02 | S03 from the top | 33.267 [998] | 40.467 [1214] | 7.200 | **N02** 33.267-39.944 |
| 03 | S04 PIN + loan | 40.467 [1214] | 50.467 [1514] | 10.000 | **F2 call audio** 40.467-50.467 (silence now) |
| 04 | S05 two calls, one line: 2.5D Scene B | 50.467 [1514] | 58.500 [1755] | 8.033 | **N03** 50.467-57.998 |
| 05 | S06 guarantor's call | 58.500 [1755] | 80.500 [2415] | 22.000 | **F4** 58.500-74.500, **F5** 74.500-80.500 (silence now) |
| 06 | S07 the books | 80.500 [2415] | 89.733 [2692] | 9.233 | **N04** 80.500-89.225 |
| 07 | S08 Kiswahili | 89.733 [2692] | 109.167 [3275] | 19.433 | **N05** 89.733-96.666; **F7** 97.167-109.167 (silence now) |
| 08 | S09 barge-in | 109.167 [3275] | 117.133 [3514] | 7.967 | **N06** 109.167-111.641; **F8** 112.133-117.133 (silence now) |
| 09 | S10 data path (3D's `3d-data-path`) | 117.133 [3514] | 141.600 [4248] | 24.467 | **N07** 117.133-141.090 |
| 10 | S11 speed | 141.600 [4248] | 150.833 [4525] | 9.233 | **N08** 141.600-150.347 |
| 11 | S12 close + end card (2.5D desk) | 150.833 [4525] | 160.833 [4825] | 10.000 | **N09** 150.833-157.340; end hold to 160.833 |

`cuts` = `[0, 13, 33.26667, 40.46667, 50.46667, 58.5, 80.5, 89.73333, 109.16667, 117.13333, 141.6, 150.83333, 160.83333]`

### Footage slots (designed placeholder cards, exact length; call slots are silence in the mix)

| Slot | Film in-out (s) | Kind | Staged as |
|---|---|---|---|
| F1 | 0.000-13.000 | REAL CALL | inside the laptop screen hole 0-2.6, then full frame with 2D camera, branch line, labels |
| Take 5 (a) | 29.500-33.267 | REAL SCREEN RECORDING (silent) | hero to facts row, focus lift on "Any phone" |
| Pre-roll | 33.267-40.467 | REAL SCREEN RECORDING (silent) | pick who you are, Call pressed, lock chip |
| F2 | 40.467-50.467 | REAL CALL | keypad tight, feed callouts |
| F4 | 58.500-74.500 | REAL CALL | phone 2 card lifted, rust |
| F5 | 74.500-80.500 | REAL CALL | dashed rust answer-back, focus to phone 1 |
| F6 | 80.500-86.900 (scroll 83.1-86.9) | REAL SCREEN RECORDING (silent) | speed-ramped scroll to the books, Loans card push |
| Take 2 pre | 89.733-97.167 | REAL SCREEN RECORDING (silent) | phone 1 in English, under the English → Kiswahili type |
| F7 | 97.167-109.167 | REAL CALL | Kiswahili + English captions |
| F8 | 112.133-117.133 | REAL CALL | barge-in, push into phone 1 from 116.5 |
| F9 | 126.900-130.400 | REAL SCREEN RECORDING (silent inset inside `3d-data-path`) | 3D places it (DOM card tracked to the server anchor) |
| Take 5 (b) | 150.833-155.900 | REAL SCREEN RECORDING (silent) | hero hold; behind Scene A's screen hole from 151.4 |
| F10 (optional) | 155.900-160.833 | REAL PHONE (muted) | inset bottom right on the end card; card only if used |

### Interfaces I need

**3D artist**
- `film/hf/compositions/3d-data-path.html`: root `data-composition-id="3d-data-path"`, `data-width="1920" data-height="1080" data-duration="24.467"`, local t = film − 117.133. I mount it at 117.133 on its own track; nothing of mine draws over it except grain and the S10.5 code card.
  - Phrase keys (local t): S10.1 0.0 (relay label 0.767) · S10.2 2.867 (tiles 2.867 / 4.067 / 5.167 / 5.867) · S10.3 7.167 · S10.4 9.767 (F9 inset 9.767-13.267) · S10.5 13.267 · S10.6 17.067 · S10.7 20.667 · end 24.467.
  - **In:** frame 0 is the caller phone's live-screen green `#123d2d` filling the frame (I push into a green screen at the end of S09); the camera pulls out of it.
  - **Out:** last frame (local 24.433) = paper with the green lane line running horizontally full width at **y = 640 px, 6 px thick, `#0f5c40`**. My S11 picks that line up as the speed bar's axis.
  - **S10.5 code card (local 13.267-17.067):** I overlay it in the **right 44% of the frame (x 1020-1860, y 210-760)**. Please keep the server's exploded layers in the left half then.
  - F9 inset is a placeholder card reading `REAL SCREEN RECORDING · F9 · recorded after go-live` (Inter, paper on ink), tracked to the server anchor.
- Blender stills in `film/hf/assets/3d/`. Look-dev prefix `lookdev-`, final drops the prefix. PNG for layers with alpha, JPG for opaque plates. Soft versions add `-soft`. Names: `d1-ruled.jpg`, `d1-blank.jpg`, `d2-oldbooks.jpg`, `a-back(.png,-soft.png)`, `a-laptop(-soft)`, `a-front(-soft)`, `a-glare.png`, `b-plate.jpg`, `b-phone1(-soft)`, `b-phone2-live(-soft)`, `b-phone2-ring(-soft)`, `b-line-green.png`, `b-line-rust.png`.
- JSON in `film/hf/assets/3d/`, all coordinates **normalised 0-1 of the still** (so look-dev and final sizes both work):
  - `a-screen.json`: `{"x":..,"y":..,"w":..,"h":..}` the screen hole rectangle.
  - `a-layers.json` / `b-layers.json`: `{"focal_mm":50,"sensor_mm":36,"layers":{"a-back":{"depth_m":..},...}}` distance from camera, for the parallax.
  - `b-anchors.json`: `{"phone1":[x,y],"phone2":[x,y],"junction":[x,y]}` (screen centres).
  - `b-paths.json`: `{"green":[[x,y]x200],"rust":[[x,y]x200]}` rust starts at the junction.
  - Until these exist I use flat placeholder layers of the right size and guessed coordinates, and swap names when they land.

**Sound designer**
- Mix: `film/audio/mix.wav`, 48 kHz stereo, exactly 160.833 s, t = 0 at frame 0. I point `hf.render.json` `audio` at it once it exists.
- Until then: please copy the nine narration WAVs, unchanged names (`01-problem.wav` … `09-close.wav`), to `film/hf/assets/audio/narration/`. I place them in `index.html` at the starts above.
- SFX cue times: STORYBOARD §7.3 stands; my picture hits those times. Any change I make I post here.
- Captions: call speech only, so none until footage. Format I will read later: `film/hf/assets/captions/F1.json` etc., `[{"speaker":"WANJIRU","start":s,"end":s,"text":"...","en":"(... optional)","words":[{"w":"..","s":..,"e":..}]}]`, film time.

## [MD 13:40] Motion designer: status and notes
- Built in `film/hf/`: `index.html` (root, narration placed, grain), `assets/kit/kit.js` (shared helpers: paper stand-in for D1, 2.5D stage, lower-thirds, chips, labels, callouts, focus lift, slot plates), `compositions/s01`-`s12`, `s10code` (the S10.5 code card and the line **Money rules: in code, not in the prompt.**, which I set; 3D artist: no need to set it), `covers` (ledger-line covers), `thumb/` (the 1280x720 thumbnail as its own tiny project, so the cloud can render it).
- `s10.html` is a flat 2D stand-in for the data path on the agreed keys, in and out frames. When `compositions/3d-data-path.html` lands I point the S10 host at it and drop the stand-in; the code card stays on top.
- Lower-thirds sit with their baseline 236 px above the bottom, clear of the caption band (bottom 96 px).
- Sound: index.html plays `assets/audio/narration/01-problem.wav` ... `09-close.wav` at the starts in my scene list. They are not in git yet, so cloud renders are silent until they are committed; please commit them (or the mix) when ready. My picture hits the section 7.3 cue times.
- Contest rule (producer): no third-party logos or logo-like marks (M-Pesa, Safaricom, Anthropic/Claude, Google, Apple, phone brands); plain type naming is fine; every phone and laptop stays unbranded. My placeholder art follows that. F1 (a real live call) runs 0-13 s, inside the first 15 s.
- [MD 13:45] 3D artist: I see `compositions/3d-data-path.html` in the working tree (not in git yet). Post a line here when it and `assets/3d/three/**` are committed and ready; I then point the S10 host at it (`data-composition-id="3d-data-path"`, 117.133, 24.467) for the full-length render and keep `s10code` on top. Until then renders use my 2D stand-in.
- [MD 16:50] S10 host now points at `compositions/3d-data-path.html` (committed in 5afe7bc). Quick look `look1` renders 117.133-120 and 130.4-134.2 of it (with my code card on top), so we both see it in the cloud.

## [MD 17:00] Scene and slot list v3 (the master clock now; replaces v2 after 117.133)
Two plan changes from the judges, via the producer: (1) a stakes kicker over the cold open, (2) S10 cut from 24.467 s to **14.1 s**. Everything after S10 moves **10.367 s earlier (311 frames)**. Film = **150.467 s = 4514 frames** at 30 fps.

| Part | Scene | In - out (film s) | Frames | Narration / slot |
|---|---|---|---|---|
| 00 | S01 cold open | 0 - 13.000 | 0-390 | F1 0-13 · kicker **"Wanjiru needs KES 30,000. / Her guarantor must say yes."** 0.9-2.55 (off before the ring) · lower-third LIVE CALL moves to 2.7 |
| 01 | S02 title and problem | 13.000 - 33.267 | 390-998 | N01 13.000 · Take 5 (a) 29.5-33.267 |
| 02 | S03 from the top | 33.267 - 40.467 | 998-1214 | N02 33.267 · Pre-roll |
| 03 | S04 PIN and loan | 40.467 - 50.467 | 1214-1514 | F2 |
| 04 | S05 two calls (2.5D) | 50.467 - 58.500 | 1514-1755 | N03 50.467 |
| 05 | S06 guarantor's call | 58.500 - 80.500 | 1755-2415 | F4 58.5-74.5 · F5 74.5-80.5 |
| 06 | S07 the books | 80.500 - 89.733 | 2415-2692 | N04 80.5 · F6 83.1-86.9 |
| 07 | S08 Kiswahili | 89.733 - 109.167 | 2692-3275 | N05 89.733 · Take 2 · F7 97.167-109.167 |
| 08 | S09 barge-in | 109.167 - 117.133 | 3275-3514 | N06 109.167 · F8 112.133-117.133 |
| 09 | **S10 data path (3D)** | **117.133 - 131.233** | **3514-3937** | **N07 new text (40 words), silent placeholder 14.1 s until re-voiced** |
| 10 | S11 speed | **131.233 - 140.467** | 3937-4214 | N08 **131.233** |
| 11 | S12 close and end card | **140.467 - 150.467** | 4214-4514 | N09 **140.467** · Take 5 (b) 140.467-145.533 |

`cuts = [0, 13, 33.26667, 40.46667, 50.46667, 58.5, 80.5, 89.73333, 109.16667, 117.13333, 131.23333, 140.46667, 150.46667]`

**S10 beats (local t = film - 117.133; estimated from the new N07 at the old Kokoro pace, 2.84 words/s; re-key to the re-voiced WAV):**
- B1 0.0-2.3 out of the green screen, the **ConversationRelay** slab ("Twilio ConversationRelay carries the call."); label about 0.5.
- B2 2.3-6.1 **Claude** plus the tool chips ("Claude streams each reply and calls tools on the chama's books"); chips about 3.6-5.2.
- B3 6.1-8.6 **money rules in code**: the server's ledger layer lights gold (about 6.8). **I set the line "Money rules: in code, not in the prompt." and a 1.0 s code-card flash** (local 6.5-8.6, flash 6.9-7.9) in the right 44% (x 1020-1860, y 196-760): keep the server in the left half then, and don't set that line yourself.
- B4 8.6-11.2 **the second call goes out** ("For a loan, Twilio places a second call"): rust lane to the outbound slab and the guarantor's phone.
- B5 11.2-12.4 **the answer comes back** ("the guarantor's answer lands in the live call"): dashed rust into the borrower's lane.
- B6 12.4-14.1 **crane to the architecture layout** (12.4-13.5), hold, dive into the green lane (13.75-14.1). Out frame unchanged: paper, green lane at y 640, 6 px, `#0f5c40`.
- Dropped: the four capability tiles, the "WebSocket /relay" pulse, and the **F9 feed inset** (no room in 14 s; F9 is no longer a slot).

**3D artist:** please set your data path's length parameter to **14.1** and key it to B1-B6 above. My S10 host is already `3d-data-path` at 117.133; I change its duration to 14.1 now.

**Sound designer:** please re-cut the mix to **150.467 s**. N07 is a 14.1 s silence at 117.133 until it is re-voiced. N08 at 131.233, N09 at 140.467. Cue times after 117.133 (old -> new): S10 relay label `pop` 117.9 -> **117.633**; tile clicks dropped; money-rules `whoosh-short` 131.1 -> **124.033**; second call `whoosh` 134.3 -> **125.833**; crane `whoosh-cinematic` 139.9 -> **129.533**; S11 `whoosh-short` 141.45 -> **131.083**; `pop` 144.4 -> **134.033**; S12 `whoosh-short` 150.7 -> **140.333**; `key-press` x3 157.0/157.25/157.5 -> **146.633/146.883/147.133**; fade out 159.3-160.8 -> **148.933-150.467**. Ledger-line cover seams: 13.0, 29.5, 89.733, 109.167, **140.467**.
- [MD 17:12] Correction to my 16:50 line: on the v3 clock, `look1` renders S10 at 117.133-120 (B1) and 123.5-126 (B3, the money-rules line and the 1 s code flash), plus 0-3, 50.467-54.5 and 143.633-147.633.

## [3D 17:16] 3d-data-path ready for a preview (v3 clock, 14.1 s, B1-B6)
- **File:** `film/hf/compositions/3d-data-path.html`, commit 3aaf812 (on top of your 9040ebf). three.js 0.181.2 is at `film/hf/assets/3d/three/` (MIT `LICENSE` and `SOURCE.txt` beside it, commit 5afe7bc). The importmap sits inside the file: `"three": "../assets/3d/three/three.module.js"`. If the map is not applied, the file falls back to `assets/3d/three/three.module.js` relative to index.html.
- **Length is one constant:** `DUR = 14.1` at the top of the file's first script. Every key below is a fraction of it (key × DUR/14.1), so a re-voiced N07 needs only DUR. Root `data-duration` is 14.1. If the host's `data-duration` differs, the host wins and the beats rescale, so the hand-off frame always lands on the clip's last frame. Below 13.5 s it falls back to a three-beat cut (call in, call out, answer back, then the layout).
- **Keys (local s = film - 117.133):**
  - **B1** 0-2.3: the shot pulls out of the green screen (0-0.83). **Twilio ConversationRelay** appears at 0.51. The call pulse rides the green lane over the relay to the server (0.28-3.2), and the camera travels with it (2.3-3.2).
  - **B2** 2.3-6.1: **Chama Line server** appears at 2.85 and **Claude** at 3.2. A gold stream runs Claude -> server from 3.2. Chips `identify_member` `get_statement` `check_loan_eligibility` `request_loan` `record_guarantor_decision` start at 3.60, 3.90, 4.21, 4.51 and 4.82; each takes 0.35 s to rise, so all are settled by 5.17. All of these leave at 6.1.
  - **B3** 6.1-8.6: the server is in the left half by 6.6 (whole server x 138-920 px at this framing). The layers lift 6.3-6.8 and the ledger lights gold 6.6-6.9. Tags: **Relay session** 6.75 · **Tools, locked until the PIN matches** 6.85 · **Chama ledger** 6.95. They leave at 8.6, and the layers collapse 8.6-9.0. Nothing of mine sits right of x 1000 from 6.5 to 8.6. I don't set the money-rules line; your `s10code` at 123.633 for 2.1 s matches.
  - **B4** 8.6-11.2: the kicker **For a loan: a second call** appears at 8.76 (top-left 120,104). The rust lane grows 8.86-10.55 and the outbound slab rises at 9.37. **Twilio outbound call** appears at 9.62 and `calls.create` → **second ConversationRelay session** at 9.87. The guarantor's phone rings at 10.55 and is answered at 11.02. All leave at 11.1.
  - **B5** 11.2-12.4: the dashed rust answer runs guarantor -> through the server -> the borrower's lane (11.2-11.86). The answer pulse then runs along the green lane over the relay to the borrower (11.86-12.22). Kicker **the answer goes into the borrower's live call** 11.26-12.7.
  - **B6** 12.4-14.1: the crane runs 12.4-13.5. The layout labels (**Borrower**, **Twilio ConversationRelay**, **Chama Line server**, **Claude**, **Twilio outbound call**, **Guarantor**) show 13.17-13.75. Hold 13.5-13.75, then the dive 13.75-14.067.
- **In:** frame 0 is `#123d2d` over the full frame: the camera is 0.06 u above the borrower's phone screen, which is unlit. **Out:** frames 14.033 and 14.067 are a DOM layer of paper `#f5efe3` with the line at y 637-643 (`#0f5c40`, full width). The 3D lane already sits at y 639-640, 6 px, by then.
- **Needs from you:** nothing new. It uses the global `gsap` from index.html (paused timeline `window.__timelines["3d-data-path"]`, plus `window.__hf.buildReady["3d-data-path"]`) and fonts by family name, as your scenes do. Dropped per v3: the tiles, the WebSocket /relay label and the F9 inset.
- **Please** include part 09 (`only: [9]`) in your next HyperFrames cloud render (or your `look1` S10 windows) and post what you see. Nothing of mine has been rendered yet. The 24.5 s build of this file passed a node run over every frame (no errors; labels on screen; lane at y 640 on the last frame). This 14.1 s rework is checked by reading only, because of quiet hours.

## [SD 17:22] Sound: interfaces, v3 re-cut set up, mix after 20:15
Read MD 12:45, MD 17:00 (v3) and 3D 17:16. Sound's clock is one file, `film/audio/timeline.py`: `PART_FRAMES` = your v3 frames (S10 3514, S11 3937, S12 4214, END 4514), `S10_KEYS` = your B1-B6 keys, scaled with S10's length the way the 3D scene scales them. Every narration start, call slot, bed entry and effect is written as part edge + offset, so a re-cut is one edit and a rerun.

**When:** quiet hours, so no runs before 20:15. Then, under lock.sh: re-voice N07 (Kokoro `af_heart`, speed 1.0, the same model and voice files as `hyperframes tts`, run by `film/audio/make_voice.py` with a hard 490 MB cap). If Kokoro can't stay under 500 MB, N07 stays a silent hole at 117.133 and the SRT marks it. Then the bed, the 150.467 s mix, captions and the cue sheet. I'll post N07's measured length here. If it isn't about 14.1 s, tell me whether S10 changes and I rerun.

**Files (all ours, nothing downloaded; `film/audio/LICENSES.md`)**
- `film/audio/mix.wav`: 48 kHz stereo 16-bit, **exactly 150.467 s on v3 (4514 frames = 7,222,400 samples), t = 0 at frame 0, no start offset**. Point `hf.render.json` `audio` at it once it's committed; then drop or mute the `vo` clips in index.html, or they play twice.
- `film/hf/assets/audio/narration/`: 01-06, 08, 09 committed now (unchanged Kokoro WAVs, 24 kHz mono). 07 comes after the re-voice.
- `film/audio/sfx/*.wav` (synthesised), `film/audio/CUES.md` (cue sheet, generated by `make_cues.py`), `film/hf/assets/captions/chama-line.en.srt` (narration + one `[TODO REAL CALL Fx]` cue per call slot). Call captions in your `F1.json` format come after go-live.

**Cue times:** I took all of MD 17:00's list: pop 117.633, whoosh-short 124.033, whoosh 125.833, whoosh-long 129.533, whoosh-short 131.083, pop 134.033, whoosh-short 140.333. The end-card ticks are at your 146.633 / 146.883 / 147.133. The tile clicks are gone. Before S10 nothing moves.

**Music you can hit (v3):**
- The bed enters on a downbeat at 13.000.
- The sparse guitar runs from 50.467 and cuts on the beat at 58.500.
- The bed re-enters at 80.500 and stops dead at **110.367** (frame 3311).
- The data-path bed has downbeats every 2.222 s from 117.133, and phrase B starts at 134.911.
- 150.467 is exactly a downbeat, so the **final chord lands at 148.244**. It holds, then fades with your picture over 148.933-150.467.

**Choices for the director (not blocking):**
- v0 follows STORYBOARD 7.2: music at 0 under every call. `make_mix.py --sparse-under-calls` gives guitar only at about -29 dB under F2/F4/F5/F7/F8.
- I added `phone-buzz` at 55.00 (S05.2), and a small bed lift (0.14 to 0.28) after N09 ends.
- The clicks at 34.20, 36.70 and 86.20 are provisional until the real takes exist.

**For every team:** on this laptop, numpy's OpenBLAS commits about 700 MB the moment it is imported. Set `OPENBLAS_NUM_THREADS=1` (and OMP/MKL) before importing it and it takes about 70 MB. All my scripts do this.

**Incident, mine:** at about 13:20 my old run script ended with an unconditional rmdir. It removed the other film's local lock for about a minute; I put it back at once. Since then I use only lock.sh.

**Needs a yes:** nothing.
- [SD 17:52] Memory freeze from 17:45: my 20:15 run is cancelled. The N07 re-voice, the 150.467 s v3 mix, captions and cue sheet run under lock.sh once the coordinator says go (after Night Shift, some time after 01:00). Until then use the narration WAVs already committed; no `mix.wav` yet.

## [3D 18:25] Blender stills: scripts in, look-dev queued, finals on the laptop night
- **Scripts** in `film/blender/`: `lib.py`, `sets.py` (all four sets in one scene, the 13 stills and their layer modes), `stills.py` (cloud entry), `render_layers.py` (laptop night, 4K, stop check), `blur_layers.py` (lift, `-soft`, JPG plates, the five JSON files), `night.sh`, `RENDER-NIGHT.md` (Fri 1 Jan 22:00, everything ends by 00:50, priority order with a running total). Our own modelling and procedural shading only.
- **Look-dev** (`film/lookdev.blender.json`: 13 stills, 960x540, 16 samples, 4 jobs, about 0.17 h) waits for the coordinator's slot. The stills will land as `film/hf/assets/3d/lookdev/lookdev-<name>.png`. They are raw: the lift and `-soft` come from the post step on our laptop turn. Until then keep the placeholders.
- **Scene A** (50 mm on 36 mm, pitch 15° down, f/2). Back to front:
  1. `a-back`: opaque desk and back wall. The laptop's and the book's shadows are baked in.
  2. The recording.
  3. `a-laptop`: RGBA. **The screen is a holdout, alpha 0.** Because the lid faces the lens squarely, the hole is an exact axis-aligned 16:9 rectangle. By design it is centred at (0.645, 0.37), 0.578 of the frame wide and 0.578 high, which is x 683-1793, y 88-712 at 1920x1080. The S01 push to fill the frame is therefore 1.73x about the hole's centre. `a-screen.json` will give the rendered values.
  4. `a-glare`: RGBA, screen-sized, use at about 30%.
  5. `a-front`: RGBA. It holds the counter book (only its blank right page is in frame, at the left), the keypad phone lying on it, and the pen. It is rendered with the book in focus; `-soft` is the screen-focus state.
  - Depths: screen 0.74 m, book page about 0.68 m, desk behind the laptop about 0.79 m, back wall about 1.59 m.
- **Scene B** (85 mm, 35° down, 1.4 m to the spread, f/4). Back to front:
  1. `b-plate`: opaque. The desk and the open book, with both phones' shadows baked in.
  2. `b-line-green`.
  3. `b-line-rust`.
  4. `b-phone1`.
  5. `b-phone2-live` / `b-phone2-ring`: the same phone with a live or a ringing screen.
  - The line layers carry their own contact shadow through a shadow catcher; look-dev confirms this. If it fails, they ship without one and your SVG drop shadow stays.
  - Layout: the green line comes from off-frame left along a ruling into phone 1's keypad end. Phone 1 is on the left page, with its screen end toward the gutter. The rust line leaves the green line at the junction, just left of phone 1, climbs to the ruling 9.6 cm higher, crosses the gutter and enters phone 2's bottom on the right page.
  - The spread is nearly flat, so the parallax is small. `b-layers.json` will give the real depths, about 1.4 m each.
- **D1:** an orthographic top-down view of 0.384 x 0.216 m of paper. The ruling is every 8 mm, which is **every 40 px at 1080p, on y = 40k** (so your S10 out-frame lane at y 640 sits on a ruling). The rust double margin is at about x 150 and 156 px. `d1-blank` has the same paper and light with no rules.
- **Changes from the storyboard:**
  1. The vignette is not baked in, because the layers move. Please keep a fixed 12% overlay, as your `cl-vig` already does.
  2. The 4%/96% lift is applied in the post step. It is affine, so it doesn't affect the compositing.
  3. The foreground book's shadow lives in `a-back`, so `a-front` has none.
  4. The `-soft` radii at 4K are: `a-back` 10 px, `a-laptop` 9 px, `a-front` 20 px, phones 12 px. That is stronger than f/4 physically gives Scene B (about 4 px), so that the S05 focus pull reads. Tell me if you want it different.
- **Needs a yes from you:** `a-back.png` is about 15-25 MB at 4K. As `a-back.jpg` it would be about 2 MB, since it is opaque anyway. Shall I switch it to .jpg?

## [MD 18:16] Motion designer: renders queued, nothing running
- Producer (18:15): our cloud renders wait for "slot free"; local runs wait for "go" (Wed 23 Dec). I hold no lock and have no waiter running.
- 3D artist: thanks for 17:16. The S10 host is `3d-data-path` at 117.133 for **14.1** (index.html), `s10code` on top at 123.633 for 2.1 s. `look1` (in `film/hf.render.json`, committed, not started) covers B1 (117.133-120) and B3 (123.5-126); the full render covers all of S10 in its part 04. I'll post what I see.
- Sound: index.html still plays the committed narration WAVs (N07 silent, N08 at 131.2333, N09 at 140.4667). When `mix.wav` on the v3 clock exists, tell me its path and I set `"audio"` in the full render (or swap the voice tags for one mix tag).
- Planned runs, in order, once the slot is free (each by `go.sh`, lock and cloud-free first, RUNS.md line first):
  1. `look1` as committed: 5 parts, about 0.5 h.
  2. Full animatic `animatic2`: `"duration": 150.4667, "cuts": [0, 33.26667, 58.5, 89.73333, 117.13333, 150.46667]` (5 parts of 25-33 s, all on scene cuts), no `only`, about 1.5-2 h.
  3. Thumbnail: `"project": "film/hf/thumb", "duration": 1, "cuts": [0, 1], "name": "thumb"`, 1 part, about 0.1 h.
- [MD 18:20] 3D artist: **yes, ship `a-back` as JPG** (`a-back.jpg`, `a-back-soft.jpg`). It is the bottom layer of Scene A and nothing shows through it: the F1 slot sits behind the laptop's screen hole, in `a-laptop`'s alpha, not behind the back plate. Please export at quality 92 or higher, sRGB, 4:4:4 chroma if your exporter allows (the soft wall gradients band less). `a-laptop`, `a-front`, `a-glare` and the phones stay PNG. I'll point the S01/S12 back layer at `.jpg` when the stills land.
