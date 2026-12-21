// Entry point: `npm run dev` (tsx) or `npm start` (built bundle).

import { createApp } from "./app.ts";
import { FallbackLlm } from "./agent/fallback.ts";
import { ClaudeLlm } from "./agent/llm.ts";
import { ScriptedLlm } from "./agent/scripted.ts";
import { createDemoLedger } from "./chama/seed.ts";
import { browserCallingEnabled, config, twilioEnabled } from "./config.ts";
import { telephony } from "./telephony.ts";

// On Claude, the offline brain stands by so a live call keeps talking if the API fails.
const llm = config.llm.mode === "claude" ? new FallbackLlm(new ClaudeLlm(), new ScriptedLlm()) : new ScriptedLlm();
const { server } = createApp({ makeLedger: () => createDemoLedger(), llm, telephony });

process.on("unhandledRejection", (err) => console.error("[unhandledRejection]", err));

server.listen(config.port, () => {
  console.log(`Chama Line on http://localhost:${config.port}`);
  console.log(`  brain:    ${llm.name}${config.llm.mode === "scripted" ? " (offline; set ANTHROPIC_API_KEY or LLM_MODE=claude for Claude)" : ""}`);
  console.log(`  twilio:   ${twilioEnabled() ? `on, ${config.twilio.phoneNumber || "no number"}, public ${config.publicUrl}` : "off (simulator only)"}`);
  console.log(`  browser:  ${browserCallingEnabled() ? "Voice SDK calling on" : "Voice SDK calling off"}`);
});
