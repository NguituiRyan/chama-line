"""Small DSP helpers shared by make_bed.py, make_sfx.py and make_mix.py.

Everything here is our own code (numpy + scipy). 48 kHz throughout.
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")  # one BLAS thread: by default OpenBLAS commits ~700 MB at import

import numpy as np
from scipy.signal import lfilter, sosfilt, butter, resample_poly
from scipy.ndimage import maximum_filter1d, uniform_filter1d
import wave

SR = 48000


# ---------- RBJ biquads -------------------------------------------------------
def _biquad(kind, f0, q=0.707, gain_db=0.0, sr=SR):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f0 / sr
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2 * q)
    if kind == "peak":
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]
        a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    elif kind == "lowshelf":
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) - (A - 1) * cw + sa), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sa)]
        a = [(A + 1) + (A - 1) * cw + sa, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sa]
    elif kind == "highshelf":
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) + (A - 1) * cw + sa), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sa)]
        a = [(A + 1) - (A - 1) * cw + sa, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sa]
    else:
        raise ValueError(kind)
    b, a = np.array(b) / a[0], np.array(a) / a[0]
    return b, a


def eq(x, kind, f0, q=0.707, gain_db=0.0):
    b, a = _biquad(kind, f0, q, gain_db)
    return lfilter(b, a, x, axis=0)


def hpf(x, fc, order=2):
    return sosfilt(butter(order, fc, "highpass", fs=SR, output="sos"), x, axis=0)


def lpf(x, fc, order=2):
    return sosfilt(butter(order, fc, "lowpass", fs=SR, output="sos"), x, axis=0)


def bpf(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), x, axis=0)


# ---------- dynamics ----------------------------------------------------------
def compressor(x, thresh_db=-18.0, ratio=2.0, attack=0.015, release=0.18, knee_db=6.0, makeup_db=0.0):
    """Feed-forward RMS compressor, stereo-linked. x: (n,) or (n, ch)."""
    mono = x if x.ndim == 1 else np.mean(x, axis=1)
    # RMS detector (10 ms)
    p = uniform_filter1d(mono.astype(np.float64) ** 2, size=int(0.01 * SR))
    lvl = 10 * np.log10(p + 1e-12)
    over = lvl - thresh_db
    # soft knee
    gr = np.where(over <= -knee_db / 2, 0.0,
                  np.where(over >= knee_db / 2, over * (1 - 1 / ratio),
                           (1 - 1 / ratio) * (over + knee_db / 2) ** 2 / (2 * knee_db)))
    # attack / release smoothing on the gain-reduction curve (one-pole each way)
    a_att = np.exp(-1 / (attack * SR))
    a_rel = np.exp(-1 / (release * SR))
    # decimate the smoothing loop for speed (every 16 samples), then interpolate
    hop = 16
    g = gr[::hop]
    out = np.empty_like(g)
    s = 0.0
    aa, ar = a_att ** hop, a_rel ** hop
    for i, v in enumerate(g):
        s = aa * s + (1 - aa) * v if v > s else ar * s + (1 - ar) * v
        out[i] = s
    gr_s = np.interp(np.arange(len(mono)), np.arange(len(out)) * hop, out)
    gain = 10 ** ((makeup_db - gr_s) / 20)
    return x * (gain if x.ndim == 1 else gain[:, None])


def _os_peak(x, chunk=SR * 8, pad=64):
    """Per-sample peak of the 4x-oversampled signal, computed in chunks to keep memory low."""
    if x.ndim == 1:
        x = x[:, None]
    n = len(x)
    pk = np.zeros(n)
    for s in range(0, n, chunk):
        a, b = max(0, s - pad), min(n, s + chunk + pad)
        os4 = resample_poly(x[a:b], 4, 1, axis=0)
        p = np.max(np.abs(os4), axis=1)
        m = (len(p) // 4) * 4
        p = p[:m].reshape(-1, 4).max(axis=1)
        e = min(n, s + chunk)
        pk[s:e] = p[s - a: s - a + (e - s)]
    return np.maximum(pk, np.max(np.abs(x), axis=1))


def true_peak_limit(x, ceiling_db=-1.5, lookahead=0.0015, hold=0.02):
    """Look-ahead peak limiter on 4x-oversampled peaks. x: (n, ch)."""
    ceil = 10 ** (ceiling_db / 20)
    pk = _os_peak(x)
    need = 1 - np.minimum(1.0, ceil / np.maximum(pk, 1e-9))  # gain reduction needed (0..1)
    L = max(1, int(lookahead * SR))
    held = maximum_filter1d(need, size=2 * L + int(hold * SR) + 1)
    smooth = uniform_filter1d(held, size=L + 1)
    smooth = np.maximum(smooth, need)
    y = x * (1 - smooth)[:, None]
    return np.clip(y, -ceil, ceil)


def true_peak_db(x):
    return 20 * np.log10(np.max(_os_peak(x)) + 1e-12)


# ---------- loudness (ITU-R BS.1770-4) ---------------------------------------
_K1 = (np.array([1.53512485958697, -2.69169618940638, 1.19839281085285]),
       np.array([1.0, -1.69065929318241, 0.73248077421585]))
_K2 = (np.array([1.0, -2.0, 1.0]), np.array([1.0, -1.99004745483398, 0.99007225036621]))


def lufs(x):
    """Integrated loudness, LUFS. x: (n,) mono or (n, ch) at 48 kHz."""
    if x.ndim == 1:
        x = x[:, None]
    y = lfilter(*_K1, x, axis=0)
    y = lfilter(*_K2, y, axis=0)
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    if len(y) < blk:
        return -np.inf
    sq = y ** 2
    cs = np.cumsum(np.vstack([np.zeros((1, sq.shape[1])), sq]), axis=0)
    starts = np.arange(0, len(y) - blk + 1, hop)
    ms = (cs[starts + blk] - cs[starts]) / blk  # (nblocks, ch)
    z = ms.sum(axis=1)
    l = -0.691 + 10 * np.log10(z + 1e-15)
    keep = l > -70
    if not keep.any():
        return -np.inf
    rel = -0.691 + 10 * np.log10(z[keep].mean()) - 10
    keep2 = keep & (l > rel)
    return -0.691 + 10 * np.log10(z[keep2].mean())


# ---------- I/O ---------------------------------------------------------------
def write_wav(path, x, sr=SR):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def read_wav(path):
    """Returns float64 (n, ch) at the file's rate, and the rate."""
    with wave.open(str(path), "rb") as w:
        ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    if sw == 2:
        x = np.frombuffer(raw, "<i2").astype(np.float64) / 32768
    elif sw == 4:
        x = np.frombuffer(raw, "<i4").astype(np.float64) / 2147483648
    else:
        raise ValueError("unsupported sample width %d" % sw)
    return x.reshape(-1, ch), sr


