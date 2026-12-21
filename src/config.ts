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
    // Opus 5.5 at low effort measured fastest to first word on our calls (median ~0.8 s from our server in local tests).
    model: env("LLM_MODEL", "claude-opus-5-5"),
    effort: effortFrom(env("LLM_EFFORT", "low")),
    fast: env("LLM_FAST") === "1",
    /**
     * Also cache the conversation so far, not just the system prompt and tools.
     * Off by default: on our 12-turn smoke test it made first words slower, not
     * faster (median 903-1158 ms with it, 817-845 ms without), though it cut token
     * cost by about 40%. Speed matters more on a call.
     */
    cacheHistory: env("LLM_CACHE_HISTORY") === "1",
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
    // Speech recognition can differ per language (e.g. if Deepgram turns out weak
    // on Kiswahili, STT_PROVIDER_SW=Google), with no code change.
    en: {
      code: env("LANG_EN", "en-US"),
      voice: env("VOICE_EN", "UgBBYS2sOqTuMpoF3BR0"),
      stt: env("STT_PROVIDER_EN", "Deepgram"),
      speechModel: env("SPEECH_MODEL_EN", env("SPEECH_MODEL", "nova-3-general")),
    },
    sw: {
      code: env("LANG_SW", "sw-KE"),
      voice: env("VOICE_SW", "UgBBYS2sOqTuMpoF3BR0-v4"),
      stt: env("STT_PROVIDER_SW", "Deepgram"),
      speechModel: env("SPEECH_MODEL_SW", env("SPEECH_MODEL", "nova-3-general")),
    },
    ttsProvider: "ElevenLabs",
  },

  /**
   * A caller who goes quiet. ConversationRelay sends no "finished speaking"
   * event unless the TwiML asks for speaker events, so the server keeps its own
   * estimate of when Chama Line's voice stops (characters sent x IDLE_MS_PER_CHAR),
   * then asks "Are you still there?" after IDLE_NUDGE_MS of silence and says
   * goodbye and hangs up after a further IDLE_HANGUP_MS. IDLE_NUDGE_MS=0 turns it off.
   */
  idle: {
    nudgeMs: Number(env("IDLE_NUDGE_MS", "20000")),
    hangupMs: Number(env("IDLE_HANGUP_MS", "20000")),
    msPerChar: Number(env("IDLE_MS_PER_CHAR", "70")),
    /** The page's typed simulator: people read and type slowly, so it is off there by default. */
    sim: env("IDLE_SIM") === "1",
  },

  relay: {
    /** Ask Twilio for agentSpeaking/clientSpeaking events (TwiML events="speaker-events"); sharpens the silence timer. */
    speakerEvents: env("RELAY_SPEAKER_EVENTS") === "1",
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
