"""Chama Line music bed: an original benga-inspired ostinato at 108 bpm.

Plan A of STORYBOARD.md section 7.1. Everything is synthesised here (numpy + scipy),
seeded, so a rerun gives the same files bit for bit.

Instruments
  guitar (lead)   Karplus-Strong plucked strings with an all-pass tuned loop, every note
                  played by two detuned voices (-3 / +4 cents, 7 ms apart, panned L/R)
  guitar (chops)  palm-muted off-beat triads, strummed string by string
  bass            Karplus-Strong thumb bass with a quiet sine under it for weight
  marimba         modal synthesis, 4 partials (1 : 3.99 : 9.2 : 16.7) plus mallet noise
  shaker          band-passed noise bursts on 16ths, accents on the off-beats
  claps           sparse, multi-burst noise claps
  room            our own short convolution reverb (RT60 about 0.5 s), built below

Form: an 8-bar loop A (D G D A D G Em-A D) and a variation B (Bm G D A Bm G A A),
fills at every 8th bar, a downbeat hit on every entry, a V-I cadence at the end.
The film's cue list (section times) comes from STORYBOARD.md 7.2, placed on timeline.py's part edges.

Writes (film/audio/):
  bed_loop.wav           16 bars, A then B, loops seamlessly (reference / standalone)
  bed_sparse_loop.wav    8 bars, guitar only
  stems/music_bed.wav    the bed conformed to the film timeline (0.0 = film start), unity level
  stems/music_sparse.wav the guitar-only stem conformed to the film timeline, unity level
  bed_sections.json      section times, bar grid and levels, for make_mix.py and CUES.md
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")  # one BLAS thread: by default OpenBLAS commits ~700 MB at import

import json
import sys
import time
from pathlib import Path

import numpy as np
from scipy.signal import lfilter, oaconvolve

sys.path.insert(0, str(Path(__file__).parent))
from dsp import (SR, eq, hpf, lpf, bpf, true_peak_limit, lufs, write_wav, pan, StreamComp, WavWriter,  # noqa: E402
                 mem_mb, mem_guard)
from timeline import FPS, FILM_LEN, P, CALL_SLOTS, STOP  # noqa: E402  (the film's clock: timeline.py)

SEED = 20261222
BPM = 108
BEAT = 60.0 / BPM
STEP = BEAT / 4
BAR = 4 * BEAT
BED_REF_LUFS = -12.0  # "unity" level of the bed (a mastered acoustic track); mix gains are relative to it
STEM_LUFS = -22.0  # the stems are written 10 dB under unity, for peak headroom in 16-bit (make_mix.py adds it back)
LISTEN_LUFS = -14.0  # bed_loop.wav / bed_sparse_loop.wav, for listening on their own

OUT = Path(__file__).parent
STEMS = OUT / "stems"

# ------------------------------------------------------------------ harmony --
CHORDS = {"D": (2, "maj"), "G": (7, "maj"), "A": (9, "maj"), "Em": (4, "min"), "Bm": (11, "min")}
PROG_A = ["D", "G", "D", "A", "D", "G", "Em|A", "D"]
PROG_B = ["Bm", "G", "D", "A", "Bm", "G", "A", "A"]
DMAJ = [2, 4, 6, 7, 9, 11, 1]  # pitch classes of D major


def chord_pcs(name):
    root, q = CHORDS[name]
    iv = [0, 4, 7] if q == "maj" else [0, 3, 7]
    return root, [(root + i) % 12 for i in iv]


def tones(name, lo, hi):
    _, pcs = chord_pcs(name)
    return [m for m in range(lo, hi + 1) if m % 12 in pcs]


def scale_tones(lo, hi):
    return [m for m in range(lo, hi + 1) if m % 12 in DMAJ]


def bass_root(name):
    root, _ = chord_pcs(name)
    m = 36 + ((root - 36) % 12)  # into 36..47
    return m if m >= 38 else m + 12  # D2 (38) .. C#3 (49)


def mtof(m, cents=0.0):
    return 440.0 * 2 ** ((m - 69 + cents / 100) / 12)


# ------------------------------------------------------------------ voices ---
_ks_cache = {}


def ks_pluck(midi, cents, t60, bright, pluck, take, length):
    """Karplus-Strong string, fractional-delay tuned with a first-order all-pass."""
    key = (midi, round(cents, 1), round(t60, 2), round(bright, 2), round(pluck, 2), take, round(length, 2))
    if key in _ks_cache:
        return _ks_cache[key]
    rng = np.random.default_rng(hash(key) & 0xFFFFFFFF)
    f0 = mtof(midi, cents)
    P = SR / f0
    N = int(np.floor(P - 0.6))
    d = P - N - 0.5
    if d < 0.1:
        N -= 1
        d += 1.0
    c = (1 - d) / (1 + d)
    g = 10 ** (-3.0 * P / (t60 * SR))
    a = np.zeros(N + 3)
    a[0] = 1.0
    a[1] += c
    a[N] -= 0.5 * g * c
    a[N + 1] -= 0.5 * g * (1 + c)
    a[N + 2] -= 0.5 * g
    b = np.array([1.0, c])
    exc = rng.uniform(-1, 1, N)
    exc = lfilter([bright], [1, -(1 - bright)], exc)  # darker pluck = softer finger
    k = max(1, int(pluck * N))
    exc = exc - np.concatenate([np.zeros(k), exc[:-k]])  # pluck position comb
    exc -= exc.mean()
    n = int(length * SR)
    x = np.zeros(n)
    x[:N] = exc
    y = lfilter(b, a, x)
    y[: min(n, 48)] *= np.linspace(0, 1, min(n, 48))  # 1 ms anti-click
    y /= np.max(np.abs(y)) + 1e-9
    y = y.astype(np.float32)
    _ks_cache[key] = y
    return y


def damp(y, note_len, release=0.06):
    """Finger lifts: the string is damped after note_len seconds."""
    n_on = int(note_len * SR)
    if n_on >= len(y):
        return y
    out = y.copy()
    r = int(release * SR)
    tail = out[n_on:]
    env = np.exp(-np.arange(len(tail)) / max(1, r) * 4.6)
    out[n_on:] = tail * env
    cut = min(len(out), n_on + 3 * r)
    return out[:cut]


_mar_cache = {}


def marimba(midi, vel, take):
    key = (midi, round(vel, 1), take)
    if key in _mar_cache:
        return _mar_cache[key]
    rng = np.random.default_rng(hash(key) & 0xFFFFFFFF)
    f0 = mtof(midi)
    scale = (440.0 / f0) ** 0.45
    dur = min(1.6, 1.1 * scale + 0.2)
    t = np.arange(int(dur * SR)) / SR
    ratios = [1.0, 3.99, 9.2, 16.7]
    amps = [1.0, 0.30 + 0.25 * vel, 0.10 + 0.10 * vel, 0.04 * vel]
    decs = [0.55 * scale, 0.16 * scale, 0.06 * scale, 0.03 * scale]
    y = np.zeros_like(t)
    for r, a, dcy in zip(ratios, amps, decs):
        f = f0 * r
        if f > 17000:
            continue
        y += a * np.exp(-t / dcy) * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.3))
    # resonator tube: a slightly detuned copy of the fundamental, slow beating
    y += 0.25 * np.exp(-t / (0.8 * scale)) * np.sin(2 * np.pi * f0 * 1.0015 * t)
    mallet = rng.standard_normal(int(0.004 * SR)) * np.exp(-np.arange(int(0.004 * SR)) / (0.0008 * SR))
    mallet = lpf(mallet, 2500 + 3000 * vel)
    y[: len(mallet)] += 0.25 * mallet
    y[:24] *= np.linspace(0, 1, 24)
    y /= np.max(np.abs(y)) + 1e-9
    _mar_cache[key] = y
    return y


_shk_cache = {}


def shaker(accent, take):
    key = (accent, take)
    if key in _shk_cache:
        return _shk_cache[key]
    rng = np.random.default_rng(1000 + take * 7 + (3 if accent else 0))
    n = int((0.11 if accent else 0.07) * SR)
    t = np.arange(n) / SR
    att = 0.018 if accent else 0.006
    env = np.where(t < att, t / att, np.exp(-(t - att) / (0.035 if accent else 0.02)))
    y = bpf(rng.standard_normal(n), 3800, 11000) * env
    y = eq(y, "peak", 7000, 1.0, 3.0)
    y /= np.max(np.abs(y)) + 1e-9
    _shk_cache[key] = y
    return y


_clap_cache = {}


def clap(take):
    if take in _clap_cache:
        return _clap_cache[take]
    rng = np.random.default_rng(2000 + take)
    n = int(0.22 * SR)
    y = np.zeros(n)
    t = np.arange(n) / SR
    for i, off in enumerate([0.0, 0.0095 + 0.002 * take, 0.0205 + 0.001 * take]):
        s = int(off * SR)
        m = n - s
        y[s:] += rng.standard_normal(m) * np.exp(-np.arange(m) / (0.0035 * SR)) * (0.8 + 0.1 * i)
    s = int(0.026 * SR)
    y[s:] += 0.5 * rng.standard_normal(n - s) * np.exp(-(t[s:] - t[s]) / 0.07)
    y = bpf(y, 750, 3200)
    y = eq(y, "peak", 1150, 1.2, 4.0)
    y /= np.max(np.abs(y)) + 1e-9
    _clap_cache[take] = y
    return y


def room_ir(rt60=0.5, length=0.9, predelay=0.011, seed=7):
    rng = np.random.default_rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for ch in range(2):
        noise = rng.standard_normal(n)
        lo = lpf(noise, 600)
        mid = bpf(noise, 600, 4000)
        hi = hpf(noise, 4000)
        ir[:, ch] = (lo * np.exp(-6.91 * t / rt60) + mid * np.exp(-6.91 * t / (rt60 * 0.8))
                     + 0.6 * hi * np.exp(-6.91 * t / (rt60 * 0.45)))
        for _ in range(9):  # early reflections
            k = int(rng.uniform(0.004, 0.045) * SR)
            ir[k, ch] += rng.uniform(-1, 1) * 6
    ir[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))[:, None]
    ir = np.vstack([np.zeros((int(predelay * SR), 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


# ------------------------------------------------------------------ patterns -
LEAD = {
    # (steps, contour index into the chord tones D4..E6, accented steps)
    "A": ([0, 2, 3, 5, 6, 8, 10, 11, 13, 14], [2, 1, 2, 3, 2, 0, 1, 2, 4, 3]),
    "B": ([0, 2, 3, 5, 6, 8, 10, 11, 13, 14], [3, 2, 3, 4, 3, 1, 2, 3, 5, 4]),
    "sparse": ([0, 3, 6, 8, 11, 14], [2, 1, 3, 0, 2, 3]),
}
ACCENTS = {0, 3, 6, 8, 11, 14}
BASS = {
    "A": [(0, 0), (3, 7), (6, 12), (8, 0), (10, 7), (11, 12), (14, 7)],
    "B": [(0, 0), (3, 7), (6, 12), (8, 0), (10, "3rd"), (12, 7), (14, 12)],
}
SHAKER_VEL = [0.38, 0.17, 0.66, 0.22] * 4


class Score:
    """Collects note events for one chunk and renders them to stereo buses (float32)."""

    def __init__(self, n, rng, take=0):
        self.n = n
        self.rng = rng
        self.bus = {k: np.zeros((self.n, 2), np.float32) for k in ("gtr", "bass", "mar", "shk", "clp")}
        self.take = take
        self.collect = None

    def put(self, bus, t, mono, gain, p):
        s = int(round(t * SR))
        if s < 0:
            mono = mono[-s:]
            s = 0
        e = min(self.n, s + len(mono))
        if e <= s:
            return
        self.bus[bus][s:e] += pan(mono[: e - s] * gain, p)

    def h(self, std):  # humanised timing offset
        return self.rng.normal(0, std)

    def v(self, base, spread=0.08):  # humanised velocity
        return float(np.clip(base * self.rng.normal(1, spread), 0.05, 1.2))

    def nexttake(self):
        self.take = (self.take + 1) % 3
        return self.take


def chord_at(bar_chords, step):
    parts = bar_chords.split("|")
    return parts[0] if len(parts) == 1 or step < 8 else parts[1]


def render_bar(sc, t0, chords, style, opts):
    """style: A, B, sparse. opts: set of flags (hit, fill, lift, clapsAB, stop, final, nolead...)."""
    rng = sc.rng
    sparse = style == "sparse"
    # ---- downbeat hit: a full ringing strum
    if "hit" in opts or "final" in opts:
        ch = chord_at(chords, 0)
        voicing = tones(ch, 50, 69)[:5]
        ring = 2.6 if "final" in opts else 1.6
        for i, m in enumerate(voicing):
            y = ks_pluck(m, 0, ring, 0.75, 0.16, i % 3, ring + 0.5)
            sc.put("gtr", t0 + i * 0.011 + sc.h(0.002), y, sc.v(0.55 if not sparse else 0.4), 0.15 - 0.08 * i)
        if not sparse:
            y = ks_pluck(bass_root(ch), 0, 2.2, 0.5, 0.25, 0, 2.6)
            sc.put("bass", t0, y, 0.9, 0.0)
            for i, m in enumerate(tones(ch, 74, 86)[:3]):
                sc.put("mar", t0 + 0.012 * i, marimba(m, 0.6, i), 0.32, -0.35)
        if "final" in opts:
            # marimba tremolo on the tonic triad, lead on the top D
            tr = tones(ch, 74, 86)
            for k in range(14):
                m = tr[k % len(tr)]
                sc.put("mar", t0 + 0.15 + k * STEP * 0.75 + sc.h(0.004), marimba(m, 0.4, k % 3),
                       0.26 * np.exp(-k / 9), -0.35)
            y = ks_pluck(74, -3, 2.4, 0.7, 0.18, 0, 3.0)
            sc.put("gtr", t0 + 0.02, y, 0.5, -0.3)
            y = ks_pluck(74, 4, 2.4, 0.7, 0.18, 1, 3.0)
            sc.put("gtr", t0 + 0.027, y, 0.4, 0.3)
            return
    stop_at = 8 if "stop" in opts else 16

    # ---- lead guitar (two detuned voices on every note)
    steps, contour = LEAD["sparse" if sparse else style]
    notes = []
    for st, ci in zip(steps, contour):
        if st >= stop_at:
            break
        if "hit" in opts and st == 0:
            continue
        ch = chord_at(chords, st)
        tl = tones(ch, 62, 88)
        m = tl[min(ci, len(tl) - 1)]
        notes.append([st, m])
    if "fill" in opts and not sparse:  # descending 16th run into the next bar
        notes = [n for n in notes if n[0] < 8]
        ch = chord_at(chords, 8)
        top = tones(ch, 74, 86)[-1]
        sc_t = [m for m in scale_tones(62, 88) if m <= top][::-1]
        for k, st in enumerate(range(8, 16)):
            notes.append([st, sc_t[k]])
    elif not sparse and rng.random() < 0.5:  # passing tone into beat 4 on some bars
        for n in notes:
            if n[0] == 13:
                stt = scale_tones(62, 88)
                i = stt.index(n[1]) if n[1] in stt else None
                if i is not None and i + 1 < len(stt):
                    n[1] = stt[i + 1]
    for idx, (st, m) in enumerate(notes):
        nxt = notes[idx + 1][0] if idx + 1 < len(notes) else 16
        length = (nxt - st) * STEP + 0.04
        acc = st in ACCENTS
        vel = sc.v((0.78 if acc else 0.55) * (0.62 if sparse else 1.0))
        bright = 0.55 + 0.3 * min(vel, 1.0)
        bright = round(bright * 4) / 4
        tk = sc.nexttake()
        tt = t0 + st * STEP + sc.h(0.005) - (0.003 if acc else 0.0)
        y1 = damp(ks_pluck(m, -3, 1.3, bright, 0.14, tk, 1.4), length)
        y2 = damp(ks_pluck(m, 4, 1.3, bright, 0.19, (tk + 1) % 3, 1.4), length)
        sc.put("gtr", tt, y1, vel * 0.5, -0.32)
        sc.put("gtr", tt + 0.007, y2, vel * 0.42, 0.32)

    if sparse:  # the guitarist's thumb gives the root on 1 and 3
        for st in (0, 8):
            if st >= stop_at:
                continue
            ch = chord_at(chords, st)
            y = damp(ks_pluck(bass_root(ch) + 12, 0, 1.2, 0.45, 0.2, st // 8, 1.3), 3.5 * BEAT / 2)
            sc.put("gtr", t0 + st * STEP + sc.h(0.004), y, sc.v(0.42), 0.0)
        return

    # ---- rhythm guitar: palm-muted off-beat chops
    chop_steps = [2, 6, 10, 14] if style == "A" else [2, 5, 6, 10, 13, 14]
    for st in chop_steps:
        if st >= stop_at:
            continue
        ch = chord_at(chords, st)
        voicing = tones(ch, 54, 69)[:3]
        up = st % 2 == 1
        order = voicing[::-1] if up else voicing
        vel = sc.v(0.5 if st in (6, 14) else 0.42)
        tt = t0 + st * STEP + sc.h(0.006)
        for i, m in enumerate(order):
            y = ks_pluck(m, 2, 0.16, 0.35, 0.2, i, 0.35)
            sc.put("gtr", tt + i * 0.006, y, vel * 0.33, 0.48)

    # ---- bass
    pat = BASS[style]
    for i, (st, iv) in enumerate(pat):
        if st >= stop_at or ("hit" in opts and st == 0):
            continue
        ch = chord_at(chords, st)
        root = bass_root(ch)
        if iv == "3rd":
            _, q = CHORDS[ch]
            iv = 4 if q == "maj" else 3
        m = root + iv
        nxt = pat[i + 1][0] if i + 1 < len(pat) else 16
        length = (nxt - st) * STEP * 0.82
        y = damp(ks_pluck(m, 0, 1.4, 0.42, 0.24, i % 3, 1.0), length, 0.04)
        n = len(y)
        tt = np.arange(n) / SR
        sub = 0.22 * np.sin(2 * np.pi * mtof(m) * tt) * np.minimum(1, tt / 0.004) * \
            np.where(tt < length, 1.0, np.exp(-(tt - length) / 0.02))
        acc = st in (0, 8)
        sc.put("bass", t0 + st * STEP + sc.h(0.003), y + sub, sc.v(0.85 if acc else 0.68), 0.0)

    # ---- marimba
    if style == "A":
        mar = [(4, 1, 0.42), (12, 0, 0.4)]
    else:
        mar = [(0, 0, 0.5), (8, 0, 0.5), (10, 1, 0.48), (12, 2, 0.52), (14, 1, 0.46)]
    if "fill" in opts:
        mar = [(st, ci, v) for st, ci, v in mar if st < 12] + [(12, 0, 0.4), (13, 1, 0.45), (14, 2, 0.5), (15, 3, 0.55)]
    for st, ci, vv in mar:
        if st >= stop_at or ("hit" in opts and st == 0):
            continue
        ch = chord_at(chords, st)
        tl = tones(ch, 74, 91)
        m = tl[min(ci, len(tl) - 1)]
        sc.put("mar", t0 + st * STEP + sc.h(0.006), marimba(m, sc.v(vv), sc.nexttake()), sc.v(vv) * 0.6, -0.38)

    # ---- shaker
    for st in range(stop_at):
        if "fill" in opts and st >= 12:
            continue
        acc = st % 4 == 2
        sc.put("shk", t0 + st * STEP + sc.h(0.003) + (0.004 if st % 2 else 0.0),
               shaker(acc, int(rng.integers(0, 4))), sc.v(SHAKER_VEL[st], 0.15) * 0.5, 0.45 if st % 2 else 0.3)

    # ---- claps (sparse)
    cl = []
    if "lift" in opts or "claps24" in opts:
        cl = [4, 12]
    elif "clap4" in opts:
        cl = [12]
    if "fill" in opts:
        cl = cl + [14]
    for st in cl:
        if st >= stop_at:
            continue
        sc.put("clp", t0 + st * STEP + sc.h(0.004), clap(int(rng.integers(0, 3))), sc.v(0.55 if st != 14 else 0.4),
               0.08)


def bar_flags(i_in_loop, style):
    f = set()
    if style == "A" and i_in_loop in (3, 7):
        f.add("clap4")
    if style == "B" and i_in_loop >= 4:
        f.add("claps24")
    if i_in_loop == 7:
        f.add("fill")
    return f


_IR = None
CHUNK_BARS = 4  # synthesise 4 bars (8.9 s) at a time: the house rule caps any script at 500 MB
PRE = int(0.05 * SR)  # pre-roll for notes pushed early by the humanising
TAIL = 4.0  # ring-out kept after each chunk and overlap-added into the next


def linear_mix(sc):
    """Bus processing. Linear and time-invariant only (zero initial state), so chunks overlap-add exactly."""
    global _IR
    if _IR is None:
        _IR = room_ir()
    b = sc.bus
    # guitar body: a few resonances and a soft top
    g = eq(b["gtr"], "peak", 105, 2.0, 2.5)
    g = eq(g, "peak", 215, 2.0, 1.5)
    g = eq(g, "peak", 2900, 1.0, 1.5)
    g = lpf(g, 9500, 1)
    bass = 0.42 * lpf(eq(b["bass"], "peak", 90, 1.2, 2.0), 3500, 2)
    mar = 0.7 * eq(b["mar"], "peak", 900, 0.8, -1.5)
    shk, clp = 0.6 * b["shk"], 0.4 * b["clp"]
    if sc.collect is not None:
        for k, v in (("guitars", g), ("bass", bass), ("marimba", mar), ("shaker", shk), ("claps", clp)):
            e, c = sc.collect.get(k, (0.0, 0))
            sc.collect[k] = (e + float(np.sum(np.asarray(v, np.float64) ** 2)), c + v.size)
    dry = g + bass + mar + shk + clp
    send = 0.17 * g + 0.28 * mar + 0.3 * clp + 0.12 * shk
    del g, bass, mar, shk, clp
    wet = np.stack([oaconvolve(send[:, ch], _IR[:, ch])[: len(send)] for ch in range(2)], axis=1)
    x = dry + 0.55 * hpf(wet, 180)
    del dry, send, wet
    # master: high-pass at 60 Hz (plan), low-mid clean-up, a pocket for the voice, a little air
    x = hpf(x, 60, 4)
    x = eq(x, "peak", 320, 0.9, -1.5)
    x = eq(x, "peak", 2600, 0.8, -2.0)
    x = eq(x, "highshelf", 10000, 0.7, 1.0)
    return x.astype(np.float32)


def render_stream(bars, seed, collect=None):
    """Synthesise a section chunk by chunk. Yields (start, audio): start is the section-relative sample
    index (bar 0's downbeat = 0; the first chunk starts at -PRE), audio is float32 stereo after the glue
    compressor. The chunks are contiguous and end with the section's ring-out."""
    rng = np.random.default_rng(seed)
    comp = StreamComp(thresh_db=-20, ratio=2.0, attack=0.02, release=0.2, knee_db=6)
    take = 0
    acc_start, acc = -PRE, np.zeros((0, 2), np.float32)
    nb = len(bars)
    for c0 in range(0, nb, CHUNK_BARS):
        c1 = min(nb, c0 + CHUNK_BARS)
        s0, s1 = int(round(c0 * BAR * SR)), int(round(c1 * BAR * SR))
        o = s0 - PRE
        sc = Score(s1 - s0 + PRE + int(TAIL * SR), rng, take)
        sc.collect = collect
        for i in range(c0, c1):
            chords, style, flags = bars[i]
            render_bar(sc, i * BAR - o / SR, chords, style, flags)
        take = sc.take
        y = linear_mix(sc)
        del sc
        need = o - acc_start + len(y)
        if need > len(acc):
            acc = np.vstack([acc, np.zeros((need - len(acc), 2), np.float32)])
        acc[o - acc_start: o - acc_start + len(y)] += y
        e = (s1 - PRE) - acc_start if c1 < nb else len(acc)
        out, acc = acc[:e], acc[e:]
        yield acc_start, comp.process(out)
        acc_start += e
        mem_guard()


def collect_stream(gen):
    """Join a stream into one array (short sections only). Returns (start, audio)."""
    parts = list(gen)
    return parts[0][0], np.vstack([p[1] for p in parts])


def loop_from(bars, seed, collect=None):
    """A seamless loop: the ring-out and the pre-roll wrap around."""
    st, y = collect_stream(render_stream(bars, seed, collect))
    n = int(round(len(bars) * BAR * SR))
    pre = -st
    loop = y[pre: pre + n].copy()
    tail = y[pre + n:]
    loop[: len(tail)] += tail[: n]
    loop[n - pre:] += y[:pre]
    return loop


def loop_bars(prog, style, start_flags=()):
    out = []
    for i, ch in enumerate(prog):
        f = bar_flags(i, style)
        if i == 0:
            f |= set(start_flags)
        out.append((ch, style, f))
    return out


# ------------------------------------------------------------------ the film -
# Section plan: STORYBOARD.md 7.2, snapped to the 30 fps part edges in film/TEAM.md. Each section has
# its own bar grid (the bed is out between sections, so each entry can land on its own downbeat).
def film_sections():
    """Section plan, all from timeline.py's part edges (so a re-cut only changes timeline.PART_FRAMES)."""
    S = []
    F = 1.0 / FPS
    f2_in, f7_in, f8_in = CALL_SLOTS[1][1], CALL_SLOTS[4][1], CALL_SLOTS[5][1]
    # S02-S04: bed enters on a downbeat with the title, fades by the F2 cut
    S.append(dict(name="bed-1", stem="bed", grid0=P("S02"), use=(P("S02"), f2_in), fade_in=0.0, fade_out=0.25,
                  bars=loop_bars(PROG_A, "A", ["hit"]) + loop_bars(PROG_B, "B")[:5]))
    # P1 sparse: grid placed so that the F4 match cut (S06) is a downbeat, where it cuts on the beat
    g0 = P("S06") - 9 * BAR
    prog = ["D", "G", "D", "A", "D", "Bm", "G", "A", "A"] + PROG_A + ["D", "G"]
    S.append(dict(name="sparse-1", stem="sparse", grid0=g0, use=(f2_in, P("S07")), fade_in=0.06, fade_out=0.01,
                  bars=[(c, "sparse", set()) for c in prog[:19]]))
    # S07: N04 and N05, out 2 frames before F7
    S.append(dict(name="bed-2", stem="bed", grid0=P("S07"), use=(P("S07"), f7_in - 2 * F), fade_in=0.0, fade_out=0.25,
                  bars=loop_bars(PROG_A, "B", ["hit"])))
    # P2 sparse under F7 (only used with --sparse-under-calls)
    S.append(dict(name="sparse-2", stem="sparse", grid0=f7_in, use=(f7_in, P("S09")), fade_in=0.06, fade_out=0.25,
                  bars=[(c, "sparse", set()) for c in PROG_A[:6]]))
    # S09: enters with N06, then stops dead on beat 3 = STOP (plan: 110.38), in N06's pause before "it stops"
    S.append(dict(name="bed-3-stop", stem="bed", grid0=STOP - 2 * BEAT, use=(P("S09"), STOP), fade_in=0.0,
                  fade_out=0.005, bars=[("D", "A", {"stop"})]))
    # P3 sparse under F8 (only used with --sparse-under-calls)
    S.append(dict(name="sparse-3", stem="sparse", grid0=f8_in, use=(f8_in, P("S10")), fade_in=0.06, fade_out=0.25,
                  bars=[(c, "sparse", set()) for c in ["D", "G", "A"]]))
    # S10-end: lifted for the data path, B after 8 bars, then ...D | G | A | D: the final chord lands on the
    # last downbeat that leaves at least 1 s of ring before the film ends
    g = P("S10")
    nf = int((FILM_LEN - 1.0 - g) // BAR)  # index of the final bar
    pool = []
    for i, ch in enumerate(PROG_A):
        f = {"lift"} | ({"fill"} if i == 7 else set()) | ({"hit"} if i == 0 else set())
        pool.append((ch, "A", f))
    pool += loop_bars(PROG_B, "B") + [("D", "A", set())] + loop_bars(PROG_A, "A")
    body = pool[:nf - 2]
    if body[-1][0] != "D":
        body[-1] = ("D", body[-1][1], set())
    bars = body + [("G", "A", {"clap4"}), ("A", "A", {"fill", "clap4"}), ("D", "A", {"final"})]
    S.append(dict(name="bed-4", stem="bed", grid0=g, use=(g, FILM_LEN), fade_in=0.0, fade_out=0.0, bars=bars))
    return S

def main():
    t_start = time.time()
    STEMS.mkdir(exist_ok=True)
    # reference loop: A then B, 16 bars, loops back to bar 1
    levels = {}
    ref_loop = loop_from(loop_bars(PROG_A, "A") + loop_bars(PROG_B, "B"), SEED, levels)
    print("bus RMS over the loop (dBFS, pre-master):",
          {k: round(10 * np.log10(e / c + 1e-15), 1) for k, (e, c) in levels.items()})
    l0 = lufs(ref_loop)
    norm = 10 ** ((STEM_LUFS - l0) / 20)
    write_wav(OUT / "bed_loop.wav", true_peak_limit(ref_loop * 10 ** ((LISTEN_LUFS - l0) / 20), -1.0))
    print("bed_loop.wav: %.2f s (16 bars), %.1f LUFS" % (len(ref_loop) / SR, LISTEN_LUFS))
    del ref_loop

    sp_loop = loop_from([(c, "sparse", set()) for c in PROG_A], SEED + 1)
    # the guitar-only stem gets its own gain, so the plan's 0.16 (sparse) and 0.14 (bed) mean similar levels
    l1 = lufs(sp_loop)
    norm_sp = 10 ** ((STEM_LUFS - l1) / 20)
    write_wav(OUT / "bed_sparse_loop.wav", true_peak_limit(sp_loop * 10 ** ((LISTEN_LUFS - l1) / 20), -1.0))
    print("bed_sparse_loop.wav: %.2f s (8 bars), %.1f LUFS" % (len(sp_loop) / SR, LISTEN_LUFS))
    del sp_loop

    n = int(round(FILM_LEN * SR))
    writers = {k: WavWriter(STEMS / ("music_%s.wav" % k)) for k in ("bed", "sparse")}
    peaks = {"bed": 0.0, "sparse": 0.0}
    info = []
    for k, s in enumerate(film_sections()):
        w = writers[s["stem"]]
        gain = norm_sp if s["stem"] == "sparse" else norm
        i0, i1 = int(round(s["use"][0] * SR)), min(n, int(round(s["use"][1] * SR)))
        off = int(round(s["grid0"] * SR))
        fi, fo = int(s["fade_in"] * SR), int(s["fade_out"] * SR)
        env_x = [i0, i0 + fi, i1 - fo, i1] if fi else [i0, i1 - fo, i1]
        env_y = [0.0, 1.0, 1.0, 0.0] if fi else [1.0, 1.0, 0.0]
        if not fo:
            env_x, env_y = env_x[:-1] + [i1], env_y[:-1] + [1.0]
        w.zeros(i0 - w.n)
        for st, y in render_stream(s["bars"], SEED + 10 + k):
            a = off + st
            b = a + len(y)
            lo, hi = max(a, w.n), min(b, i1)
            if hi <= lo:
                if a >= i1:
                    break
                continue
            w.zeros(lo - w.n)
            seg = y[lo - a: hi - a] * gain * np.interp(np.arange(lo, hi), env_x, env_y).astype(np.float32)[:, None]
            peaks[s["stem"]] = max(peaks[s["stem"]], float(np.max(np.abs(seg))))
            w.write(seg)
        w.zeros(i1 - w.n)
        bars_t = [round(s["grid0"] + j * BAR, 3) for j in range(len(s["bars"]))]
        info.append(dict(name=s["name"], stem=s["stem"], start=round(s["use"][0], 3), end=round(s["use"][1], 3),
                         first_downbeat=round(s["grid0"], 3), bar_starts=bars_t, chords=[b[0] for b in s["bars"]]))
        print("%-11s %7.3f-%7.3f  grid0 %.3f  %d bars   mem %.0f MB" % (s["name"], s["use"][0], s["use"][1],
                                                                       s["grid0"], len(s["bars"]), mem_mb()[0]))
    for k, w in writers.items():
        w.zeros(n - w.n)
        w.close()
        print("stem %s: %d samples, peak %.2f dBFS" % (k, w.n, 20 * np.log10(peaks[k] + 1e-12)))
    meta = dict(seed=SEED, bpm=BPM, beat_s=BEAT, bar_s=BAR, key="D major", film_len=FILM_LEN,
                unity_lufs=BED_REF_LUFS, stem_lufs=STEM_LUFS, final_downbeat=info[-1]["bar_starts"][-1],
                sections=info)
    (OUT / "bed_sections.json").write_text(json.dumps(meta, indent=1))
    cur, peak_priv, peak_ws = mem_mb()
    print("done in %.1f s; ks cache %d notes; peak memory: private %.0f MB, working set %.0f MB"
          % (time.time() - t_start, len(_ks_cache), peak_priv, peak_ws))


if __name__ == "__main__":
    main()
