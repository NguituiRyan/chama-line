// Live calls, so one call can reach another (the guarantor's answer reaches the borrower's call).

import type { CallContext } from "./context.ts";

export interface LiveCall {
  ctx: CallContext;
  injectEvent(text: string): void;
  /** The demo page this call belongs to, if any. */
  owner?: string;
  /** Order in which calls started (higher is newer). */
  seq: number;
}

const calls = new Map<string, LiveCall>();
let nextSeq = 0;

export const registry = {
  add(call: Omit<LiveCall, "seq">): LiveCall {
    const live = { ...call, seq: ++nextSeq };
    calls.set(call.ctx.callId, live);
    return live;
  },
  remove(callId: string) {
    calls.delete(callId);
  },
  count() {
    return calls.size;
  },
  /**
   * True while a newer call on the same demo page is live. The page answers
   * phone 2 (a guarantor or reminder call) by putting phone 1 on hold, so
   * phone 1's caller is waiting, not silent.
   */
  heldByNewerCall(callId: string): boolean {
    const me = calls.get(callId);
    if (!me?.owner) return false;
    for (const c of calls.values()) if (c !== me && c.owner === me.owner && c.seq > me.seq) return true;
    return false;
  },
  /** Calls that can still hear news about this loan (a call saying goodbye can't). */
  watching(loanId: string): LiveCall[] {
    return [...calls.values()].filter((c) => c.ctx.watchingLoans.has(loanId) && !c.ctx.endRequested);
  },
};
