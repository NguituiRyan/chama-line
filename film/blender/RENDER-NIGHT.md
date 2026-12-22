# Laptop night: the 13 Blender stills for the Chama Line film

**When:** Fri 1 Jan 2027, 22:00 to the **hard stop at 00:50**. Another film's render starts at 01:00.
**What:** the 13 final stills at 3840 x 2160 from `film/blender/` (STORYBOARD §4.4). Cycles on the CPU only. No EEVEE and no animation tonight.
**Who:** anyone. The whole night is one command, and it stops itself.

## 1. Before 22:00 (5 min)

1. Plug in the charger. Close Chrome, HyperFrames previews and anything else heavy. You want at least 4 GB of free memory.
2. Open Git Bash in `C:/Users/phant/Desktop/hackathons-jan/film-studio/chama-film` on branch `film`, then run `git pull --rebase`.
3. Check the local lock: `bash ../lock.sh who` should print `free`. The script takes `chama-3d` itself and waits if someone else holds it.
4. Check that Blender is at `C:/Program Files/Blender Foundation/Blender 5.0/blender.exe`. If it lives elsewhere, set `export BLENDER="<path to blender.exe>"`.

## 2. 22:00: start

```bash
bash film/blender/night.sh
```

The script does five things:

1. **Takes the lock.** It holds `lock.sh take chama-3d` for the whole night and drops it at the end, even after an error.
2. **Renders the stills in the priority order below.** It runs `blender -b --factory-startup -P film/blender/render_layers.py -- --stop 00:42`. Each still is written to `film/blender/out/<name>.png` as 16-bit, plus `<name>.anchors.json`. A log goes to `out/night-log.txt`.
3. **Checks the clock before each still** (the stop check in §4).
4. **Stops Blender at 00:44, whatever happens.** This uses `timeout`.
5. **Runs the post step** if at least 5 minutes remain before 00:50: `python film/blender/blur_layers.py final film/blender/out film/hf/assets/3d`. This writes the grade lift, the `-soft` versions, JPG plates and the five JSON files under the names in `film/TEAM.md`. Otherwise it prints the command for tomorrow.

To re-run only some stills, list them: `bash film/blender/night.sh a-back b-plate`. Stills that already exist in `out/` are skipped, so a stopped night resumes where it left off.

## 3. Settings (all in `render_layers.py`; nothing to click)

| Setting | Value |
|---|---|
| Engine | Cycles, CPU, threads auto (Ryzen 5 7530U, 12 threads) |
| Size | 3840 x 2160, 100% |
| Samples | 64, adaptive, noise threshold 0.015 |
| Denoise | OpenImageDenoise, albedo + normal passes |
| Seed | 7, not animated (the stills are reproducible) |
| Tiles | 1024 px auto-tiling (keeps memory near 1-2 GB) |
| Output | PNG 16-bit: RGBA for the layers, RGB for the plates |
| Colour | AgX, look Medium High Contrast, exposure +1.2; sun 4.0 at 5200 K, 2° angle, 32° up from the back left; window light through a 2 x 3 window; 6500 K fill |
| After the render | lift to 4% black and 96% white in `blur_layers.py`. No vignette: it lives in HyperFrames, because the layers move. |

## 4. Order, estimates, running total

**Order:** the stills the film can't do without come first.
**Estimates:** laptop minutes at 3840 x 2160 and 64 samples, from the cloud look-dev times. Each look-dev still ran about 10-20 s at 960 x 540 and 16 samples on a 4-core runner. 64x the pixel-samples at roughly the same core speed gives about 6-12 min for a plate and 2-5 min for a layer, which agrees with STORYBOARD §4.4.
**Start:** 22:05, after Blender builds the scene (about 1 min).

