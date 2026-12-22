"""Chama Line film: post step for the Blender stills. Plain Python (numpy, scipy, Pillow; OpenCV optional for 16-bit).

  final:    python film/blender/blur_layers.py final   film/blender/out          film/hf/assets/3d
  look-dev: python film/blender/blur_layers.py lookdev <folder from the cloud>  film/hf/assets/3d/lookdev

For every still it
  1. applies the look bible's black lift / white roll (display space, straight alpha: out = 0.04 + 0.92 x in; it is affine,
     so it commutes with the layer compositing done in HyperFrames). a-glare is left as it is;
  2. writes the motion designer's names (film/TEAM.md): JPG q95 4:4:4 for d1-ruled, d1-blank, d2-oldbooks, b-plate,
     PNG for the rest (a-back stays PNG as agreed), the look-dev ones with the prefix "lookdev-";
  3. makes the -soft versions with a disc blur on premultiplied RGBA (the defocused state of each focus pull);
  4. writes a-screen.json, a-layers.json, b-layers.json, b-anchors.json, b-paths.json (coordinates normalised 0-1),
     and, for look-dev, a labelled contact sheet.
The vignette is not baked in: the layers move in 2.5D, so the 12% vignette is a fixed overlay in HyperFrames.
"""
import json, os, sys, glob
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):   # numpy's OpenBLAS commits ~700 MB otherwise
    os.environ.setdefault(_v, "1")
import numpy as np
from PIL import Image, ImageDraw
from scipy.signal import fftconvolve

ORDER = ["d1-ruled", "a-back", "a-laptop", "b-plate", "b-phone1", "b-phone2-ring", "b-phone2-live", "b-line-green", "b-line-rust",
         "a-front", "d2-oldbooks", "d1-blank", "a-glare"]
JPG = {"d1-ruled", "d1-blank", "d2-oldbooks", "b-plate"}
OPAQUE = JPG | {"a-back"}
SOFT = {"a-back": 10, "a-laptop": 9, "a-front": 20, "b-phone1": 12, "b-phone2-live": 12, "b-phone2-ring": 12}   # radius, px at 3840 wide
LIFT = (0.04, 0.92)


def read(path):
    try:
        import cv2
        a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
        if a is not None:
            a = a.astype(np.float32) / (65535.0 if a.dtype == np.uint16 else 255.0)
            a = a[..., [2, 1, 0, 3]] if a.shape[2] == 4 else np.dstack([a[..., [2, 1, 0]], np.ones(a.shape[:2], np.float32)])
            return a
    except ImportError:
        pass
    return np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255.0


def lift(a):
    out = a.copy(); out[..., :3] = LIFT[0] + LIFT[1] * a[..., :3]; return out


def disc(r):
    n = int(np.ceil(r)) + 1; y, x = np.mgrid[-n:n + 1, -n:n + 1]
    k = np.clip(r + 0.5 - np.hypot(x, y), 0, 1).astype(np.float32); return k / k.sum()


def soften(a, r, opaque):
    """Disc blur on premultiplied colour; opaque plates are edge-padded so the borders do not darken."""
    k = disc(r); p = k.shape[0] // 2
    pm = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3:4]])
    pm = np.pad(pm, ((p, p), (p, p), (0, 0)), mode="edge" if opaque else "constant")
    b = np.dstack([fftconvolve(pm[..., i], k, mode="same") for i in range(4)])[p:-p, p:-p]
    al = np.clip(b[..., 3:4], 0, 1); rgb = np.where(al > 1e-4, b[..., :3] / np.maximum(al, 1e-4), 0)
    return np.dstack([np.clip(rgb, 0, 1), al])


def write(a, path, opaque):
    u8 = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    if path.endswith(".jpg"): Image.fromarray(u8[..., :3]).save(path, quality=95, subsampling=0)
    else: Image.fromarray(u8[..., :3] if opaque else u8).save(path, optimize=False, compress_level=6)


def from_track(t):
    """cloud track: {label: [px at 1920, py at 1080, depth]} -> {label: [[x, y], depth]}"""
    return {k: [[round(v[0] / 1920, 5), round(v[1] / 1080, 5)], v[2]] for k, v in t.items()}


