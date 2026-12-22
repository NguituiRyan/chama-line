# Going live: from a Twilio account to "ready to submit"

**Starts when:** Ryan has an upgraded Twilio account with credit (the USD 25 promo code redeemed, or a top-up).
**Ends when:** everything for the Devpost form exists, and SUBMISSION.md has no ⟨placeholders⟩ left.

Everything else is already built and tested offline (`npm test`), with the real model (`npm run smoke`, `npm run mixing`), and as a deploy package (`npm run package`). The steps below connect the numbers, check the real line, record real calls and submit.

**Who:** **Ryan** for anything in the Twilio Console, Azure sign-in, money or Devpost. **Claude** for commands, settings, checks and edits, run in a session with Ryan present.
**Total:** about 4 to 5 hours, best split over two days (steps 1–7, then 8–10).

## Ryan's part, in full (the rest is Claude's)

One Twilio account serves both of Ryan's entries (Chama Line and Babu Kobe), so steps 1–3 and the API key are done once.

1. **Upgrade** (Console banner → Upgrade → payment details → Redeem promo code). Switch Auto-recharge off. Nothing is charged beyond the code.
2. **Accept the AI/ML addendum**: Voice → Settings → Privacy & Security → Save. (Step 1 below.)
3. **Geo permissions**: Voice → Settings → Geo permissions → tick Kenya. (Step 2.)
4. **Buy one US local number** with Voice ($1.15 a month, from the credit). (Step 2.)
5. **Create an API key**: Account → API keys & tokens → Create API key, type Standard. (Step 3.)
6. **Paste five values into `twilio-voice/.env`**, never into a chat:

   | Variable | From |
   |---|---|
   | `TWILIO_ACCOUNT_SID` | Console home → Account Info (`AC…`) |
   | `TWILIO_AUTH_TOKEN` | Console home → Account Info |
   | `TWILIO_API_KEY_SID` | the API key (`SK…`) |
   | `TWILIO_API_KEY_SECRET` | the API key's secret (shown once) |
   | `TWILIO_PHONE_NUMBER` | the number (`+1…`) |

7. **Azure**: activate Azure for Students with a student email (no card), then run `az login` when Claude asks. (Step 5.)
8. **Make the test calls** in step 6 and **record the takes** in step 8.
9. **Paste into Devpost and submit** (step 10).

**Costs:** the number $1.15 a month; browser or US calls about $0.08 a minute (ConversationRelay is $0.07 of it); "Call me" to a Kenyan mobile about $0.46 a minute, rounded up per minute; Azure B1 about $13 a month of student credit, shared with Babu Kobe. The $25 code covers about 300 browser-test minutes.

| # | Step | Who | Time |
|---|---|---|---|
| 1 | Accept the AI/ML addendum | Ryan | 2 min |
| 2 | Buy the number; allow Kenya calls | Ryan | 10 min |
| 3 | API key (Ryan); TwiML App and number webhooks (Claude, through the Twilio API) | Ryan, Claude | 15 min |
| 4 | Set the env vars | Claude (Ryan pastes the secrets) | 10 min |
| 5 | Deploy | Claude (Ryan signs in to Azure) | 20 min |
| 6 | Live test checklist | Ryan calls, Claude watches the logs | 45 min |
| 7 | Pick the ElevenLabs voices on a real line | Ryan listens, Claude sets them | 30 min |
| 8 | Record the real call footage | Ryan | 60–90 min |
| 9 | Secrets and personal-email audit | Claude | 15 min |
| 10 | Paste into Devpost | Ryan | 30 min |

---

## 1. Accept the AI/ML features addendum (Ryan, 2 min)

ConversationRelay refuses calls until this is accepted.

- Twilio Console → **Voice → Settings → Privacy & Security** → **Predictive and Generative AI/ML Features Addendum** → accept → **Save**. (In the legacy Console it is under Voice → Settings → General.) Without it, calls fail with error 95250.
- Done when the setting shows as enabled. ConversationRelay costs about USD 0.07 a minute on top of the call itself.

## 2. Buy the number and allow Kenya (Ryan, 10 min)