| # | Still | Needed for | Est. min | Running total | Ends about |
|---|---|---|---|---|---|
| 1 | `d1-ruled` | the ground of every 2D card (S02, S09, S11) | 8 | 8 | 22:13 |
| 2 | `a-back` | S01 cold open (the first frame), S12 | 10 | 18 | 22:23 |
| 3 | `a-laptop` (the screen hole) | S01, S12 | 4 | 22 | 22:27 |
| 4 | `b-plate` | S05 two calls, the thumbnail | 10 | 32 | 22:37 |
| 5 | `b-phone1` | S05, thumbnail | 3 | 35 | 22:40 |
| 6 | `b-phone2-ring` | S05, thumbnail | 3 | 38 | 22:43 |
| 7 | `b-phone2-live` | S05 | 3 | 41 | 22:46 |
| 8 | `b-line-green` | S05, thumbnail | 3 | 44 | 22:49 |
| 9 | `b-line-rust` | S05, thumbnail | 3 | 47 | 22:52 |
| 10 | `a-front` | S01 depth, S12 push into the book | 4 | 51 | 22:56 |
| 11 | `d2-oldbooks` | S02.2 (4.6 s) | 10 | 61 | 23:06 |
| 12 | `d1-blank` | the S12 end card (a CSS paper stand-in exists) | 8 | 69 | 23:14 |
| 13 | `a-glare` | the 30% glass reflection over the recording (optional) | 1 | 70 | 23:15 |
| | post step (`blur_layers.py`) | | 3 | 73 | 23:18 |

The plan leaves **1 h 30 min of slack** before the 00:42 render stop, so the night still fits if the laptop is **2.2x slower** than estimated.

## 5. The stop check

- **Before every still,** `render_layers.py` checks the clock. It renders the still only if `now + estimate x 1.15` ends before **00:42**. Otherwise it skips the still and writes it to `film/blender/out/skipped.txt`. Skipped stills go to the **January redo night**: run `bash film/blender/night.sh $(cat film/blender/out/skipped.txt)`.
- **The estimates recalibrate after every finished still** (measured / estimated). A slow laptop therefore skips sooner, and it never overruns.
- **Hard guards:**
  - Blender is stopped at **00:44**.
  - The post step runs only if 5 minutes remain before **00:50**.
  - The lock is dropped on exit.
- **Stop by hand** with Ctrl+C. Everything finished so far stays in `out/`.

## 6. The next morning (Claude or Ryan)

1. **Read the log.** `film/blender/out/night-log.txt` has one line per still with its time. `skipped.txt` lists what is left.
2. **Look at `film/hf/assets/3d/`** for the finished stills, their `-soft` versions and the JSON files. Commit them by path, never with `-A`. Leave out `film/blender/out/`, which is git-ignored.
3. **Check the size before committing.** A 4K opaque PNG is about 15-25 MB. `a-back.png` is kept as PNG because that name was agreed in TEAM.md. As a JPG it would be about 2 MB, so ask the motion designer before switching.
4. **Tell the motion designer in `film/TEAM.md`** that the finals are in, which stills were skipped, and when the redo night is.

## 7. If `night.sh` fails

Run the steps by hand, one at a time, holding the lock:

```bash
bash ../lock.sh take chama-3d
"C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" -b --factory-startup --python-exit-code 1 -P film/blender/render_layers.py -- --stop 00:42
python film/blender/blur_layers.py final film/blender/out film/hf/assets/3d
bash ../lock.sh drop chama-3d
```

Optional flags for `render_layers.py` (after `--`):

- `--samples 48`, if the first still is slow.
- `--scale 75`, which renders 2880 x 1620 as a last resort.
- Still names, to render only those.

## 8. What the scripts are

| File | What it does |
|---|---|
| `lib.py` | Helpers: rounded slabs, planes, tubes, glyphs; procedural paper, wood, plaster and screen materials; the sun, window, fill and AgX setup; layer modes (show, catch, occlude, light, matte, holdout, hide). |
| `sets.py` | The four sets (D1, D2, A, B) in one scene, the 13 stills and their layer modes, the priority order, and the anchors. |
| `stills.py` | The cloud entry: frame k renders still k. It is used for look-dev (`film/lookdev.blender.json`). |
| `render_layers.py` | The night entry: 4K, the stop check, 16-bit PNG and anchors JSON. |
| `blur_layers.py` | The post step: the grade lift, the `-soft` disc blur, JPG plates, the five interface JSON files, and the look-dev contact sheet. |
| `night.sh` | The one-command night: lock, deadlines, render, post. |

Everything is our own modelling and procedural shading. No downloaded models, textures, HDRIs or fonts. It runs from Blender factory settings, with paths relative to the repo root.