def interfaces(anc, dst, prefix):
    j = lambda name, obj: json.dump(obj, open(os.path.join(dst, prefix + name), "w"), indent=1)
    A = anc.get("a-laptop") or anc.get("a-back")
    if A:
        xs = [A["screen_" + c][0][0] for c in ("tl", "tr", "bl", "br")]; ys = [A["screen_" + c][0][1] for c in ("tl", "tr", "bl", "br")]
        j("a-screen.json", {"x": round(min(xs), 5), "y": round(min(ys), 5), "w": round(max(xs) - min(xs), 5), "h": round(max(ys) - min(ys), 5),
                            "note": "screen hole in a-laptop (holdout, alpha 0); the real recording plays behind it; a-glare sits over it"})
        F = anc.get("a-front", A)
        j("a-layers.json", {"focal_mm": 50, "sensor_mm": 36, "order_back_to_front": ["a-back", "(recording)", "a-laptop", "a-glare", "a-front"],
                            "layers": {"a-back": {"depth_m": A["desk_c"][1], "far_m": A["wall_c"][1]}, "a-laptop": {"depth_m": A["screen_c"][1]},
                                       "a-glare": {"depth_m": A["screen_c"][1]}, "a-front": {"depth_m": F["book_c"][1]}}})
    B = anc.get("b-plate") or anc.get("b-line-green")
    if B:
        j("b-anchors.json", {"phone1": B["phone1"][0], "phone2": B["phone2"][0], "junction": B["junction"][0],
                             "note": "phone1/phone2 = screen centres; junction = where the rust line leaves the green"})
        j("b-paths.json", {k: [B[f"{k}{i:03d}"][0] for i in range(200)] for k in ("green", "rust")})
        j("b-layers.json", {"focal_mm": 85, "sensor_mm": 36,
                            "order_back_to_front": ["b-plate", "b-line-green", "b-line-rust", "b-phone1", "b-phone2-live", "b-phone2-ring"],
                            "layers": {"b-plate": {"depth_m": B["spread"][1]}, "b-line-green": {"depth_m": B["spread"][1]},
                                       "b-line-rust": {"depth_m": B["spread"][1]}, "b-phone1": {"depth_m": B["phone1"][1]},
                                       "b-phone2-live": {"depth_m": B["phone2"][1]}, "b-phone2-ring": {"depth_m": B["phone2"][1]}}})


def sheet(items, path, w=480):
    h = w * 9 // 16; cols = 4; rows = (len(items) + cols - 1) // cols
    S = Image.new("RGB", (cols * w, rows * (h + 22)), (40, 40, 40)); d = ImageDraw.Draw(S)
    yy, xx = np.mgrid[0:h, 0:w]; chk = np.where(((xx // 16) + (yy // 16)) % 2, 200, 150).astype(np.uint8)
    for i, (name, a) in enumerate(items):
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), "RGBA").resize((w, h), Image.LANCZOS)
        bg = Image.fromarray(np.dstack([chk] * 3)); bg.paste(im, (0, 0), im)
        x, y = (i % cols) * w, (i // cols) * (h + 22); S.paste(bg, (x, y)); d.text((x + 6, y + h + 4), "LOOK-DEV " + name, fill=(240, 240, 240))
    S.save(path, quality=90)


def main():
    mode, src, dst = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(dst, exist_ok=True)
    prefix = "lookdev-" if mode == "lookdev" else ""
    stills, anc = {}, {}
    if mode == "final":
        for n in ORDER:
            p = os.path.join(src, n + ".png")
            if os.path.exists(p):
                stills[n] = p
                if os.path.exists(p[:-4] + ".anchors.json"): anc[n] = json.load(open(p[:-4] + ".anchors.json"))
    else:                                         # cloud join: <scene>-000.png ... in the order of names.txt, <scene>-track.json
        names = open(os.path.join(src, "names.txt")).read().split()
        pngs = sorted(p for p in glob.glob(os.path.join(src, "*-[0-9][0-9][0-9].png")))
        tr = glob.glob(os.path.join(src, "*-track.json")); tr = json.load(open(tr[0])) if tr else {}
        for i, (n, p) in enumerate(zip(names, pngs)):
            stills[n] = p
            if str(i + 1) in tr: anc[n] = from_track(tr[str(i + 1)])
    done = []
    for n, p in stills.items():
        a = read(p); opq = n in OPAQUE
        if opq: a[..., 3] = 1.0
        g = a if n == "a-glare" else lift(a)
        ext = ".jpg" if n in JPG else ".png"
        write(g, os.path.join(dst, prefix + n + ext), opq); done.append((n, g))
        if n in SOFT:
            write(soften(g, SOFT[n] * a.shape[1] / 3840, opq), os.path.join(dst, prefix + n + "-soft" + ext), opq)
        print("wrote", prefix + n + ext, "+ soft" if n in SOFT else "", flush=True)
    interfaces(anc, dst, prefix)
    if mode == "lookdev": sheet(done, os.path.join(dst, "lookdev-sheet.jpg"))


main()
