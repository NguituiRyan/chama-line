// TwiML for <Connect><ConversationRelay>.
// https://www.twilio.com/docs/voice/twiml/connect/conversationrelay

import { config } from "./config.ts";
import type { Lang } from "./chama/money.ts";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const attrs = (o: Record<string, string | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}="${esc(v!)}"`)
    .join(" ");

export function wsUrl(): string {
  return `${config.publicUrl.replace(/^http/, "ws")}/relay`;
}

export function langCode(lang: Lang): string {
  return config.voice[lang].code;
}

export interface RelayTwimlOptions {
  params: Record<string, string>;
  greeting?: string;
  lang?: Lang;
  hints?: string[];
}

export function relayTwiml(o: RelayTwimlOptions): string {
  const lang = o.lang ?? "en";
  const v = config.voice;
  const relay = attrs({
    url: wsUrl(),
    welcomeGreeting: o.greeting,
    welcomeGreetingInterruptible: "any",
    language: v[lang].code,
    ttsProvider: v.ttsProvider,
    voice: v[lang].voice,
    transcriptionProvider: v.transcriptionProvider,
    speechModel: v.speechModel,
    interruptible: "any",
    dtmfDetection: "true",
    hints: o.hints?.join(","),
    events: config.relay.speakerEvents ? "speaker-events" : undefined,
  });
  const languages = (["en", "sw"] as const)
    .map(
      (l) =>
        `<Language ${attrs({
          code: v[l].code,
          ttsProvider: v.ttsProvider,
          voice: v[l].voice,
          transcriptionProvider: v.transcriptionProvider,
          speechModel: v.speechModel,
        })}/>`,
    )
    .join("");
  const params = Object.entries(o.params)
    .map(([name, value]) => `<Parameter ${attrs({ name, value })}/>`)
    .join("");
  const action = attrs({ action: `${config.publicUrl}/twiml/relay-ended` });
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Connect ${action}><ConversationRelay ${relay}>${languages}${params}</ConversationRelay></Connect></Response>`;
}

export function sayTwiml(text: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say>${esc(text)}</Say><Hangup/></Response>`;
}
