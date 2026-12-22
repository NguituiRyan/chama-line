"""The film's clock, in one place, for make_bed.py, make_mix.py and make_captions.py.

The part edges are the motion designer's (film/TEAM.md, "MD 12:45", 30 fps). When the cut
changes, edit PART_FRAMES (and a narration WAV if it was re-voiced), then rerun
    make_bed.py -> make_mix.py -> make_captions.py
Everything after S10 is written relative to the part starts, so a shorter data path (the
planned ~12 s N07) only needs new S11, S12 and END frames here, plus new S10 effect
offsets from the 3D artist's phrase keys (SFX_S10 in make_mix.py).
"""
import wave
from pathlib import Path

FPS = 30
HERE = Path(__file__).parent

# part -> first frame. END = the frame after the last one.
# v3 clock (film/TEAM.md, MD 17:00): S10 cut to 14.1 s, everything after it 311 frames earlier.
# The v2 clock (MD 12:45) had S11 4248, S12 4525, END 4825.
PART_FRAMES = {
    "S01": 0, "S02": 390, "S03": 998, "S04": 1214, "S05": 1514, "S06": 1755, "S07": 2415,
    "S08": 2692, "S09": 3275, "S10": 3514, "S11": 3937, "S12": 4214, "END": 4514,
}


def P(part, frames=0):
    """Film time (s) of a part's first frame, plus an offset in frames."""
    return (PART_FRAMES[part] + frames) / FPS


FILM_LEN = P("END")

# narration clip -> (part it starts, frames into the part). Every clip starts on its part edge.
NARRATION_AT = [
    ("01-problem", "S02"), ("02-pin", "S03"), ("03-guarantor", "S05"), ("04-answer", "S07"),
    ("05-kiswahili", "S08"), ("06-barge-in", "S09"), ("07-architecture", "S10"),
    ("08-speed", "S11"), ("09-close", "S12"),
]


def _voiced(clip):
    """False while a changed line still has only its old take (make_voice.py keeps that as <clip>.long.wav)."""
    nar = HERE / "narration"
    return not ((nar / (clip + ".long.txt")).exists() and not (nar / (clip + ".long.wav")).exists())


HOLES = [(clip, P(part)) for clip, part in NARRATION_AT if not _voiced(clip)]  # silence + a TODO caption
NARRATION = [(clip, P(part)) for clip, part in NARRATION_AT if _voiced(clip)]


def clip_seconds(clip):
    with wave.open(str(HERE / "narration" / (clip + ".wav")), "rb") as w:
        return w.getnframes() / w.getframerate()


# real-call slots (silence until the recordings exist): id, in, out, what
CALL_SLOTS = [
    ("F1", P("S01"), P("S02"), "Cold open: borrower names the guarantor; phone 2 rings (real ringtone) and answers"),
    ("F2", P("S04"), P("S05"), "PIN on the keypad (keypad tones), then the loan request"),
    ("F4", P("S06"), P("S06", 480), "Guarantor's call: identity, PIN, hears the request, accepts"),
    ("F5", P("S06", 480), P("S07"), "The answer reaches the borrower's call"),
    ("F7", P("S08", 223), P("S09"), "Kiswahili mid-call (subtitled)"),
    ("F8", P("S09", 89), P("S10"), "Barge-in: it stops mid-sentence"),
]

STOP = P("S09", 36)  # 110.367: the bed stops dead (plan 110.38), in N06's pause before "it stops"
N09_END = P("S12") + clip_seconds("09-close")

# The data path's phrase keys, local seconds from S10's first frame, on the 14.1 s cut (v3: MD 17:00
# beats B1-B6, 3D 17:16 keys). The 3D scene scales every key by its length / 14.1, so these do too:
# a re-voiced N07 that changes S10's length needs only PART_FRAMES.
S10_KEYS = dict(relay=0.5, b2=2.3, chips=3.6, b3=6.1, flash=6.9, b4=8.6, second_call=8.7, ring=10.55,
                b5=11.2, crane=12.4, dive=13.75, end=14.1)
S10_LEN = P("S11") - P("S10")


def k10(name):
    """Film time of a data-path phrase key."""
    return P("S10") + S10_KEYS[name] * S10_LEN / S10_KEYS["end"]


S10_KEYS_PROVISIONAL = False  # the keys are estimated from the new N07 text at the old pace; re-key to the re-voiced WAV
PICTURE_FADE = 1.533  # the end card fades out over the film's last 1.533 s (plan: 159.3-160.8)
