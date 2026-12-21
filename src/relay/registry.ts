// Live calls, so one call can reach another (the guarantor's answer reaches the borrower's call).

import type { CallContext } from "./context.ts";

export interface LiveCall {
  ctx: CallContext;
  injectEvent(text: string): void;
}

const calls = new Map<string, LiveCall>();

export const registry = {
  add(call: LiveCall) {
    calls.set(call.ctx.callId, call);
  },
  remove(callId: string) {
    calls.delete(callId);
  },
  count() {
    return calls.size;
  },
  /** Calls that can still hear news about this loan (a call saying goodbye can't). */
  watching(loanId: string): LiveCall[] {
    return [...calls.values()].filter((c) => c.ctx.watchingLoans.has(loanId) && !c.ctx.endRequested);
  },
};
