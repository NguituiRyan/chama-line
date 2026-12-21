// Twilio ConversationRelay WebSocket protocol
// https://www.twilio.com/docs/voice/conversationrelay/websocket-messages

export interface SetupMessage {
  type: "setup";
  sessionId: string;
  callSid: string;
  accountSid?: string;
  parentCallSid?: string;
  from: string;
  to: string;
  forwardedFrom?: string;
  callType?: string;
  callerName?: string;
  direction: string;
  callStatus?: string;
  customParameters?: Record<string, string>;
}

export interface PromptMessage {
  type: "prompt";
  voicePrompt: string;
  lang?: string;
  last?: boolean;
}

export interface InterruptMessage {
  type: "interrupt";
  utteranceUntilInterrupt?: string;
  durationUntilInterruptMs?: number;
}

export interface DtmfMessage {
  type: "dtmf";
  digit: string;
}

export interface ErrorMessage {
  type: "error";
  description: string;
}

export interface InfoMessage {
  type: "info";
  name?: string;
  value?: unknown;
}

export type InboundMessage = SetupMessage | PromptMessage | InterruptMessage | DtmfMessage | ErrorMessage | InfoMessage;

export type OutboundMessage =
  | { type: "text"; token: string; last: boolean; lang?: string; interruptible?: boolean; preemptible?: boolean }
  | { type: "play"; source: string; loop?: number; preemptible?: boolean; interruptible?: boolean }
  | { type: "sendDigits"; digits: string }
  | {
      type: "language";
      ttsLanguage: string;
      transcriptionLanguage: string;
      ttsProvider?: string;
      voice?: string;
      transcriptionProvider?: string;
      speechModel?: string;
      hints?: string;
    }
  | { type: "end"; handoffData?: string };

export function parseInbound(raw: string): InboundMessage | null {
  try {
    const msg = JSON.parse(raw) as { type?: unknown };
    if (!msg || typeof msg.type !== "string") return null;
    return msg as InboundMessage;
  } catch {
    return null;
  }
}
