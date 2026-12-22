"""Chama Line mix v0: narration + our bed + our effects, on the film timeline (0.0 = film start).

STORYBOARD.md 7.2 (music states, ducking) and 7.3 (effects) are the plan; the cue list
below is the single source for CUES.md. Real-call slots are silence for now: the call
recordings drop in after go-live (see CALL_SLOTS and CUES.md).

  python make_mix.py                       # the plan: bed out under every call slot
  python make_mix.py --sparse-under-calls  # option: guitar-only stem at -29 dB under the calls

Needs make_bed.py and make_sfx.py to have run. Works in 10 s chunks (house rule: under 500 MB). Writes film/audio/mix.wav (48 kHz, stereo,
16-bit), film/audio/mix_report.json, and film/audio/voice_segments.json (speech runs per
narration clip, used by make_captions.py).
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")  # one BLAS thread: by default OpenBLAS commits ~700 MB at import

import json
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt
from scipy.ndimage import uniform_filter1d

sys.path.insert(0, str(Path(__file__).parent))
from dsp import (SR, eq, hpf, true_peak_limit, lufs, read_wav, to_48k, StreamComp, LufsMeter,  # noqa
                 WavWriter, read_frames, mem_mb, mem_guard, _os_peak)
from timeline import (FPS, FILM_LEN, P, NARRATION, CALL_SLOTS, STOP, N09_END, k10,  # noqa
                      S10_KEYS_PROVISIONAL, PICTURE_FADE, HOLES)

HERE = Path(__file__).parent
F = 1.0 / FPS  # one frame
TARGET_LUFS = -14.0
CEILING_DBTP = -1.5

# Narration starts, call slots, STOP, N09_END and FILM_LEN come from timeline.py (the motion
# designer's 30 fps part edges). Everything below is written relative to the parts, so a re-cut
# only changes timeline.PART_FRAMES.
F7_IN = CALL_SLOTS[4][1]
FINAL_DOWNBEAT_DEFAULT = FILM_LEN - 1.48  # replaced by make_bed.py's real final downbeat (bed_sections.json)


def bed_lane(final_downbeat):
    """Music level lane: (time, gain) breakpoints, linear between them. STORYBOARD.md 7.2."""
    s11 = P("S11")
    return [
        (0.0, 0.0), (P("S02"), 0.0), (P("S02"), 0.14), (P("S04"), 0.14), (P("S04"), 0.0),
        (P("S07"), 0.0), (P("S07"), 0.14), (F7_IN - 2 * F, 0.14), (F7_IN - 2 * F, 0.0),
        (P("S09"), 0.0), (P("S09"), 0.14), (STOP, 0.14), (STOP, 0.0),
        (P("S10"), 0.0), (P("S10"), 0.18), (s11 - 0.25, 0.18), (s11 + 0.25, 0.14),  # lifted +2 dB for the data path
        (N09_END, 0.14), (N09_END + 0.5, 0.28),  # narration is over: the last bars resolve a little forward
        (final_downbeat, 0.28),  # the final chord lands on a downbeat ...
        (max(final_downbeat, FILM_LEN - PICTURE_FADE), 0.28), (FILM_LEN, 0.0),  # ... and fades with the picture
    ]


SPARSE_LANE = [(0.0, 0.0), (P("S05"), 0.0), (P("S05") + 0.06, 0.16), (P("S06") - 0.01, 0.16), (P("S06"), 0.0),
               (FILM_LEN, 0.0)]
SPARSE_UNDER_CALLS = 0.035  # about -29 dB, only with --sparse-under-calls
CARVE_STRENGTH = 0.8  # data-fx-carve strength in the plan

# effects: (time s, file, volume, pan, cause). Placed by their start. STORYBOARD.md 7.3, written as
# part edge + offset (the plan's times on the 12:45 cut, as the MD's picture hits them); the data path's
# from its v3 phrase keys (MD 17:00 asked for these cue times).
SFX = [
    (P("S02") - 0.25, "whoosh-short-a", 0.30, 0.0, "ledger-line cover F1 -> title (after F1's speech)"),
    (P("S02") + 0.05, "title-thump", 0.35, 0.0, "the title lands (the film's one impact)"),
    (P("S02") + 9.40, "whoosh", 0.25, 0.0, "zoom-through into the book page"),
    (P("S02") + 12.95, "pen-tick-a", 0.20, -0.1, "'Did my M-Pesa arrive?' lands on its ruling"),
    (P("S02") + 14.47, "pen-tick-b", 0.20, 0.0, "'How much do I owe?' lands"),
    (P("S02") + 15.69, "pen-tick-c", 0.20, 0.1, "'Can I borrow?' lands"),
    (P("S02") + 16.35, "whoosh-short-b", 0.22, 0.0, "ledger-line cover to the page"),
    (P("S03") + 0.933, "ui-click-a", 0.35, 0.15, "real click: Wanjiru picked (PROVISIONAL: match to the frame)"),
    (P("S03") + 3.433, "ui-click-b", 0.35, 0.15, "real click: Call pressed (PROVISIONAL: match to the frame)"),
    (P("S03") + 3.733, "pop-a", 0.20, 0.1, "the lock chip"),
    (P("S05") + 3.383, "pop-b", 0.18, -0.2, "'Two live calls. One conversation.'"),
    (P("S05") + 4.533, "phone-buzz", 0.14, 0.25, "3D phone 2 turns amber and buzzes (S05.2; illustration, not the real ring)"),
    (P("S07") + 2.60, "whoosh-short-a", 0.22, 0.0, "the speed-ramped scroll"),
    (P("S07") + 5.70, "ui-click-a", 0.35, 0.1, "real Approve click (PROVISIONAL: match to the frame)"),
    (P("S07") + 6.92, "pop-a", 0.18, 0.0, "the type strip"),
    (P("S08") - 0.133, "whoosh", 0.22, 0.0, "ledger-line cover"),
    (P("S08") + 3.667, "pop-b", 0.20, 0.0, "English -> Kiswahili"),
    (P("S09") + 0.033, "pen-tick-a", 0.18, -0.15, "'Talk over it.' arriving (1/3)"),
    (P("S09") + 0.383, "pen-tick-b", 0.18, 0.0, "'Talk over it.' arriving (2/3)"),
    (P("S09") + 0.733, "pen-tick-c", 0.18, 0.15, "'Talk over it.' arriving (3/3)"),
    (P("S10") - 0.533, "whoosh-long", 0.28, 0.0, "push into phone 1's screen (after F8's speech)"),
    (k10("relay"), "pop-a", 0.15, -0.1, "label: Twilio ConversationRelay (B1)"),
    (k10("flash"), "whoosh-short-b", 0.20, 0.0, "money rules in code: the 1 s code-card flash (B3)"),
    (k10("second_call"), "whoosh", 0.20, 0.0, "the second call goes out: the rust lane grows (B4)"),
    (k10("crane"), "whoosh-long", 0.18, 0.0, "crane to the architecture layout (B6)"),
    (k10("end") - 0.15, "whoosh-short-a", 0.20, 0.0, "carry across to the speed bar"),
    (P("S11") + 2.80, "pop-b", 0.22, 0.0, "815 ms lands"),
    (P("S12") - 0.133, "whoosh-short-b", 0.22, 0.0, "ledger-line cover to the close"),
    (P("S12") + 6.167, "pen-tick-a", 0.18, -0.1, "end-card row 1 (MD 17:00)"),
    (P("S12") + 6.417, "pen-tick-b", 0.18, 0.0, "end-card row 2"),
    (P("S12") + 6.667, "pen-tick-c", 0.18, 0.1, "end-card row 3"),
]

CHUNK = 10 * SR
MARGIN = 4096


def lane_at(points, t):
    return np.interp(t, [p[0] for p in points], [p[1] for p in points]).astype(np.float32)


def voice_activity(v, thresh_db=-42.0, attack=0.03, release=0.3):
    """0..1 envelope of 'narrator is speaking', with a slow release so the bed breathes in pauses."""
    p = uniform_filter1d(v ** 2, size=int(0.02 * SR))
    on = (10 * np.log10(p + 1e-12) > thresh_db).astype(float)
    hop = 48
    g = on[::hop]
    out = np.empty_like(g)
    s = 0.0
    aa, ar = np.exp(-hop / (attack * SR)), np.exp(-hop / (release * SR))
    for i, x in enumerate(g):
        s = aa * s + (1 - aa) * x if x > s else ar * s + (1 - ar) * x
        out[i] = s
    return np.interp(np.arange(len(v)), np.arange(len(out)) * hop, out)


def speech_runs(x, sr, thresh_db=-40.0, min_sil=0.18):
    """Speech segments (start, end) in seconds, silencedetect-style, for the captions."""
    w = int(0.01 * sr)
    p = uniform_filter1d(x ** 2, size=w)
    on = 10 * np.log10(p + 1e-12) > thresh_db
    runs, start, last_on = [], None, None
    for i in range(0, len(on), w):
        if on[i]:
            if start is None:
                start = i
            last_on = i
        elif start is not None and (i - last_on) / sr >= min_sil:
            runs.append((start / sr, (last_on + w) / sr))
            start = None
    if start is not None:
        runs.append((start / sr, (last_on + w) / sr))
    return [(round(a, 3), round(b, 3)) for a, b in runs]


def add_into(chunk, c0, t, x, gain=1.0):
    """Add x, which starts at film time t, into a chunk that holds film samples [c0, c0 + len(chunk))."""
    s = int(round(t * SR))
    a, b = max(s, c0), min(s + len(x), c0 + len(chunk))
    if b > a:
        chunk[a - c0:b - c0] += x[a - s:b - s] * gain


def master_pass(tmp, n, gain):
    """Gain, true-peak limiter, write mix.wav; returns the output's loudness meter and true peak."""
    w = WavWriter(HERE / "mix.wav")
    meter, tp = LufsMeter(), 0.0
    for c0 in range(0, n, CHUNK):
        L = min(CHUNK, n - c0)
        a, b = max(0, c0 - MARGIN), min(n, c0 + L + MARGIN)
        x = np.fromfile(tmp, dtype=np.float32, count=(b - a) * 2, offset=a * 2 * 4).reshape(-1, 2) * gain
        y = true_peak_limit(x, CEILING_DBTP)[c0 - a: c0 - a + L].astype(np.float32)
        if c0 == 0:
            fi = int(0.003 * SR)
            y[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
        meter.feed(y)
        tp = max(tp, float(np.max(_os_peak(y))))
        w.write(y)
    w.close()
    return meter, 20 * np.log10(tp + 1e-12), w.n


def main():
    sparse_under_calls = "--sparse-under-calls" in sys.argv
    n = int(round(FILM_LEN * SR))

    # ---- narration: the voiceover group (compressor -18 dB / 3:1, +1.5 dB at 3 kHz), one clip at a time
    clips, segs = [], {}
    for name, t0 in NARRATION:
        x, sr = read_wav(HERE / "narration" / (name + ".wav"))
        x = x[:, 0]
        segs[name] = dict(start=round(t0, 3), duration=round(len(x) / sr, 3), speech=speech_runs(x, sr))
        y = np.concatenate([to_48k(x, sr), np.zeros(int(0.3 * SR))])
        y = hpf(y, 70)
        y = StreamComp(thresh_db=-18, ratio=3.0, attack=0.008, release=0.12, knee_db=4).process(y)
        y = eq(y, "peak", 3000, 1.0, 1.5).astype(np.float32)
        clips.append((t0, y, voice_activity(y).astype(np.float32)))
    (HERE / "voice_segments.json").write_text(json.dumps(segs, indent=1))
    starts = sorted([t for _, t in NARRATION] + [c[1] for c in CALL_SLOTS] + [FILM_LEN])
    for name, t0 in NARRATION:
        nxt = min(t for t in starts if t > t0 + 1e-6)
        if t0 + segs[name]["duration"] > nxt - 0.1:
            print("WARNING: %s ends at %.3f, into what starts at %.3f" % (name, t0 + segs[name]["duration"], nxt))
    for name, t0 in HOLES:
        print("NOTE: %s is not voiced yet: silence from %.3f" % (name, t0))
    vm = LufsMeter()  # dual-mono narration at -16 LUFS (measured clip by clip, to stay small)
    for c in clips:
        vm.feed(np.stack([c[1], c[1]], 1))
        vm.feed(np.zeros((int(0.5 * SR), 2)))
    vgain = 10 ** ((-16.0 - vm.integrated()) / 20)

    # ---- music lanes
    meta = json.loads((HERE / "bed_sections.json").read_text())
    unity = 10 ** ((meta["unity_lufs"] - meta["stem_lufs"]) / 20)  # stems sit 10 dB under unity
    if abs(meta["film_len"] - FILM_LEN) > 1e-3:
        sys.exit(f"bed_sections.json is for a {meta['film_len']:.3f} s film, timeline says {FILM_LEN:.3f} s: run make_bed.py first")
    BED_LANE = bed_lane(meta.get("final_downbeat", FINAL_DOWNBEAT_DEFAULT))
    sp_pts = list(SPARSE_LANE)
    if sparse_under_calls:  # F1 stays the call and the real ring only
        D = SPARSE_UNDER_CALLS
        f2, n03, f4, f5 = CALL_SLOTS[1][1], P("S05"), CALL_SLOTS[2][1], CALL_SLOTS[3][2]
        f7a, f7b = CALL_SLOTS[4][1], CALL_SLOTS[4][2]
        f8a, f8b = CALL_SLOTS[5][1], CALL_SLOTS[5][2]
        sp_pts = [(0.0, 0.0),
                  # F2 -> N03 -> F4 + F5: one continuous guitar, up for N03, down on the beat at 58.5
                  (f2, 0.0), (f2 + 0.25, D), (n03, D), (n03 + 0.06, 0.16), (f4 - 0.01, 0.16), (f4 + 0.25, D),
                  (f5 - 0.25, D), (f5, 0.0),
                  (f7a, 0.0), (f7a + 0.25, D), (f7b - 0.25, D), (f7b, 0.0),
                  (f8a, 0.0), (f8a + 0.25, D), (f8b - 0.25, D), (f8b, 0.0), (FILM_LEN, 0.0)]

    # ---- effects (small, loaded once; mono ones panned)
    fx_files = {}
    for _, name, _, p, _ in SFX:
        x, _sr = read_wav(HERE / "sfx" / (name + ".wav"))
        if x.shape[1] == 1:
            th = (p + 1) * np.pi / 4
            x = np.hstack([x * np.cos(th), x * np.sin(th)]) * np.sqrt(2)
        fx_files[(name, p)] = x.astype(np.float32)

    # ---- pass 1: sum to a pre-master temp file, measuring as we go
    sos = butter(2, [250, 5000], "bandpass", fs=SR, output="sos")
    zi = np.zeros((sos.shape[0], 2, 2))
    tmp = HERE / "stems" / "_premaster.f32"
    meter, mmeter, vmeter = LufsMeter(), LufsMeter(), LufsMeter()
    with open(tmp, "wb") as f:
        for c0 in range(0, n, CHUNK):
            L = min(CHUNK, n - c0)
            t = (c0 + np.arange(L)) / SR
            music = (read_frames(HERE / "stems" / "music_bed.wav", c0, L) * (unity * lane_at(BED_LANE, t))[:, None]
                     + read_frames(HERE / "stems" / "music_sparse.wav", c0, L) * (unity * lane_at(sp_pts, t))[:, None])
            voice = np.zeros(L, np.float32)
            act = np.zeros(L, np.float32)
            for t0, y, ac in clips:
                add_into(voice, c0, t0, y, vgain)
                add_into(act, c0, t0, ac)
            # carve (the plan's data-fx-carve, strength 0.8): dip the voice band, and a little of everything
            mid, zi = sosfilt(sos, music, axis=0, zi=zi)
            g_mid = 10 ** (-(CARVE_STRENGTH * 10.0) * act / 20)
            g_bb = 10 ** (-(CARVE_STRENGTH * 3.0) * act / 20)
            music = ((music + (g_mid - 1)[:, None] * mid) * g_bb[:, None]).astype(np.float32)
            fx = np.zeros((L, 2), np.float32)
            for ts, name, vol, p, _ in SFX:
                add_into(fx, c0, ts, fx_files[(name, p)], vol)
            v2 = np.stack([voice, voice], axis=1)
            mix = v2 + music + fx
            meter.feed(mix)
            mmeter.feed(music)
            vmeter.feed(v2)
            mix.astype(np.float32).tofile(f)
            mem_guard()

    # ---- pass 2: master to -14 LUFS integrated, true peak <= -1.5 dBTP
    gain = 10 ** ((TARGET_LUFS - meter.integrated()) / 20)
    for _ in range(4):
        out_meter, tp, nout = master_pass(tmp, n, gain)
        err = TARGET_LUFS - out_meter.integrated()
        if abs(err) < 0.1:
            break
        gain *= 10 ** (err / 20)
    os.remove(tmp)

    gdb = 20 * np.log10(gain)
    rep = dict(
        file="film/audio/mix.wav", samples=nout, seconds=round(nout / SR, 4), sample_rate=SR, channels=2,
        mode="sparse-under-calls" if sparse_under_calls else "plan (bed out under calls)",
        integrated_lufs=round(out_meter.integrated(), 2), true_peak_dbtp=round(tp, 2),
        narration_only_lufs=round(vmeter.integrated() + gdb, 2),
        music_only_lufs=round(mmeter.integrated() + gdb, 2),
        sections_lufs={f"{P('S02'):.1f}-{P('S04'):.1f} N01-N02 + bed": round(out_meter.integrated(P("S02"), P("S04") - 0.1), 2),
                       f"{P('S10'):.1f}-{P('S11'):.1f} N07 + lifted bed": round(out_meter.integrated(P("S10") + 0.1, P("S11")), 2),
                       f"{N09_END + 0.1:.1f}-{FILM_LEN:.1f} ending, music only": round(out_meter.integrated(N09_END + 0.1, FILM_LEN), 2)},
        film_seconds=round(FILM_LEN, 4), part_starts={k: round(P(k), 3) for k in ("S02", "S04", "S05", "S06", "S07", "S08", "S09", "S10", "S11", "S12", "END")},
        narration_holes=[c for c, _ in HOLES],
        call_slots_silent=[c[0] for c in CALL_SLOTS],
        peak_memory_mb=dict(zip(("private_now", "private_peak", "working_set_peak"),
                                [round(v) for v in mem_mb()])),
    )
    (HERE / "mix_report.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
