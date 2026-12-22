# Chama Line film: cloud runs (append only)

Cap: 10 runner-hours for the film. One line per run: date, run id, what, jobs, expected and then actual runner time, the film's running total.

| Date | Run | Who | What | Jobs | Expected | Actual | Film total |
|---|---|---|---|---|---|---|---|
| 22 Dec 18:25 | queued: waits for the coordinator's slot | 3D | Blender look-dev round 1: all 13 stills, 960x540, 16 samples (`film/lookdev.blender.json`) | 4 (plan, Blender cache, 1 frames, 1 join) | 4 jobs, about 10 min in all = 0.17 h | | 0.17 h expected (0 h before) |
| 22 Dec 18:20 | (waiting for the lock) | MD | HyperFrames quick look `look1` (v3 clock): parts 00 S01 0-3, 02 S05 50.467-54.5, 04 S10 B1 117.133-120 (3D data path), 06 S10 B3 123.5-126, 08 S12 end card 143.633-147.633 (`film/hf.render.json`) | 7 (plan, 5 parts, 1 join) | about 0.5 h | | +0.5 h expected |
| 22 Dec 18:16 | (postponed) | MD | `look1` not started: the producer holds our cloud renders until "slot free" (after BuildReady and seven other films). No lock held. | 0 | | 0 h | unchanged |
