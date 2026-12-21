// Keeps a live call talking if the Claude API fails (outage, rate limit, credit
// running out during judging). A turn that errors, or says nothing for too
// long, is re-run on the offline brain before the caller has heard a word; a
// short circuit breaker then keeps later turns on the backup until Claude is
// worth trying again. A turn that fails after words were spoken is not
// retried (the caller would hear two answers); the session apologises instead.

import Anthropic from "@anthropic-ai/sdk";
import { isAbort, type Llm, type LlmRequest, type LlmResult, type LlmStream } from "./llm.ts";

export interface FallbackOptions {
  /** Give up on the primary if it has produced neither words nor a finished turn by then. */
  firstEventMs?: number;
  /** How long to stay on the backup after an ordinary failure. */
  coolOffMs?: number;
  /** How long to stay on the backup after an auth, permission or billing failure. */
  longCoolOffMs?: number;
  now?: () => number;
}

class PrimaryStalled extends Error {
  constructor() {
    super("primary brain said nothing in time");
    this.name = "PrimaryStalled";
  }
}

/** Failures that won't fix themselves in seconds: bad key, no permission, no credit. */
function isLasting(err: unknown): boolean {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return true;
  return err instanceof Anthropic.BadRequestError && /credit|billing|balance/i.test(err.message);
}

export class FallbackLlm implements Llm {
  readonly name: string;
  private downUntil = 0;
  private readonly firstEventMs: number;
  private readonly coolOffMs: number;
  private readonly longCoolOffMs: number;
  private readonly now: () => number;

  constructor(
    private primary: Llm,
    private backup: Llm,
    opts: FallbackOptions = {},
  ) {
    this.name = `${primary.name} (offline brain as backup)`;
    this.firstEventMs = opts.firstEventMs ?? 9_000;
    this.coolOffMs = opts.coolOffMs ?? 45_000;
    this.longCoolOffMs = opts.longCoolOffMs ?? 10 * 60_000;
    this.now = opts.now ?? Date.now;
  }

  /** True while turns are going to the backup. */
  get degraded() {
    return this.now() < this.downUntil;
  }

  stream(req: LlmRequest): LlmStream {
    const handlers: Array<(d: string) => void> = [];
    const emit = (d: string) => handlers.forEach((fn) => fn(d));
    let aborted = false;

    if (this.degraded) {
      const s = this.backup.stream(req);
      s.onText(emit);
      return { onText: (fn) => void handlers.push(fn), final: () => s.final(), abort: () => s.abort() };
    }

    let current = this.primary.stream(req);
    let spoke = false;
    let lastEvent = this.now();
    current.onText((d) => {
      spoke = true;
      lastEvent = this.now();
      emit(d);
    });

    const runPrimary = (): Promise<LlmResult> =>
      new Promise((resolve, reject) => {
        // Only a silent start counts as a stall; once words flow, let the turn finish.
        const timer = setInterval(() => {
          if (!spoke && this.now() - lastEvent > this.firstEventMs) {
            clearInterval(timer);
            current.abort();
            reject(new PrimaryStalled());
          }
        }, 250);
        current.final().then(
          (r) => (clearInterval(timer), resolve(r)),
          (e) => (clearInterval(timer), reject(e)),
        );
      });

    return {
      onText: (fn) => void handlers.push(fn),
      abort: () => {
        aborted = true;
        current.abort();
      },
      final: async () => {
        try {
          return await runPrimary();
        } catch (err) {
          const stalled = err instanceof PrimaryStalled;
          if (aborted || (!stalled && isAbort(err)) || spoke) throw err;
          this.downUntil = this.now() + (isLasting(err) ? this.longCoolOffMs : this.coolOffMs);
          console.warn(`[brain] ${this.primary.name} failed (${err instanceof Error ? err.message.slice(0, 160) : "error"}); using ${this.backup.name} for now`);
          current = this.backup.stream(req);
          current.onText(emit);
          return current.final();
        }
      },
    };
  }
}
