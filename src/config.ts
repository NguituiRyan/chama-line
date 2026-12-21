// Runtime configuration from environment variables. See .env.example.

const env = (k: string, d = "") => (process.env[k] ?? d).trim();

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
type Effort = (typeof EFFORTS)[number];
const effortFrom = (v: string): Effort => {
  if ((EFFORTS as readonly string[]).includes(v)) return v as Effort;
  console.warn(`[config] LLM_EFFORT="${v}" is not one of ${EFFORTS.join(", ")}; using "low".`);
  return "low";
};

const hasAnthropicCreds = Boolean(env("ANTHROPIC_API_KEY") || env("ANTHROPIC_AUTH_TOKEN") || env("ANTHROPIC_PROFILE"));

export const config = {
  port: Number(env("PORT", "8080")),
  publicUrl: env("PUBLIC_URL").replace(/\/$/, ""),

  llm: {
    // "claude" uses the Anthropic API; "scripted" is the offline rule-based brain.
    mode: (env("LLM_MODE") || (hasAnthropicCreds ? "claude" : "scripted")) as "claude" | "scripted",
    // LLM_* rather than CLAUDE_*: Claude Code and other tools export CLAUDE_* variables
    // (e.g. CLAUDE_EFFORT=xhigh), and node --env-file never overrides an existing variable.
    // Opus 5.5 at low effort measured fastest to first word on our calls (~0.6–1 s).
    model: env("LLM_MODEL", "claude-opus-5-5"),
    effort: effortFrom(env("LLM_EFFORT", "low")),
    fast: env("LLM_FAST") === "1",
  },

  twilio: {
    accountSid: env("TWILIO_ACCOUNT_SID"),
    authToken: env("TWILIO_AUTH_TOKEN"),
    apiKeySid: env("TWILIO_API_KEY_SID"),
    apiKeySecret: env("TWILIO_API_KEY_SECRET"),
    twimlAppSid: env("TWILIO_TWIML_APP_SID"),
    phoneNumber: env("TWILIO_PHONE_NUMBER"),
    validateSignatures: env("TWILIO_VALIDATE_SIGNATURES", "1") !== "0",
  },

  voice: {
    en: { code: env("LANG_EN", "en-US"), voice: env("VOICE_EN", "UgBBYS2sOqTuMpoF3BR0") },
    sw: { code: env("LANG_SW", "sw-KE"), voice: env("VOICE_SW", "UgBBYS2sOqTuMpoF3BR0-v4") },
    ttsProvider: "ElevenLabs",
    transcriptionProvider: "Deepgram",
    speechModel: env("SPEECH_MODEL", "nova-3-general"),
  },

  demo: {
    callMePrefixes: env("CALL_ME_ALLOWED_PREFIXES", "+1,+44,+254").split(",").map((s) => s.trim()).filter(Boolean),
    callMeMaxPerHour: Number(env("CALL_ME_MAX_PER_HOUR", "20")),
    maxCallSeconds: Number(env("MAX_CALL_SECONDS", "420")),
    maxSimSessions: Number(env("MAX_SIM_SESSIONS", "12")),
  },
};

export const twilioEnabled = () => Boolean(config.twilio.accountSid && config.twilio.authToken && config.publicUrl);
export const browserCallingEnabled = () =>
  twilioEnabled() && Boolean(config.twilio.apiKeySid && config.twilio.apiKeySecret && config.twilio.twimlAppSid);
