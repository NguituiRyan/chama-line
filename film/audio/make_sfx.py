"""Chama Line sound effects, all synthesised here (numpy + scipy), seeded.

No library files: these replace the Pixabay-licensed HyperFrames bundle the storyboard
mentions, so every sound in the film is ours.

Writes film/audio/sfx/*.wav (48 kHz, 16-bit; whooshes stereo, the rest mono), peak -1 dBFS:
  pen-tick-a/b/c   a ballpoint tick on ledger paper (the plan's key-press hits)
  ui-click-a/b     a soft UI click (the plan's click-soft, on real clicks)
  pop-a/b          a soft rounded pop (chips and type landing)
  whoosh-short-a/b 0.45 s air sweep with paper grain (ledger-line covers)
  whoosh           0.8 s sweep (zoom-through, wider covers)
  whoosh-long      1.3 s sweep with a low swell (the plan's whoosh-cinematic)
  title-thump      the film's one impact: a soft low felt hit with a paper slap
  phone-buzz       a phone vibrating on a desk, two pulses (the 3D phone 2 in S05.2)
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")  # one BLAS thread: by default OpenBLAS commits ~700 MB at import

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from dsp import SR, eq, hpf, lpf, bpf, write_wav, pan  # noqa: E402

SEED = 20261222
OUT = Path(__file__).parent / "sfx"


def norm(y, peak_db=-1.0):
    return y / (np.max(np.abs(y)) + 1e-12) * 10 ** (peak_db / 20)


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def fade(y, fi=0.001, fo=0.01):
    a, b = int(fi * SR), int(fo * SR)
    y = y.copy()
    if a:
        y[:a] *= np.linspace(0, 1, a)[(slice(None),) + (None,) * (y.ndim - 1)]
    if b:
        y[-b:] *= np.linspace(1, 0, b)[(slice(None),) + (None,) * (y.ndim - 1)]
    return y


def pen_tick(rng, pitch=1.0):
    t = t_axis(0.09)
    click = hpf(rng.standard_normal(len(t)), 2500) * np.exp(-t / 0.0011)
    body = np.sin(2 * np.pi * 1750 * pitch * t) * np.exp(-t / 0.012) * 0.45
    body += np.sin(2 * np.pi * 3900 * pitch * t) * np.exp(-t / 0.005) * 0.2
    scratch = bpf(rng.standard_normal(len(t)), 1800, 7000) * np.exp(-t / 0.02) * 0.12
    y = click + body + scratch
    y = eq(y, "peak", 220, 1.0, 3.0)
    return fade(norm(y), 0.0003, 0.02)


def ui_click(rng, pitch=1.0):
    t = t_axis(0.07)
    y = np.sin(2 * np.pi * 2300 * pitch * t) * np.exp(-t / 0.0025)
    y += 0.6 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.009)
    y += 0.25 * hpf(rng.standard_normal(len(t)), 3000) * np.exp(-t / 0.0007)
    y = lpf(y, 9000)
    return fade(norm(y), 0.0003, 0.015)


def pop(rng, f_hi=950, f_lo=330):
    t = t_axis(0.12)
    f = f_lo + (f_hi - f_lo) * np.exp(-t / 0.012)
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(1, t / 0.0015) * np.exp(-t / 0.035)
    y = np.sin(ph) * env
    y += 0.08 * lpf(rng.standard_normal(len(t)), 4000) * np.exp(-t / 0.003)
    return fade(norm(y), 0.0, 0.02)


def whoosh(rng, dur, f0, f1, peak_at=0.68, grain=0.0, sub=0.0, pan_from=-0.6, pan_to=0.6):
    t = t_axis(dur)
    n = len(t)
    x = rng.standard_normal(n)
    # sweep a band-pass by processing short overlapping blocks with a moving centre
    out = np.zeros(n)
    hop, blk = 512, 2048
    win = np.hanning(blk)
    for s in range(0, n - blk, hop):
        pos = (s + blk / 2) / n
        fc = f0 * (f1 / f0) ** (pos ** 0.8)
        seg = bpf(x[s:s + blk], max(60, fc / 1.8), min(20000, fc * 1.8), 1)
        out[s:s + blk] += seg * win
    out /= (blk / hop) * 0.5
    u = t / dur
    env = np.where(u < peak_at, (u / peak_at) ** 2.2, ((1 - u) / (1 - peak_at)) ** 1.6)
    y = out * env
    if grain:  # paper grain: sparse soft crackles following the envelope
        imp = (rng.random(n) < 0.004) * rng.standard_normal(n)
        y += grain * bpf(imp, 1500, 6000) * env * 4
    if sub:
        f = 62 - 18 * u
        y += sub * np.sin(2 * np.pi * np.cumsum(f) / SR) * env ** 1.5
    y = norm(y)
    p = pan_from + (pan_to - pan_from) * np.clip((u - 0.1) / 0.8, 0, 1)
    th = (p + 1) * np.pi / 4
    st = np.stack([y * np.cos(th), y * np.sin(th)], axis=1) * np.sqrt(2)
    return fade(norm(st), 0.002, 0.03)


def title_thump(rng):
    t = t_axis(1.1)
    f = 44 + 34 * np.exp(-t / 0.05)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.003) * np.exp(-t / 0.32)
    felt = lpf(rng.standard_normal(len(t)), 900) * np.exp(-t / 0.012) * 0.5
    slap = bpf(rng.standard_normal(len(t)), 1200, 5000) * np.exp(-t / 0.009) * 0.18
    y = y + felt + slap
    y = eq(y, "peak", 120, 1.0, 2.0)
    return fade(norm(y), 0.0005, 0.2)


def phone_buzz(rng):
    """Vibration motor (about 160 Hz, jittered) rattling a phone on a wooden desk."""
    t = t_axis(1.05)
    gate = ((t > 0.0) & (t < 0.38)) | ((t > 0.56) & (t < 0.94))
    ramp = np.convolve(gate.astype(float), np.ones(int(0.025 * SR)) / int(0.025 * SR), "same")
    f = 158 + 6 * np.sin(2 * np.pi * 3.1 * t) + 2 * rng.standard_normal(len(t)).cumsum() / np.sqrt(len(t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    motor = np.tanh(3.0 * np.sin(ph)) * 0.6 + 0.25 * np.sin(2 * ph)
    rattle = bpf(rng.standard_normal(len(t)), 900, 3200) * (0.5 + 0.5 * np.sin(ph)) ** 6 * 0.5
    y = (motor + rattle) * ramp
    y = eq(y, "peak", 320, 1.2, 4.0)  # the desk's wood resonance
    y = lpf(y, 5000)
    return fade(norm(y), 0.001, 0.03)


def main():
    OUT.mkdir(exist_ok=True)
    rng = np.random.default_rng(SEED)
    files = {}
    for i, p in enumerate([1.0, 0.93, 1.07]):
        files["pen-tick-%s" % "abc"[i]] = pen_tick(rng, p)
    for i, p in enumerate([1.0, 0.9]):
        files["ui-click-%s" % "ab"[i]] = ui_click(rng, p)
    files["pop-a"] = pop(rng, 950, 330)
    files["pop-b"] = pop(rng, 1100, 380)
    files["whoosh-short-a"] = whoosh(rng, 0.45, 500, 3800, 0.66, grain=0.35, pan_from=-0.5, pan_to=0.5)
    files["whoosh-short-b"] = whoosh(rng, 0.45, 450, 3400, 0.7, grain=0.35, pan_from=-0.45, pan_to=0.55)
    files["whoosh"] = whoosh(rng, 0.8, 300, 2600, 0.68, grain=0.2, pan_from=-0.4, pan_to=0.4)
    files["whoosh-long"] = whoosh(rng, 1.3, 180, 2200, 0.72, grain=0.1, sub=0.5, pan_from=-0.3, pan_to=0.3)
    files["title-thump"] = title_thump(rng)
    files["phone-buzz"] = phone_buzz(rng)
    for name, y in files.items():
        write_wav(OUT / (name + ".wav"), y)
        print("%-16s %.2f s %s" % (name, len(y) / SR, "stereo" if y.ndim == 2 else "mono"))


if __name__ == "__main__":
    main()
