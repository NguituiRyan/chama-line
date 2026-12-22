"""Re-voice narration clips with the local Kokoro TTS (Kokoro-82M, voice af_heart, speed 1.0).

The same model, voice files and call as `npx hyperframes tts --voice af_heart` (its synth-v4.py),
run directly so the process can be kept small: one ONNX Runtime session with the memory arena,
memory patterns and weight pre-packing off, two threads, and a hard Windows job-object cap
(house rule 22-23 Dec: no local process over 500 MB). If the cap is hit, the run fails and
nothing is written.

  python make_voice.py 07-architecture [more clips]

Reads narration/<clip>.txt. If narration/<clip>.long.txt exists and narration/<clip>.long.wav
does not, the old WAV is kept as <clip>.long.wav first (the long cut stays rebuildable).
Writes narration/<clip>.wav (24 kHz mono, 16-bit, as hyperframes writes it) and copies it to
film/hf/assets/audio/narration/.
"""
import os
for _v in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(_v, "1")

import inspect
import shutil
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from dsp import cap_memory, mem_mb  # noqa: E402

CAP_MB = 490
TTS = Path.home() / ".cache" / "hyperframes" / "tts"
MODEL = TTS / "models" / "kokoro-v1.0.onnx"
VOICES = TTS / "voices" / "voices-v1.0.bin"
VOICE, SPEED = "af_heart", 1.0


def espeak_config():
    """synth-v4.py's workaround: espeak-ng fails on a data path past 260 characters, so use a short copy."""
    import kokoro_onnx
    if os.name != "nt" or "espeak_config" not in inspect.signature(kokoro_onnx.Kokoro.__init__).parameters:
        return {}
    import espeakng_loader
    from kokoro_onnx.config import EspeakConfig
    source = espeakng_loader.get_data_path()
    if len(source) < 200:
        return {}
    target = os.path.join(tempfile.gettempdir(), "hyperframes-espeak-ng-data")
    if not os.path.isdir(target):
        shutil.copytree(source, target)
    return {"espeak_config": EspeakConfig(data_path=target)}


def main():
    clips = sys.argv[1:]
    if not clips:
        sys.exit(__doc__)
    print("memory cap set:", cap_memory(CAP_MB), "(%d MB)" % CAP_MB)
    t0 = time.time()
    import onnxruntime as rt
    import soundfile as sf
    import kokoro_onnx
    so = rt.SessionOptions()
    so.intra_op_num_threads, so.inter_op_num_threads = 2, 1
    so.enable_cpu_mem_arena = False
    so.enable_mem_pattern = False
    so.add_session_config_entry("session.disable_prepacking", "1")
    sess = rt.InferenceSession(str(MODEL), sess_options=so, providers=["CPUExecutionProvider"])
    print("model loaded: private %.0f MB (peak %.0f), working set peak %.0f MB" % mem_mb())
    tts = kokoro_onnx.Kokoro.from_session(sess, str(VOICES), **espeak_config())
    for clip in clips:
        nar = HERE / "narration"
        text = (nar / (clip + ".txt")).read_text(encoding="utf-8").strip()
        samples, sr = tts.create(text, voice=VOICE, speed=SPEED)
        print("%s: %d words, %.3f s at %d Hz; private %.0f MB (peak %.0f), working set peak %.0f MB"
              % ((clip, len(text.split()), len(samples) / sr, sr) + mem_mb()))
        wav = nar / (clip + ".wav")
        if (nar / (clip + ".long.txt")).exists() and wav.exists() and not (nar / (clip + ".long.wav")).exists():
            wav.rename(nar / (clip + ".long.wav"))
            print("kept the old take as", clip + ".long.wav")
        sf.write(str(wav), samples, sr)
        dst = HERE.parent / "hf" / "assets" / "audio" / "narration" / (clip + ".wav")
        shutil.copyfile(wav, dst)
        print("wrote", wav, "and", dst)
    print("done in %.1f s; peak memory: private %.0f MB, working set %.0f MB" % ((time.time() - t0,) + mem_mb()[1:]))


if __name__ == "__main__":
    main()
