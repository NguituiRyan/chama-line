# Chama Line: narration timing

Every clip is the local **Kokoro TTS** (Kokoro-82M), voice **`af_heart`**, generated on this machine with:

```bash
export HYPERFRAMES_PYTHON='C:\Users\phant\AppData\Local\Programs\Python\Python312\python.exe'
npx hyperframes tts --text-file NN-slug.txt --voice af_heart -o NN-slug.wav
```

- Speed: `--speed 1.0` (the default). Chama Line is the brisker of the two films.
- Respellings: None. Every line is spelled normally.
- The durations below were measured with `ffprobe` on the WAV files: mono, 24 kHz.
- To change a line, edit its `.txt`, re-run the command above, then re-check its duration here.

## Clips

| # | File | Words | Duration (s) | Plays at | Text (as displayed) |
|---|---|---|---|---|---|
| N01 | `01-problem.wav` | 59 | 19.78 | 0:13.0 | This is Chama Line: a treasurer you can phone, for chamas, Kenya's savings groups. About a third of Kenyan adults are in an informal group, such as a chama. The treasurer answers the same questions every week. Did my M-Pesa arrive? How much do I owe? Can I borrow? And every member, smartphone or not, can make a call. |
| N02 | `02-pin.wav` | 21 | 6.68 | 0:33.3 | Here is that call from the start, on the demo page. Nothing about the account is said until the PIN matches. |
| N03 | `03-guarantor.wav` | 22 | 7.53 | 0:50.5 | The guarantor's own savings stand behind this loan. So Chama Line phones the guarantor now, while the borrower stays on the line. |
| N04 | `04-answer.wav` | 26 | 8.73 | 1:20.5 | The answer goes straight back into the borrower's call. The loan lands in the chama's books, and the treasurer approves it. Chama Line never moves money. |
| N05 | `05-kiswahili.wav` | 17 | 6.93 | 1:29.7 | Members can also use Kiswahili. Ask, and Chama Line switches language mid-call, for listening and for speaking. |
| N06 | `06-barge-in.wav` | 10 | 2.47 | 1:49.2 | And if you talk over it, it stops and listens. |
| N07 | `07-architecture.wav` | 68 | 23.96 | 1:57.1 | Twilio ConversationRelay handles the call: speech to text, text to speech, interruptions and the keypad. Each turn goes over a WebSocket to the server, where Claude streams its reply and calls tools on the chama's ledger. The money rules live in code, not in the prompt. For a loan, the server places a second call through Twilio, and the guarantor's answer goes straight into the borrower's live call. |
| N08 | `08-speed.wav` | 27 | 8.75 | 2:21.6 | In our local tests, the server usually had its first spoken words ready in under a second. Before any lookup, Chama Line says a few words first. |
| N09 | `09-close.wav` | 23 | 6.51 | 2:30.8 | Chama Line. Any phone, and a guarantor who can say yes in the middle of your call. Try it on the demo page. |
| | **Total narration** | | **91.3** | | |

## Does it fit under 2:50?

Narration and call audio never overlap. The narrator stops while a call is heard. So the film's length is the sum of the parts:

| Part | Seconds |
|---|---|
| Narration (measured above) | 91.3 |
| Breaths after each narration clip (0.5 s each) | 4.5 |
| Real call footage slots (target cut lengths) | 62.0 |
| Silent holds (cards, end card) | 3.0 |
| **Planned total** | **160.8 = 2:40.8** |

That leaves **9.2 s of headroom** before 2:50, and 19.2 s before the hard 3:00 limit. The footage targets are the only estimates: if a real take runs long, trim dead air first, then the longest slot. Don't speed up the narration.

## Full timeline

Each narration beat is its clip plus a 0.5 s breath. These are the v2 times from `../STORYBOARD.md` §3, which has the shot-by-shot picture. (The v1 animatic in `../animatic/` still uses the older times, from before F2 grew from 9.0 s to 10.0 s.)

| Beat | From | To | Length (s) | Kind | What |
|---|---|---|---|---|---|
| F1 | 0:00.0 | 0:13.0 | 13.0 | **REAL CALL FOOTAGE** | Cold open: the borrower names the guarantor, the guarantor's phone rings mid-call and is answered |
| N01 | 0:13.0 | 0:33.3 | 20.3 | narration | Title, then the problem |
| N02 | 0:33.3 | 0:40.5 | 7.2 | narration | Back to the start of the call |
| F2 | 0:40.5 | 0:50.5 | 10.0 | **REAL CALL FOOTAGE** | PIN on the keypad, then the loan request |
| N03 | 0:50.5 | 0:58.5 | 8.0 | narration | 3D illustration: the second call branches off the first |
| F4 | 0:58.5 | 1:14.5 | 16.0 | **REAL CALL FOOTAGE** | Guarantor's call: identity, PIN, hears the request, accepts |
| F5 | 1:14.5 | 1:20.5 | 6.0 | **REAL CALL FOOTAGE** | The answer reaches the borrower's call |
| N04 | 1:20.5 | 1:29.7 | 9.2 | narration | Books: awaiting treasurer, then Approve (F6, silent) |
| N05 | 1:29.7 | 1:37.2 | 7.4 | narration | Supporting beat: Kiswahili |
| F7 | 1:37.2 | 1:49.2 | 12.0 | **REAL CALL FOOTAGE** | Kiswahili mid-call, subtitled |
| N06 | 1:49.2 | 1:52.1 | 3.0 | narration | Barge-in setup |
| F8 | 1:52.1 | 1:57.1 | 5.0 | **REAL CALL FOOTAGE** | Barge-in: it stops mid-sentence |
| N07 | 1:57.1 | 2:21.6 | 24.5 | narration | The data path in 3D (+ F9 feed inset) |
| N08 | 2:21.6 | 2:30.8 | 9.2 | narration | Local test card |
| N09 | 2:30.8 | 2:37.8 | 7.0 | narration | Back to the desk; end card (+ optional F10 handset, muted) |
| END | 2:37.8 | 2:40.8 | 3.0 | card | End card hold, Built by Rytrix |

> 22 Dec: N01 re-worded so the statistic matches its source (FinAccess 2024 counts all informal groups, of which the chama is one), and N09 re-worded so it doesn't suggest that dialling the number reaches the guarantor demo (only the demo page rings a guarantor). Both were re-generated with `af_heart` and every time above was re-computed from the WAV files.