- Console → **Phone Numbers → Manage → Buy a number**. Country **United States**, capability **Voice**. Any local number will do (about USD 1.15 a month). A Kenyan +254 number needs a regulatory bundle that takes days, so don't wait for one.
- Console → **Voice → Settings → Geo permissions**: tick **Kenya**, plus the United States/Canada and the United Kingdom. "Call me", reminder calls and guarantor calls to +254 phones fail without this.
- Console → **Billing**: set a low-balance alert (e.g. USD 5) to Ryan's email.

## 3. API key, TwiML App and webhooks (Ryan: the key; Claude: the rest; 15 min)

Ryan creates the API key (item 1) and pastes the values into `.env`. Claude then creates the TwiML App and sets the number's webhooks (items 2–3) through the Twilio REST API with those credentials; the Console clicks below are the manual fallback.

Use the host name from step 5 (`https://chamaline-<suffix>.azurewebsites.net`). Do step 5's `az webapp create` first if it doesn't exist yet. Every URL below uses **HTTP POST**.

1. **API key** (browser calling): Console → **Account → API keys & tokens → Create API key**, type **Standard**, name `chamaline`. Copy the **SID** (`SK…`) and the **secret**. The secret is shown only once.
2. **TwiML App** (browser calling): Console → **Voice → Manage → TwiML Apps → Create new TwiML App**, name `Chama Line browser`.
   - Voice request URL: `https://<host>/twiml/inbound`
   - Voice fallback URL: `https://<host>/twiml/fallback`
   - Status callback: leave empty.
   - Copy the App SID (`AP…`).
3. **The number**: Console → **Phone Numbers → Active numbers → (the number) → Voice configuration**.
   - Configure with: **Webhook, TwiML Bin, Function, Studio Flow, Proxy Service**.
   - **A call comes in:** Webhook `https://<host>/twiml/inbound`.
   - **Primary handler fails:** `https://<host>/twiml/fallback`. It says "Sorry, Chama Line is having trouble right now" and hangs up, rather than leaving a dead line.
   - **Call status changes:** leave empty. Outbound calls (guarantor, reminder, "call me") set their own status callback to `/twiml/status` when they are placed.
4. From **Account → API keys & tokens**, copy the **Account SID** (`AC…`) and **Auth Token**.

## 4. Set the env vars (Claude, Ryan pastes the secrets; 10 min)

- Ryan pastes the six Twilio values from step 3 and the number into a local `.env.azure.json`. It is git-ignored by the `.env.*` rule.
- Claude runs DEPLOY.md §2 with `--settings @.env.azure.json`, so no secret is typed into a shell or a chat.
- Settings that matter on the live line:
  - `PUBLIC_URL` must be exactly the https host, with no trailing slash. Twilio signatures are checked against it, so if it is wrong, every call gets a 403.
  - `TWILIO_VALIDATE_SIGNATURES=1`. Only switch it to 0 for a few minutes while debugging a 403, and back to 1 straight after.
  - `CALL_ME_ALLOWED_PREFIXES=+1,+44,+254` and `CALL_ME_MAX_PER_HOUR=20` cap what judges can make the line dial.

## 5. Deploy (Claude, Ryan signs in to Azure; 20 min)

DEPLOY.md §1–3: resource group `rytrix-hackathons`, the shared B1 plan `rytrix-voice-plan` (East US, Linux), web app `chamaline-<suffix>` on Node 22 LTS. WebSockets on, Always On on, startup `npm start`, health check `/healthz`. Then `npm run package` and `az webapp deploy`.

Then, from Ryan's machine:

```bash
npm run check:live -- https://chamaline-<suffix>.azurewebsites.net
```

Every line must say PASS. The check covers:
- health, with Claude as the brain and no backup active;
- Twilio and browser calling switched on, and the number set;
- the footer and the 404 page;
- unsigned or forged webhooks refused, and an unsigned `/relay` socket refused with a 403;
- WebSockets getting through Azure.

## 6. Live test checklist (Ryan calls, Claude tails the logs; 45 min)

Claude runs `az webapp log tail …` throughout. Do these in order, and press **Reset my demo chama** between them. Note anything odd with the time it happened.

**If every call fails right after it connects, in English too:** every TwiML response carries both language blocks, so a Kiswahili voice Twilio rejects breaks all calls. Set `VOICE_SW` to the English voice ID without `-v4`, retest, and then choose a valid Kiswahili voice in step 7.