def to_48k(x, sr):
    if sr == SR:
        return x
    from math import gcd
    g = gcd(SR, sr)
    return resample_poly(x, SR // g, sr // g, axis=0)


def pan(mono, p):
    """Constant-power pan, p in [-1, 1]."""
    th = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(th), mono * np.sin(th)], axis=1)


# ---------- streaming pieces (house rule 22 Dec: every script stays under 500 MB) ----------
class StreamComp:
    """Feed-forward RMS compressor that keeps its state between chunks. Stereo-linked."""

    def __init__(self, thresh_db=-18.0, ratio=2.0, attack=0.015, release=0.18, knee_db=6.0, rms=0.01):
        self.t, self.r, self.k = thresh_db, ratio, knee_db
        self.a_rms = np.exp(-1 / (rms * SR))
        self.zi = np.zeros(1)
        self.hop = 16
        self.aa = np.exp(-self.hop / (attack * SR))
        self.ar = np.exp(-self.hop / (release * SR))
        self.s = 0.0
        self.phase = 0  # samples into the current hop at the chunk start

    def process(self, x):
        mono = x if x.ndim == 1 else x.mean(axis=1)
        p, self.zi = lfilter([1 - self.a_rms], [1, -self.a_rms], mono.astype(np.float64) ** 2, zi=self.zi)
        over = 10 * np.log10(p + 1e-12) - self.t
        k, r = self.k, self.r
        gr = np.where(over <= -k / 2, 0.0, np.where(over >= k / 2, over * (1 - 1 / r),
                                                   (1 - 1 / r) * (over + k / 2) ** 2 / (2 * k)))
        idx = np.arange(0, len(gr), self.hop)
        out = np.empty(len(idx))
        s, aa, ar = self.s, self.aa, self.ar
        for i, v in enumerate(gr[idx]):
            s = aa * s + (1 - aa) * v if v > s else ar * s + (1 - ar) * v
            out[i] = s
        self.s = s
        g = 10 ** (-np.interp(np.arange(len(gr)), idx, out) / 20)
        return (x * (g if x.ndim == 1 else g[:, None])).astype(np.float32)


class LufsMeter:
    """BS.1770-4 integrated loudness, fed in chunks. Keeps 100 ms sub-block energies (tiny)."""
    HOP = 4800

    def __init__(self, ch=2):
        self.z1 = np.zeros((2, ch))
        self.z2 = np.zeros((2, ch))
        self.buf = np.zeros((0, ch))
        self.sub = []

    def feed(self, x):
        x = np.asarray(x, np.float64)
        if x.ndim == 1:
            x = x[:, None]
        y, self.z1 = lfilter(*_K1, x, axis=0, zi=self.z1)
        y, self.z2 = lfilter(*_K2, y, axis=0, zi=self.z2)
        y = np.concatenate([self.buf, y])
        k = len(y) // self.HOP
        if k:
            e = (y[: k * self.HOP] ** 2).reshape(k, self.HOP, -1).sum(axis=1).sum(axis=1)
            self.sub.extend(e.tolist())
        self.buf = y[k * self.HOP:]

    def integrated(self, t0=0.0, t1=None):
        s = np.array(self.sub)
        a = int(round(t0 * 10))
        b = len(s) if t1 is None else min(len(s), int(round(t1 * 10)))
        s = s[a:b]
        if len(s) < 4:
            return -np.inf
        z = (s[:-3] + s[1:-2] + s[2:-1] + s[3:]) / (4 * self.HOP)
        l = -0.691 + 10 * np.log10(z + 1e-15)
        keep = l > -70
        if not keep.any():
            return -np.inf
        rel = -0.691 + 10 * np.log10(z[keep].mean()) - 10
        keep2 = keep & (l > rel)
        return -0.691 + 10 * np.log10(z[keep2].mean())


