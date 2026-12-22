# Chama Line: notes for Claude

Twilio Voice AI Hackathon entry (Track 1). A bilingual (English/Swahili) voice treasurer for Kenyan chamas, on Twilio ConversationRelay + Claude. Deadline Tue 26 Jan 2027 04:00 EAT; internal submit target Sat 23 Jan. SUBMISSION.md is the form draft and GO-LIVE.md the go-live checklist. Planning notes (FACTS.md, PLAN.md) are kept locally, out of the public repo.

## Commands
- `npm run build`: typecheck + esbuild server (`dist/server.js`) + web bundle (`public/app.js`, git-ignored)
- `npm start` / `npm run dev`: serve on `PORT` (default 8080); with no keys it runs the simulator and the offline scripted brain
- `npm test`: ledger tests + end-to-end calls over `/sim` (scripted brain, no network)
- `npm run sim -- <memberId>`: terminal simulator

## Conventions
- ESM + TypeScript with `.ts` import extensions; strict, `noUncheckedIndexedAccess`.
- Money rules live in `src/chama/ledger.ts` only; tools return amounts pre-worded via `money()` so the model never does arithmetic.
- Every account tool is gated on `identify_member` (server-side, in `runTool`).
- Conversation history is append-only (Opus 5.5 preserved thinking): never trim or edit past assistant turns; interruptions are added as a note on the next user turn.
- Seeded members are fictional; `SEED_PHONES` are never dialled. No real member data or Stawi Raha code in this repo.
- Commits: author `NguituiRyan <159756169+NguituiRyan@users.noreply.github.com>`; never commit `.env`.
- Every page keeps the "Built by Rytrix" footer link.
- Nothing is submitted, registered, or paid for without Ryan's explicit yes.