- [ ] **Browser call.** On the demo page, pick Wanjiru and press **Call Chama Line**. The welcome is heard within about 2 s. Type 1234 on the keypad, then ask "What's my balance?". The amounts match the books.
- [ ] **Phone call.** From a mobile, dial the number. A caller ID that matches no member is asked who they are. Say "I'm Wanjiru Kamau", give PIN 1234, and get the balance.
  - Expected: **this call does not appear on the demo page.** Dialling in uses a separate demo chama tied to the caller's number. The page says so next to the number.
- [ ] **"Call me".** Enter Ryan's +254 number and pick a member. The phone rings within about 10 s, and the call works.
  - Expected: **this call shows in full in the page's live feed** and changes the page's books. This is the way to watch a phone call live.
- [ ] **Hold.** During a browser call as Wanjiru, press **Remind** next to Mutua, answer phone 2 and talk for more than 40 s. Phone 1 must not say "Are you still there?" while it is on hold.
- [ ] **Guarantor call-out.** As Wanjiru, borrow 30,000 over 3 months with Akinyi as guarantor. Phone 2 on the page rings **with Akinyi's name and lines shown**. As Akinyi, answer, give PIN 2468 and accept. Wanjiru hears "Good news…" **only after Akinyi's call has ended**, with no overlapping voices. The loan shows *awaiting treasurer*.
- [ ] **Kiswahili.** As Mutua (PIN 1357), say "Niko na arrears ngapi?". The reply comes in Kiswahili and says *shilingi elfu kumi*. Then say "Let's switch to English". The voice and recognition switch mid-call. Do the same in the other direction with Wanjiru: "Tuongee Kiswahili".
  - **Watch recognition quality.** Deepgram `nova-3-general` with `sw-KE` is unverified. If Kiswahili comes out garbled or empty in the logs (`[relay] prompt …`), try, one at a time:
    1. `LANG_SW=sw`
    2. `SPEECH_MODEL_SW=nova-3`
    3. `STT_PROVIDER_SW=Google` with `SPEECH_MODEL_SW=long`

    These are all app settings, so no code change is needed. Then record the result in SUBMISSION.md (Challenges).
- [ ] **Interruption.** Ask "Tell me everything about my account", and talk over the reply after a few words. The voice stops at once, and the next reply doesn't repeat what was already said.
- [ ] **Wrong PIN.** Give three wrong PINs. The call says it's locked and ends, and the treasurer's inbox shows the lock.
- [ ] **Silence.** After a reply, say nothing. "Are you still there?" comes at about 20 s, then a goodbye and hang-up after a further 20 s of silence. Check that it doesn't fire while Chama Line is still talking (a long reply). If it does, set `IDLE_MS_PER_CHAR=90`, or `RELAY_SPEAKER_EVENTS=1`.
- [ ] **Signature validation is on.** `check:live` already proved unsigned requests get a 403. Also confirm that the calls above worked, so real Twilio signatures pass.
- [ ] **Latency spot check.**
  1. Make one browser call, recorded in OBS as in step 8.
  2. Afterwards, in Audacity, measure 5 turns: from the end of the caller's words to the start of Chama Line's voice.
  3. Write down the median, and the server's "first word … (server)" badge for the same turns.
  4. Add both to SUBMISSION.md (Challenges, What I learned). Use only these measured numbers.
- [ ] **Health after the run.** `GET /healthz` shows `backupActive: false`. If the offline backup took a turn, find out why from the logs before recording.

## 7. Pick the ElevenLabs voices on a real line (Ryan listens, Claude sets them; 30 min)

Right now both languages use the same ElevenLabs voice ID: Kiswahili just adds the `-v4` model suffix. A separate Kiswahili voice is a choice to make here, by ear, on a real call.

1. From Twilio's ConversationRelay voice list (twilio.com/docs/voice/conversationrelay/voice-configuration), shortlist 3 ElevenLabs voices: warm, clear and unhurried. Prefer East African or neutral accents.
2. For each voice:
   - Claude sets `VOICE_EN=<id>` and `VOICE_SW=<id>-v4` (`az webapp config appsettings set …`), and the app restarts in about 30 s.
   - Ryan makes one browser call in English and one in Kiswahili, using the same two lines each time: "What's my balance?" / "Niko na arrears ngapi?".
   - Listen for: numbers spoken correctly ("shilingi elfu kumi"), names (Wanjiru, Akinyi, Kilonzo), the pace, and whether the Kiswahili sounds native.
