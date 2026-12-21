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
  /** Only with includeInPrompt="turn-state". */
  turnState?: string;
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

/**
 * Sent when the TwiML asks for it: events="speaker-events" gives
 * name "agentSpeaking" / "clientSpeaking" with value "on" / "off";
 * "config-updated" gives name "configUpdated".
 */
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

const str = (v: unknown): v is string => typeof v === "string";
const optStr = (v: unknown) => v === undefined || v === null || typeof v === "string";

/**
 * Parses one socket frame. Anything malformed (bad JSON, wrong field types,
 * a setup whose parameters aren't strings) is dropped here, so a bad frame
 * from the public simulator socket can never throw inside a call.
 */
export function parseInbound(raw: string): InboundMessage | null {
  let msg: Record<string, unknown>;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    msg = v as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (msg.type) {
    case "setup": {
      const p = msg.customParameters;
      if (p !== undefined && p !== null && (typeof p !== "object" || Array.isArray(p) || !Object.values(p).every(str))) return null;
      for (const k of ["sessionId", "callSid", "accountSid", "from", "to", "direction", "callerName", "callType", "callStatus", "forwardedFrom", "parentCallSid"]) {
        if (!optStr(msg[k])) return null;
      }
      return msg as unknown as SetupMessage;
    }
    case "prompt":
      if (!str(msg.voicePrompt) || !optStr(msg.lang) || (msg.last !== undefined && typeof msg.last !== "boolean")) return null;
      return msg as unknown as PromptMessage;
    case "interrupt":
      if (!optStr(msg.utteranceUntilInterrupt)) return null;
      return msg as unknown as InterruptMessage;
    case "dtmf":
      return str(msg.digit) ? (msg as unknown as DtmfMessage) : null;
    case "error":
      return { type: "error", description: str(msg.description) ? msg.description : JSON.stringify(msg.description ?? "") };
    case "info":
      return { type: "info", name: str(msg.name) ? msg.name : undefined, value: msg.value };
    default:
      // Unknown types (newer Twilio messages) are ignored, not errors.
      return null;
  }
}
