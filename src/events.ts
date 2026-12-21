// In-process event bus feeding the live ledger page over Server-Sent Events.

import type { Response } from "express";

export type CallRole = "member" | "guarantor" | "reminder";
export type Channel = "phone" | "browser" | "sim";

export type LiveEvent =
  | { type: "snapshot"; book: string; data: unknown }
  | { type: "call"; callId: string; state: "started" | "ended" | "ringing" | "no-answer"; role: CallRole; channel: Channel; direction: "inbound" | "outbound"; label: string; owner?: string }
  | { type: "transcript"; callId: string; speaker: "caller" | "agent"; text: string; lang?: string; firstWordMs?: number; owner?: string }
  | { type: "tool"; callId: string; name: string; ok: boolean; summary: string; owner?: string }
  | { type: "lang"; callId: string; lang: string; owner?: string }
  | { type: "sim-incoming"; pageId: string; call: { simCallId: string; role: CallRole; label: string; params: Record<string, string> } }
  | { type: "sim-cancel"; pageId: string; simCallId: string }
  /** A real (Twilio) call is about to ring this page's browser phone: who it is for, so the page shows the right lines. */
  | { type: "call-ringing"; pageId: string; callSid: string; role: CallRole; memberId?: string; lang: string; label: string };

/** "+254712345678" -> "+254 ••• ••• 78": enough to recognise your own number, not to read someone else's. */
export function maskNumber(from: string | undefined): string {
  if (!from) return "";
  if (from.startsWith("client:")) return "a browser";
  const d = from.replace(/\D/g, "");
  if (d.length < 6) return "a caller";
  const cc = /^[17]/.test(d) ? d.slice(0, 1) : /^(20|27|3\d|4\d|5[1-8]|6[0-6]|8[1-6]|9[0-58])/.test(d) ? d.slice(0, 2) : d.slice(0, 3);
  return `+${cc} ••• ••• ${d.slice(-2)}`;
}

interface Client {
  res: Response;
  pageId?: string;
}

/**
 * Every page sees its own calls in full. Other visitors' calls show only as an
 * anonymous line (no names, numbers, words or tool results), and nothing is
 * replayed to a page that connects later.
 */
class Bus {
  private clients = new Set<Client>();
  private listeners = new Set<(e: LiveEvent) => void>();

  attach(res: Response, pageId?: string, initial?: LiveEvent[]) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const client: Client = { res, pageId };
    this.clients.add(client);
    for (const e of initial ?? []) this.write(client, e);
    const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
    res.on("close", () => {
      clearInterval(ping);
      this.clients.delete(client);
    });
  }

  on(fn: (e: LiveEvent) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(e: LiveEvent) {
    for (const fn of this.listeners) fn(e);
    for (const c of this.clients) this.write(c, e);
  }

  private write(c: Client, e: LiveEvent) {
    const mine = Boolean(c.pageId);
    switch (e.type) {
      case "sim-incoming":
      case "sim-cancel":
      case "call-ringing":
        if (e.pageId !== c.pageId) return;
        break;
      case "snapshot": // each page sees only its own demo books
        if (e.book !== `page:${c.pageId}`) return;
        break;
      case "transcript":
      case "tool":
      case "lang":
        if (!mine || e.owner !== c.pageId) return;
        break;
      case "call":
        if (!mine || e.owner !== c.pageId) {
          const { owner: _owner, ...rest } = e;
          return this.send(c, { ...rest, label: e.state === "ended" ? e.label : "another visitor" });
        }
        break;
    }
    this.send(c, e);
  }

  private send(c: Client, e: LiveEvent) {
    c.res.write(`data: ${JSON.stringify(e)}\n\n`);
  }
}

export const bus = new Bus();
