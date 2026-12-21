# Deploying Chama Line

Main host: **Azure App Service** (Linux, Node 22 LTS, East US), paid from the Azure for Students credit. One **B1** plan, `rytrix-voice-plan` in resource group `rytrix-hackathons`, is shared by both hackathon entries. Fallback: **Render**, using `render.yaml`.

Why East US: Twilio's ConversationRelay runs in its US East region by default, and the Claude API is in the US. A server next to both keeps the time to first word low. Kenya-to-US adds network delay to the phone call either way.

The app needs:
- **WebSockets** for `/relay` (Twilio) and `/sim` (the demo page).
- **Always On**, so Twilio's first webhook never hits a sleeping app.
- **`PUBLIC_URL`**: the app's own `https://` address with no trailing slash, e.g. `https://chamaline-abc123.azurewebsites.net`. Twilio signatures are checked against it, and the TwiML points Twilio's WebSocket at `wss://<same host>/relay`. If it is wrong, every call is rejected with a 403.
- **`PORT`**: set by App Service itself. The server listens on `process.env.PORT` (8080 when unset). Don't set it yourself.

Commands are for **Git Bash** (the `\` at line ends continues a command). Replace every `<...>` placeholder. Never commit real values.

## 1. Azure: one-time setup (about 10 minutes)

```bash
az login
az account set --subscription "<AZURE_FOR_STUDENTS_SUBSCRIPTION_ID>"

# Skip these two if the other entry already made them.
az group create --name rytrix-hackathons --location eastus
az appservice plan create --name rytrix-voice-plan --resource-group rytrix-hackathons \
  --location eastus --is-linux --sku B1

# The web app. Pick a short random suffix, e.g. chamaline-k7q2.
az webapp create --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --plan rytrix-voice-plan --runtime "NODE:22-lts"

az webapp config set --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --web-sockets-enabled true --always-on true --startup-file "npm start" \
  --min-tls-version 1.2 --ftps-state Disabled
az webapp config set --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --generic-configurations '{"healthCheckPath": "/healthz"}'
az webapp update --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --https-only true --client-affinity-enabled false
az webapp log config --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --docker-container-logging filesystem
```

## 2. Settings: every environment variable

Fill in the Twilio values from GO-LIVE.md steps 2 and 3. The first two lines below are the only ones that differ per entry.

```bash
az webapp config appsettings set --name chamaline-<suffix> --resource-group rytrix-hackathons --settings \
  PUBLIC_URL="https://chamaline-<suffix>.azurewebsites.net" \
  ANTHROPIC_API_KEY="<ANTHROPIC_API_KEY>" \
  LLM_MODE=claude LLM_MODEL=claude-opus-5-5 LLM_EFFORT=low LLM_FAST=0 \
  TWILIO_ACCOUNT_SID="<TWILIO_ACCOUNT_SID>" \
  TWILIO_AUTH_TOKEN="<TWILIO_AUTH_TOKEN>" \
  TWILIO_API_KEY_SID="<TWILIO_API_KEY_SID>" \
  TWILIO_API_KEY_SECRET="<TWILIO_API_KEY_SECRET>" \
  TWILIO_TWIML_APP_SID="<TWILIO_TWIML_APP_SID>" \
  TWILIO_PHONE_NUMBER="<+1XXXXXXXXXX>" \
  TWILIO_VALIDATE_SIGNATURES=1 \
  VOICE_EN="<ELEVENLABS_VOICE_ID_EN>" VOICE_SW="<ELEVENLABS_VOICE_ID_SW>" \
  LANG_EN=en-US LANG_SW=sw-KE SPEECH_MODEL=nova-3-general \
  CALL_ME_ALLOWED_PREFIXES="+1,+44,+254" CALL_ME_MAX_PER_HOUR=20 \
  MAX_CALL_SECONDS=420 MAX_SIM_SESSIONS=12 \
  IDLE_NUDGE_MS=20000 IDLE_HANGUP_MS=20000 IDLE_MS_PER_CHAR=70 IDLE_SIM=0 \
  RELAY_SPEAKER_EVENTS=0 \
  SCM_DO_BUILD_DURING_DEPLOYMENT=false
```

Until the voices are chosen (GO-LIVE step 7), use the defaults from `.env.example` for `VOICE_EN` and `VOICE_SW`.

To keep secrets out of your shell history, put the settings in a file named `.env.azure.json` instead (git-ignored by the `.env.*` rule). Use the form `[{"name": "TWILIO_AUTH_TOKEN", "value": "<...>", "slotSetting": false}, ...]`, then run `az webapp config appsettings set ... --settings @.env.azure.json`.

## 3. Deploy (about 3 minutes, every release)

The package is built locally: `dist/`, `public/`, and production `node_modules`. Nothing is compiled on the server.

```bash
npm ci
npm test
npm run package                      # -> deploy/chamaline.zip
az webapp deploy --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --src-path deploy/chamaline.zip --type zip
```

Check it:

```bash
curl -s https://chamaline-<suffix>.azurewebsites.net/healthz
# {"ok":true,"calls":0,"books":0,"brain":"claude:claude-opus-5-5 (offline brain as backup)","backupActive":false}
az webapp log tail --name chamaline-<suffix> --resource-group rytrix-hackathons
```

The startup log prints `brain:`, `twilio: on, <number>, public <PUBLIC_URL>` and `browser: Voice SDK calling on`. If it says `twilio: off`, `PUBLIC_URL` or a Twilio credential is missing.

### Plan B: build on the server

If the zip route ever fails, let App Service build from source instead:

```bash
az webapp config appsettings set --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --settings SCM_DO_BUILD_DURING_DEPLOYMENT=true
git archive --format zip --output deploy-src.zip HEAD
az webapp deploy --name chamaline-<suffix> --resource-group rytrix-hackathons \
  --src-path deploy-src.zip --type zip
```

Oryx runs `npm install` and `npm run build` (typecheck, server bundle, web bundle), then the startup command `npm start`.

## 4. After judging

```bash
az webapp stop --name chamaline-<suffix> --resource-group rytrix-hackathons
# The B1 plan bills while it exists. Delete it only when both entries are done:
# az appservice plan delete --name rytrix-voice-plan --resource-group rytrix-hackathons
```

## Render fallback

1. In Render, create a **Blueprint** from the GitHub repo. It reads `render.yaml`: one Node 22 web service in Virginia, with health check `/healthz`.
2. Fill in the `sync: false` variables in the dashboard. `PUBLIC_URL` is the service's own address, e.g. `https://chamaline.onrender.com`.
3. Point the Twilio number's voice URL, status callback and fallback, and the TwiML App's voice URL, at the Render host (GO-LIVE step 3).
4. The free plan sleeps after 15 minutes without traffic, and Twilio's first webhook to a sleeping service fails. For judging, use a paid instance, or set the repository variable `KEEPALIVE_URL` to the Render address. `.github/workflows/keepalive.yml` then fetches `/healthz` every 10 minutes. It does nothing while the variable is unset.
