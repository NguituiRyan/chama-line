"""Chama Line film: laptop-night renderer for the 13 final stills (see RENDER-NIGHT.md).

  blender -b --factory-startup -P film/blender/render_layers.py -- [--stop 00:50] [--samples 64] [--scale 100] [names...]

Run from the repo root. Renders the stills in sets.ORDER (priority order), Cycles on the CPU, 3840 x 2160, OIDN denoise,
fixed seed, 16-bit PNG (RGBA for layers, RGB for plates) into film/blender/out/, plus out/<name>.anchors.json.
Before each still it checks the clock: a still whose estimate would end after --stop is skipped and listed in
out/skipped.txt (the January redo night). The estimate is recalibrated from every still that finishes.
Re-running skips stills that are already in out/, so a stopped night resumes where it left off.
"""
import bpy, os, sys, json, time, datetime

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "film", "blender")
if HERE not in sys.path: sys.path.insert(0, HERE)
import lib, sets

# Laptop estimate in minutes at 3840 x 2160, 64 samples (Ryzen 5 7530U, 12 threads), before calibration.
EST = {"d1-ruled": 8, "a-back": 10, "a-laptop": 4, "b-plate": 10, "b-phone1": 3, "b-phone2-ring": 3, "b-phone2-live": 3,
       "b-line-green": 3, "b-line-rust": 3, "a-front": 4, "d2-oldbooks": 10, "d1-blank": 8, "a-glare": 1}
MARGIN = 1.15                          # a still starts only if estimate x MARGIN still ends before the stop time


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    o = {"stop": "00:50", "samples": 64, "scale": 100, "noise": 0.015, "out": os.path.join(HERE, "out"), "names": []}
    i = 0
    while i < len(a):
        k = a[i]
        if k.startswith("--"): o[k[2:]] = a[i + 1]; i += 2
        else: o["names"].append(k); i += 1
    o["samples"] = int(o["samples"]); o["scale"] = int(o["scale"]); o["noise"] = float(o["noise"])
    return o


def deadline(hhmm):
    now = datetime.datetime.now(); h, m = map(int, hhmm.split(":"))
    t = now.replace(hour=h, minute=m, second=0, microsecond=0)
    if t < now: t += datetime.timedelta(days=1)            # started 22:00 with a 00:50 stop: the stop is tomorrow
    return t


def main():
    o = args(); os.makedirs(o["out"], exist_ok=True)
    names = [n for n in sets.ORDER if not o["names"] or n in o["names"]]
    stop = deadline(o["stop"]); log = open(os.path.join(o["out"], "night-log.txt"), "a", encoding="utf-8")
    def say(msg):
        line = f"{datetime.datetime.now():%H:%M:%S} {msg}"; print(line, flush=True); log.write(line + "\n"); log.flush()
    say(f"start: {len(names)} stills, stop at {stop:%a %H:%M}, {o['samples']} samples, scale {o['scale']}%")

    sets.build_all(); sc = bpy.context.scene; r = sc.render; c = sc.cycles
    r.engine = "CYCLES"; c.device = "CPU"; r.threads_mode = "AUTO"
    r.resolution_x, r.resolution_y, r.resolution_percentage = 3840, 2160, o["scale"]
    c.samples = o["samples"]; c.use_adaptive_sampling = True; c.adaptive_threshold = o["noise"]
    c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.seed = 7; c.use_animated_seed = False
    c.use_auto_tile = True; c.tile_size = 1024                  # keeps memory down at 4K
    r.use_persistent_data = False
    im = r.image_settings; im.file_format = "PNG"; im.color_depth = "16"; im.compression = 15

    speed = 1.0; skipped = []; done = []
    for n in names:
        path = os.path.join(o["out"], n + ".png")
        if os.path.exists(path): say(f"{n}: already rendered, skipped"); continue
        est = EST[n] * speed * 60 * (o["scale"] / 100) ** 2
        left = (stop - datetime.datetime.now()).total_seconds()
        if est * MARGIN > left:
            say(f"{n}: SKIP, needs about {est / 60:.1f} min, {left / 60:.1f} min left before {o['stop']}"); skipped.append(n); continue
        sets.apply_still(sc, n)
        im.color_mode = "RGB" if sets.STILLS[n].get("opaque") else "RGBA"
        r.filepath = path; t = time.time()
        say(f"{n}: rendering, estimate {est / 60:.1f} min")
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t
        speed = (dt / 60) / (EST[n] * (o["scale"] / 100) ** 2)    # recalibrate from the last still
        json.dump(sets.anchors(sc, n), open(os.path.join(o["out"], n + ".anchors.json"), "w"), indent=1)
        say(f"{n}: done in {dt / 60:.1f} min (x{speed:.2f} of the estimate)"); done.append(n)
    with open(os.path.join(o["out"], "skipped.txt"), "w") as f: f.write("\n".join(skipped) + ("\n" if skipped else ""))
    say(f"end: {len(done)} rendered, {len(skipped)} skipped {skipped}")


main()