3. Keep the best pair, and write the IDs in `.env.example` as the defaults (Claude commits that).

## 8. Record the real call footage (Ryan; 60–90 min)

The exact takes, cast, screen layout, OBS settings and checks are in **`video/SHOTLIST.md`**. The script they fill is **`video/SCRIPT.md`**.

- **Screen and audio:**
  - OBS at 1920×1080, 30 fps.
  - Separate audio tracks: Track 2 is desktop audio (Chama Line and the ringtone), Track 3 is the mic.
  - Wear headphones, so the agent's voice doesn't leak into the mic.
  - Use a clean Chrome profile with notifications off.
  - The page header must show **Claude Opus 5.5** and **Twilio live** before recording. If it says Simulator, don't record.
- **The first 10–15 seconds** (the rules' advice is a live call in the first 10 to 15 seconds):
  - the cold open is real call audio: Wanjiru asks for the loan and names Akinyi;
  - Chama Line says it's calling her now;
  - **phone 2 rings** on the page;
  - all within 13 s.
  - Record the whole of Take 1 and cut the cold open from it. No title card comes first.
- **Scenes to capture:**
  - **Take 1:** the loan and the guarantor call, end to end, ending with the treasurer pressing **Approve**. Do 2–3 takes.
  - **Take 2:** Kiswahili with a mid-call switch.
  - **Take 3:** a barge-in.
  - **Take 4 (optional):** a real handset dialling the number.
  - **Take 5:** silent screen cutaways (the books, the members table).
- **After each take:** check `/healthz` (no backup turns), and copy the Live call feed text for the subtitles. Every Kiswahili line gets English subtitles.
- **Honesty rules:** browser calls are labelled as browser calls, never "phone calls". Only audio from real Twilio calls goes in the call slots.

## 9. Final secrets and personal-email audit (Claude; 15 min)

Run in the repo before it goes public. Each command must print nothing unless noted.

```bash
git ls-files | grep -E '(^|/)\.env' | grep -v '\.env\.example$'          # no env files tracked
git grep -nE 'sk[-]ant|AC[0-9a-f]{32}|SK[0-9a-f]{32}|AP[0-9a-f]{32}' $(git rev-list --all) | head   # no keys in any commit
git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u                  # only the noreply address (and GitHub's)
git grep -nE '@gmail|@yahoo|@outlook|\+2547[0-9]{8}' | grep -v 'test/\|seed.ts\|712345678'   # no personal email or real phone numbers (+254712345678 is the format example)
```

- `.env.example` has placeholders only.
- The repo's About section shows the MIT licence.
- The README's "Try it" links point at the live URL.
- The YouTube description, Devpost text and video frames show no email address, real phone number or Twilio Console page with account SIDs. Blur any of these in the edit.
- Rotate the Anthropic key if it was ever pasted anywhere public.
- The repo is already public (`NguituiRyan/chama-line`): run this audit again before every push after go-live.

## 10. Paste into Devpost (Ryan; 30 min)

Everything is drafted in **SUBMISSION.md**. Before pasting, Claude:
1. **Kiswahili:** checks the step 6 result. If recognition had to move from Deepgram to Google, it changes "Deepgram" in *How I built it*.
2. **Timing:** adds the measured live-line timing from step 6 to *Challenges* and *What I learned*, one sentence each, using only the measured numbers.
3. Fills the last ⟨placeholders⟩: the live URL, the number, the repo URL and the video link.

Then Ryan pastes field by field:

- project name, elevator pitch, Track 1;
- About (Inspiration · What it does · How I built it · Challenges · Accomplishments · What I learned · What's next);
- Built with;
- Try it out: the live URL, the phone number, the repo;
- the video (YouTube, public or unlisted, under 3:00);
- the image `docs/architecture.png`;
- testing instructions for judges: copy the "Testing instructions" block in SUBMISSION.md.

**Ryan** submits as an individual, by Sat 23 Jan 20:00 EAT. The hard deadline is Tue 26 Jan 04:00 EAT.

After submitting:
- keep the line callable until **17 Feb 04:00 EAT**;
- top up Twilio (about USD 10–20) when the promo credit ends on 26 Jan;
- keep the Azure plan running.
