// In-process event bus feeding the live ledger page over Server-Sent Events.

import type { Response } from "express";

export type CallRole = "member" | "guarantor" | "reminder";
export type Channel = "phone" | "browser" | "sim";

export type LiveEvent =
  | { type: "snapshot"; book: string; data: unknown }
  | { type: "call"; callId: string; state: "started" | "ended" | "ringing" | "no-answer"; role: CallRole; channel: Channel; direction: "inbound" | "outbound"; label: string; owner?: string }
  | { type: "transcript"; callId: string; speaker: "caller" | "agent"; text: string; lang?: string; firstWordMs?: number }
  | { type: "tool"; callId: string; name: string; ok: boolean; summary: string }
  | { type: "lang"; callId: string; lang: string }
  | { type: "sim-incoming"; pageId: string; call: { simCallId: string; role: CallRole; label: string; params: Record<string, string> } }
  | { type: "sim-cancel"; pageId: string; simCallId: string };

interface Client {
  res: Response;
  pageId?: string;
}

class Bus {
  private clients = new Set<Client>();
  private listeners = new Set<(e: LiveEvent) => void>();
  private recent: LiveEvent[] = [];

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
    for (const e of this.recent) this.write(client, e);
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
    if (e.type === "transcript" || e.type === "tool" || e.type === "call" || e.type === "lang") {
      this.recent.push(e);
      if (this.recent.length > 60) this.recent.shift();
    }
    for (const c of this.clients) this.write(c, e);
  }

  private write(c: Client, e: LiveEvent) {
    if ((e.type === "sim-incoming" || e.type === "sim-cancel") && e.pageId !== c.pageId) return;
    // Each page sees only its own demo books.
    if (e.type === "snapshot" && e.book !== `page:${c.pageId}`) return;
    c.res.write(`data: ${JSON.stringify(e)}\n\n`);
  }

  clearRecent() {
    this.recent = [];
  }
}

export const bus = new Bus();
