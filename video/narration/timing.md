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
| N01 | `01-problem.wav` | 53 | 18.28 | 0:13.0 | This is Chama Line: a treasurer you can phone, for chamas, Kenya's savings groups. About one in three Kenyan adults is in one. The treasurer answers the same questions every week. Did my M-Pesa arrive? How much do I owe? Can I borrow? And every member, smartphone or not, can make a call. |
| N02 | `02-pin.wav` | 21 | 6.68 | 0:31.8 | Here is that call from the start, on the demo page. Nothing about the account is said until the PIN matches. |
| N03 | `03-guarantor.wav` | 22 | 7.53 | 0:48.0 | The guarantor's own savings stand behind this loan. So Chama Line phones the guarantor now, while the borrower stays on the line. |
| N04 | `04-answer.wav` | 26 | 8.73 | 1:18.0 | The answer goes straight back into the borrower's call. The loan lands in the chama's books, and the treasurer approves it. Chama Line never moves money. |
| N05 | `05-kiswahili.wav` | 17 | 6.93 | 1:27.2 | Members can also use Kiswahili. Ask, and Chama Line switches language mid-call, for listening and for speaking. |
| N06 | `06-barge-in.wav` | 10 | 2.47 | 1:46.6 | And if you talk over it, it stops and listens. |
| N07 | `07-architecture.wav` | 68 | 23.96 | 1:54.6 | Twilio ConversationRelay handles the call: speech to text, text to speech, interruptions and the keypad. Each turn goes over a WebSocket to the server, where Claude streams its reply and calls tools on the chama's ledger. The money rules live in code, not in the prompt. For a loan, the server places a second call through Twilio, and the guarantor's answer goes straight into the borrower's live call. |
| N08 | `08-speed.wav` | 28 | 8.75 | 2:19.1 | In our local tests, the server usually had its first spoken words ready in under a second. Before any lookup, Chama Line says a few words first. |
| N09 | `09-close.wav` | 27 | 7.87 | 2:29.3 | Chama Line. Any phone, and a guarantor who can say yes in the middle of your call. Try it on the demo page, or call the number. |
| | **Total narration** | | **92.2** | | |

## Does it fit under 2:50?

Narration and call audio never overlap. The narrator stops while a call is heard. So the film's length is the sum of the parts:

| Part | Seconds |
|---|---|
| Narration (measured above) | 92.2 |
| Breaths after each narration clip (0.5 s each) | 4.5 |
| Real call footage slots (target cut lengths) | 61.0 |
| Silent holds (cards, end card) | 3.0 |
| **Planned total** | **160.7 = 2:40.7** |

That leaves **9.3 s of headroom** before 2:50, and 19.3 s before the hard 3:00 limit. The footage targets are the only estimates: if a real take runs long, trim dead air first, then the longest slot. Don't speed up the narration.

## Full timeline

| Beat | From | To | Length (s) | Kind | What |
|---|---|---|---|---|---|
| F1 | 0:00.0 | 0:13.0 | 13.0 | **REAL CALL FOOTAGE** | Cold open: loan request, then the guarantor's phone rings mid-call and is answered |
| N01 | 0:13.0 | 0:31.8 | 18.8 | narration | Title, then the problem |
| N02 | 0:31.8 | 0:39.0 | 7.2 | narration | Back to the start of the call |
| F2 | 0:39.0 | 0:48.0 | 9.0 | **REAL CALL FOOTAGE** | PIN on the keypad, balance |
| N03 | 0:48.0 | 0:56.0 | 8.0 | narration | Freeze frame: both phones, phone 2 ringing |
| F4 | 0:56.0 | 1:12.0 | 16.0 | **REAL CALL FOOTAGE** | Guarantor's call: identity, PIN, hears the request, accepts |
| F5 | 1:12.0 | 1:18.0 | 6.0 | **REAL CALL FOOTAGE** | The answer reaches the borrower's call |
| N04 | 1:18.0 | 1:27.2 | 9.2 | narration | Books: awaiting treasurer, then Approve (F6, silent) |
| N05 | 1:27.2 | 1:34.6 | 7.4 | narration | Supporting beat: Kiswahili |
| F7 | 1:34.6 | 1:46.6 | 12.0 | **REAL CALL FOOTAGE** | Kiswahili mid-call, subtitled |
| N06 | 1:46.6 | 1:49.6 | 3.0 | narration | Barge-in setup |
| F8 | 1:49.6 | 1:54.6 | 5.0 | **REAL CALL FOOTAGE** | Barge-in: it stops mid-sentence |
| N07 | 1:54.6 | 2:19.1 | 24.5 | narration | Architecture diagram (+ F9 feed cutaway) |
| N08 | 2:19.1 | 2:29.3 | 10.2 | narration | Local test card |
| N09 | 2:29.3 | 2:37.7 | 8.4 | narration | End card (+ optional F10 handset, muted) |
| END | 2:37.7 | 2:40.7 | 3.0 | card | End card hold, Built by Rytrix |


> 22 Dec: N08 re-worded to "under a second" (an independent judge measured medians of 0.92–0.93 s, so "0.7–0.9 s" was too tight) and re-generated: 8.75 s, 0.98 s shorter. It still sits in its 10.2 s slot; the film's total drops to about 2:39.7.
