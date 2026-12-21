// Per-visitor demo books. Every browser page gets its own freshly seeded copy of
// the demo chama, and every phone number that dials in gets one too, so judges
// testing at the same time (or one after another) never disturb each other:
// the README's loan script works for every visitor, and "Reset" only resets yours.

import { bus } from "../events.ts";
import type { Ledger } from "./ledger.ts";

/** Book used when a call carries no usable key (should not happen in practice). */
export const SHARED_BOOK = "shared";

const PAGE_ID = /^[\w-]{6,64}$/;
const E164 = /^\+\d{8,15}$/;

export const pageBook = (pageId: string | undefined): string => (pageId && PAGE_ID.test(pageId) ? `page:${pageId}` : SHARED_BOOK);
export const phoneBook = (number: string | undefined): string => (number && E164.test(number) ? `tel:${number}` : SHARED_BOOK);

/** Accepts only keys this server would have made itself. */
export function validBook(key: string | undefined): string {
  if (!key) return SHARED_BOOK;
  if (key === SHARED_BOOK) return key;
  const [kind, ...rest] = key.split(":");
  const value = rest.join(":");
  if (kind === "page" && PAGE_ID.test(value)) return key;
  if (kind === "tel" && E164.test(value)) return key;
  return SHARED_BOOK;
}

interface Entry {
  ledger: Ledger;
  lastUsed: number;
  stop: () => void;
}

export interface BooksOptions {
  /** Drop a book after this long without use (it is re-seeded if the visitor comes back). */
  idleMs?: number;
  /** Keep at most this many books; the least recently used go first. */
  max?: number;
}

export class Books {
  private entries = new Map<string, Entry>();
  /** A seeded ledger for things every book shares: the rules and the member list. */
  readonly template: Ledger;
  private idleMs: number;
  private max: number;

  constructor(
    private make: () => Ledger,
    opts: BooksOptions = {},
  ) {
    this.template = make();
    this.idleMs = opts.idleMs ?? 6 * 60 * 60 * 1000;
    this.max = opts.max ?? 400;
  }

  get(key: string): Ledger {
    const k = validBook(key);
    const now = Date.now();
    let e = this.entries.get(k);
    if (!e) {
      const ledger = this.make();
      let timer: NodeJS.Timeout | null = null;
      // Push a fresh snapshot to this book's page shortly after any change.
      const off = ledger.onChange(() => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          bus.emit({ type: "snapshot", book: k, data: ledger.snapshot() });
        }, 120);
      });
      e = { ledger, lastUsed: now, stop: () => (off(), timer && clearTimeout(timer)) };
      this.entries.set(k, e);
      this.evict(now);
    }
    e.lastUsed = now;
    return e.ledger;
  }

  /** Throws the book away; the next get() re-seeds it. */
  reset(key: string): Ledger {
    const k = validBook(key);
    this.entries.get(k)?.stop();
    this.entries.delete(k);
    const ledger = this.get(k);
    bus.emit({ type: "snapshot", book: k, data: ledger.snapshot() });
    return ledger;
  }

  get size() {
    return this.entries.size;
  }

  close() {
    for (const e of this.entries.values()) e.stop();
    this.entries.clear();
  }

  private evict(now: number) {
    for (const [k, e] of this.entries) {
      if (now - e.lastUsed > this.idleMs) {
        e.stop();
        this.entries.delete(k);
      }
    }
    while (this.entries.size > this.max) {
      const oldest = [...this.entries.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
      if (!oldest) break;
      oldest[1].stop();
      this.entries.delete(oldest[0]);
    }
  }
}
