# Chama Line film: sound licences

Every sound in this film's mix is ours. No library, stock, Pixabay or third-party audio file is in this repo or in the mix.

| What | Files | Source | Licence |
|---|---|---|---|
| Narration (9 clips) | `film/audio/narration/0*.wav` (copies in `film/hf/assets/audio/narration/`) and their `.txt` | Generated on Ryan's laptop with the local **Kokoro-82M** TTS model, voice `af_heart` (`npx hyperframes tts`), from our own script (`video/narration/*.txt` on the entry's main branch). The short N07 (`07-architecture`) is re-voiced by `make_voice.py`: the same model files, voice and speed, called directly so the process stays under 500 MB; the long take is kept as `07-architecture.long.wav` / `.long.txt`. No cloud voice, no voice clone. | Ours. Kokoro-82M's weights are Apache-2.0; the audio it produced from our text is ours. |
| Music bed | `film/audio/bed_loop.wav`, `bed_sparse_loop.wav`, `stems/music_bed.wav`, `stems/music_sparse.wav` (regenerated, not committed) | Synthesised by our script `film/audio/make_bed.py` (numpy + scipy), **seed 20261222**, 108 bpm, D major. No samples, no model, no download. | Ours (same licence as this repo). |
| Sound effects | `film/audio/sfx/*.wav` | Synthesised by our script `film/audio/make_sfx.py`, seed 20261222. They replace the Pixabay-licensed HyperFrames bundle the storyboard (7.1) mentions, so nothing Pixabay-licensed is used or committed. | Ours (same licence as this repo). |
| Mix | `film/audio/mix.wav` | `film/audio/make_mix.py` from the files above. | Ours. |
| Real call audio (later) | not yet: the slots in `CUES.md` are silence | Our own recordings of the live demo calls (OBS track 1), after go-live in January. Ringtone and keypad tones are the page's/phone's own, as recorded. | Ours; check before adding that the ringtone heard is the browser/page's own and not a commercial song. |

Reverb: an impulse response built inside `make_bed.py` (decaying noise in three bands plus early reflections), not a recorded space.

Rebuild everything:

```bash
cd film/audio
python make_voice.py 07-architecture   # only when a narration line changes (needs the local Kokoro model)
python make_bed.py && python make_sfx.py && python make_mix.py && python make_captions.py && python make_cues.py
```

The film's clock (part edges from the motion designer's list) is `timeline.py`; a re-cut changes only that file.

Nothing CC0 or outside is used. Any outside sound we would want instead goes to `film/TEAM.md` under "Needs a yes" first.