class WavWriter:
    """16-bit PCM WAV written chunk by chunk."""

    def __init__(self, path, ch=2, sr=SR):
        self.w = wave.open(str(path), "wb")
        self.w.setnchannels(ch)
        self.w.setsampwidth(2)
        self.w.setframerate(sr)
        self.ch = ch
        self.n = 0

    def write(self, x):
        x = np.asarray(x, np.float32)
        if x.ndim == 1:
            x = x[:, None]
        self.w.writeframes(np.clip(np.round(x * 32767), -32768, 32767).astype("<i2").tobytes())
        self.n += len(x)

    def zeros(self, n):
        while n > 0:
            m = min(n, SR * 5)
            self.write(np.zeros((m, self.ch), np.float32))
            n -= m

    def close(self):
        self.w.close()


def read_frames(path, start, count):
    """float32 (count, ch) from a 16-bit WAV, starting at frame `start` (zero-padded past the end)."""
    with wave.open(str(path), "rb") as w:
        ch, n = w.getnchannels(), w.getnframes()
        out = np.zeros((count, ch), np.float32)
        if start >= n or count <= 0:
            return out
        w.setpos(max(0, start))
        raw = w.readframes(min(count, n - start))
    x = np.frombuffer(raw, "<i2").astype(np.float32) / 32768
    x = x.reshape(-1, ch)
    out[: len(x)] = x
    return out


def mem_mb():
    """(current private MB, peak private MB, peak working set MB) of this process (Windows)."""
    try:
        import ctypes
        from ctypes import wintypes

        class PMC(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                        ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                        ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t)]
        pmc = PMC()
        pmc.cb = ctypes.sizeof(PMC)
        ctypes.windll.psapi.GetProcessMemoryInfo(wintypes.HANDLE(-1), ctypes.byref(pmc), pmc.cb)
        return pmc.PagefileUsage / 2 ** 20, pmc.PeakPagefileUsage / 2 ** 20, pmc.PeakWorkingSetSize / 2 ** 20
    except Exception:
        return 0.0, 0.0, 0.0


def mem_guard(limit_mb=450):
    cur = mem_mb()[0]
    if cur > limit_mb:
        raise MemoryError("private memory %.0f MB is over the %d MB house limit; stopping" % (cur, limit_mb))


def cap_memory(limit_mb=500):
    """Hard cap on this process's committed memory (Windows job object): an allocation past it fails
    with MemoryError instead of growing. House rule 22-23 Dec: no local process over 500 MB."""
    try:
        import ctypes
        from ctypes import wintypes
        k32 = ctypes.windll.kernel32
        k32.CreateJobObjectW.restype = wintypes.HANDLE
        k32.GetCurrentProcess.restype = wintypes.HANDLE

        class BASIC(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerJobUserTimeLimit", ctypes.c_int64),
                        ("LimitFlags", wintypes.DWORD), ("MinimumWorkingSetSize", ctypes.c_size_t),
                        ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", wintypes.DWORD),
                        ("Affinity", ctypes.c_size_t), ("PriorityClass", wintypes.DWORD),
                        ("SchedulingClass", wintypes.DWORD)]

        class IOC(ctypes.Structure):
            _fields_ = [(n, ctypes.c_ulonglong) for n in ("r", "w", "o", "rb", "wb", "ob")]

        class EXT(ctypes.Structure):
            _fields_ = [("Basic", BASIC), ("Io", IOC), ("ProcessMemoryLimit", ctypes.c_size_t),
                        ("JobMemoryLimit", ctypes.c_size_t), ("PeakProcessMemoryUsed", ctypes.c_size_t),
                        ("PeakJobMemoryUsed", ctypes.c_size_t)]

        job = k32.CreateJobObjectW(None, None)
        info = EXT()
        info.Basic.LimitFlags = 0x100  # JOB_OBJECT_LIMIT_PROCESS_MEMORY
        info.ProcessMemoryLimit = int(limit_mb) * 2 ** 20
        ok = k32.SetInformationJobObject(wintypes.HANDLE(job), 9, ctypes.byref(info), ctypes.sizeof(info))
        ok = ok and k32.AssignProcessToJobObject(wintypes.HANDLE(job), k32.GetCurrentProcess())
        return bool(ok)
    except Exception:
        return False
