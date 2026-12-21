import type { Lang } from "../chama/money.ts";
import type { CallRole, Channel } from "../events.ts";
import type { Route } from "../telephony.ts";

export interface CallContext {
  callId: string;
  role: CallRole;
  channel: Channel;
  from: string;
  lang: Lang;
  /** Member this call is expected to be with: outbound callee, or the member picked on the demo page. */
  expectedMemberId?: string;
  /** Member whose phone number matches caller ID. */
  callerIdMemberId?: string;
  verifiedMemberId?: string;
  pinAttempts: number;
  locked: boolean;
  /** Guarantor calls: the loan being asked about. */
  loanId?: string;
  /** Member line: loans this call is waiting on a guarantor for. */
  watchingLoans: Set<string>;
  /** When this call started waiting on a guarantor's phone call (the member was asked to hold). */
  awaitingGuarantorSince?: number;
  /** Demo: where to ring guarantors and reminders (browser phone, simulated phone, judge's mobile). */
  route: Route;
  greeting: string;
  endRequested?: { reason: string };
}

/** What tools may ask of the live call. */
export interface SessionApi {
  ctx: CallContext;
  /** The demo books this call belongs to; outbound calls it places carry the same key. */
  book: string;
  setLanguage(lang: Lang): void;
  /**
   * Runs `fn` once this call has closed. If the call is still going after `maxWaitMs`,
   * `fn` runs as soon as this call's voice is quiet and no reply is being written.
   * The guarantor's answer waits for this, so two Chama Line voices never talk at once.
   */
  afterCall(fn: () => void, maxWaitMs?: number): void;
}
