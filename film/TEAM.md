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
