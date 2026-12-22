"""English SRT for Chama Line: the narration now, TODO markers for the real call lines.

STORYBOARD.md 8.1: one cue per sentence, NARRATOR: prefix, at most 2 lines of 42 characters,
at least 1.0 s a cue, at most 17 characters a second. A sentence is split only when it does not
fit two lines (splitting never slows the reading rate: the words still share the same speech
time); then at a clause, at a pause the voice makes there if there is one, into pieces of at
least 1 s. A cue holds up to 0.6 s past its last word (1.0 s if it reads fast), never into the
next cue. Cues still over 17 cps are fast Kokoro delivery, flagged in the check table.

Times: each narration clip's speech runs (silence-detected from the WAV, -40 dB, 0.18 s)
plus the clip's start on the film timeline. Sentence ends are matched to the pauses nearest
their position in the text. Refine later with `npx hyperframes transcribe` if wanted.

Call lines are NOT invented: each call slot gets one TODO cue at its exact time. Their words
come from the recording and the page's Live call feed after go-live (Kiswahili with the
English under it in <i>...</i>).

Writes film/hf/assets/captions/chama-line.en.srt and prints a check table.
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")  # one BLAS thread: by default OpenBLAS commits ~700 MB at import

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from dsp import read_wav  # noqa: E402
from timeline import NARRATION, HOLES, CALL_SLOTS, P  # noqa: E402
from make_mix import speech_runs  # noqa: E402

HERE = Path(__file__).parent
OUT = HERE.parent / "hf" / "assets" / "captions" / "chama-line.en.srt"
MAXLINE, MAXCPS, MINDUR = 42, 17.0, 1.0
LABEL = "NARRATOR: "


def sentences(text):
    parts = re.split(r"(?<=[.?!])\s+", text.strip())
    return [p for p in parts if p]


def wrap(text, first_prefix=LABEL):
    full = first_prefix + text
    if len(full) <= MAXLINE:
        return [full]
    words = full.split(" ")
    best = None
    for i in range(1, len(words)):
        a, b = " ".join(words[:i]), " ".join(words[i:])
        if len(a) <= MAXLINE and len(b) <= MAXLINE:
            score = abs(len(a) - len(b)) - (6 if a.endswith((",", ":")) else 0)
            if best is None or score < best[0]:
                best = (score, [a, b])
    return best[1] if best else None


def ts(t):
    t = max(0.0, t)
    h, r = divmod(int(round(t * 1000)), 3600000)
    m, r = divmod(r, 60000)
    s, ms = divmod(r, 1000)
    return "%02d:%02d:%02d,%03d" % (h, m, s, ms)


def clip_cues(name, t0):
    text = (HERE / "narration" / (name + ".txt")).read_text(encoding="utf-8").strip()
    x, sr = read_wav(HERE / "narration" / (name + ".wav"))
    runs = speech_runs(x[:, 0], sr)
    sp0, sp1 = runs[0][0], runs[-1][1]
    pauses = [(runs[i][1], runs[i + 1][0]) for i in range(len(runs) - 1)]  # (pause start, pause end)
    sents = sentences(text)
    # 1) sentence ends -> pauses (Kokoro pauses at every full stop), nearest to each end's text position
    total = sum(len(x) for x in sents)
    cum, ends_p, used = 0, [], -1
    for k, snt in enumerate(sents[:-1]):
        cum += len(snt)
        guess = sp0 + (sp1 - sp0) * cum / total
        remaining = len(sents) - 2 - k  # boundaries still to place after this one
        cands = [(abs((p[0] + p[1]) / 2 - guess) - 0.3 * (p[1] - p[0]), i)
                 for i, p in enumerate(pauses) if used < i <= len(pauses) - 1 - remaining]
        _, i = min(cands)
        used = i
        ends_p.append(pauses[i])
    spans = []
    for k, snt in enumerate(sents):
        a = sp0 if k == 0 else ends_p[k - 1][1]
        b = sp1 if k == len(sents) - 1 else ends_p[k][0]
        spans.append((a, b, snt))
    # 2) split only a sentence that does not fit two lines
    units = []
    for a, b, snt in spans:
        units += [(a, b, snt)] if wrap(snt) else split_sentence(a, b, snt, pauses)
    return [(t0 + a, t0 + b, u) for a, b, u in units]


def split_sentence(a, b, snt, pauses):
    """Split at the best mark: both halves fit, a clause mark, a real pause there, balanced, pieces >= 1 s."""
    marks = [(m.end(), True) for m in re.finditer(r"[,:;] ", snt)]
    marks += [(m.end(), False) for m in re.finditer(r" ", snt) if snt[m.start() - 1] not in ",:;"]
    inner = [p for p in pauses if a < p[0] and p[1] < b]
    best = None
    for mk, clause in marks:
        x, y = snt[:mk].strip(), snt[mk:].strip()
        pos_t = a + (b - a) * mk / len(snt)
        near = [p for p in inner if abs((p[0] + p[1]) / 2 - pos_t) < 0.6]
        p = min(near, key=lambda q: abs((q[0] + q[1]) / 2 - pos_t)) if near else None
        ta, tb = (p[0], p[1]) if p else (pos_t, pos_t)
        score = (-100 * (bool(wrap(x)) + bool(wrap(y))) + 40 * abs(mk / len(snt) - 0.5)
                 - (15 if clause else 0) - (10 if p else 0) + (30 if min(ta - a, b - tb) < 1.0 else 0))
        if best is None or score < best[0]:
            best = (score, x, y, ta, tb)
    _, x, y, ta, tb = best
    out = []
    for s0, s1, t in ((a, ta, x), (tb, b, y)):
        out += [(s0, s1, t)] if wrap(t) else split_sentence(s0, s1, t, pauses)
    return out


def hold(cues):
    """Cue ends: hold past the last word for reading time, at least 1.0 s a cue, never into the next cue."""
    out = []
    for k, (a, b, lines, raw) in enumerate(cues):
        nxt = cues[k + 1][0] - 0.04 if k + 1 < len(cues) else b + 1.0
        if raw is not None:
            fast = len(raw) / max(b - a, 1e-3) > MAXCPS
            b = max(b + (1.0 if fast else 0.6), a + MINDUR)
        out.append((a, min(b, nxt), lines, raw))
    return out

def main():
    cues = []
    for name, t0 in NARRATION:
        for a, b, u in clip_cues(name, t0):
            cues.append((a, b, wrap(u), u))
    for sid, a, b, what in CALL_SLOTS:
        lines = ["[TODO REAL CALL %s: transcribe after go-live]" % sid, "(%s)" % what[:40]]
        if sid == "F7":
            lines[1] = "(Kiswahili + English in <i>...</i>)"
        cues.append((a, b, lines, None))
    for clip, t0 in HOLES:  # a changed line not voiced yet: its slot, marked
        cues.append((t0, P("S11") if clip.startswith("07") else t0 + 5.0,
                     ["[TODO NARRATION %s: re-voice pending]" % clip], None))
    cues.sort(key=lambda c: c[0])
    cues = hold(cues)
    out, problems = [], []
    print("%-4s %-9s %-9s %5s %5s  %s" % ("#", "in", "out", "dur", "cps", "text"))
    for i, (a, b, lines, raw) in enumerate(cues, 1):
        out.append("%d\n%s --> %s\n%s\n" % (i, ts(a), ts(b), "\n".join(lines)))
        if raw is not None:
            cps = len(raw) / (b - a)
            flag = ""
            if cps > MAXCPS + 0.05 or b - a < MINDUR or any(len(l) > MAXLINE for l in lines) or len(lines) > 2:
                flag = "  <-- check"
                problems.append(i)
            print("%-4d %-9.3f %-9.3f %5.2f %5.1f  %s%s" % (i, a, b, b - a, cps, raw[:60], flag))
        else:
            print("%-4d %-9.3f %-9.3f %5.2f   --   %s" % (i, a, b, b - a, lines[0]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print("wrote %s: %d cues, %d to check" % (OUT, len(cues), len(problems)))


if __name__ == "__main__":
    main()
