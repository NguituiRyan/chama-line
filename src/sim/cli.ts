// Terminal simulator: talk to Chama Line by typing, over the same
// ConversationRelay protocol Twilio uses. No Twilio account needed.
//
//   npm run sim -- [memberId] [--url http://localhost:8080]
//
// Commands:  /dtmf 1234   keypad digits      /interrupt   barge in
//            /answer      take the guarantor or reminder call ringing on this "page"
//            /back        return to your own call      /hangup   end the current call

import readline from "node:readline";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";

const args = process.argv.slice(2);
const urlFlag = args.indexOf("--url");
const base = (urlFlag >= 0 ? args[urlFlag + 1] : undefined) ?? `http://localhost:${process.env.PORT ?? 8080}`;
const memberId = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--url") ?? "wanjiru";
const pageId = `cli${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const wsBase = base.replace(/^http/, "ws");

const c = { dim: "\x1b[2m", green: "\x1b[32m", yellow: "\x1b[33m", cyan: "\x1b[36m", reset: "\x1b[0m" };
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "you> " });

interface Line {
  name: string;
  ws: WebSocket;
  open: boolean;
  queue: string[];
}

/** Sends now, or as soon as the socket opens. */
function send(line: Line | null, msg: unknown) {
  if (!line) return print("No call is open.");
  const raw = JSON.stringify(msg);
  if (line.ws.readyState === WebSocket.OPEN) line.ws.send(raw);
  else if (line.ws.readyState === WebSocket.CONNECTING) line.queue.push(raw);
}

let active: Line | null = null;
let home: Line | null = null;
let ringing: { simCallId: string; label: string } | null = null;

function print(text: string) {
  readline.clearLine(process.stdout, 0);
  readline.cursorTo(process.stdout, 0);
  process.stdout.write(`${text}\n`);
  rl.prompt(true);
}

function dial(name: string, customParameters: Record<string, string>): Line {
  const ws = new WebSocket(`${wsBase}/sim`);
  const line: Line = { name, ws, open: false, queue: [] };
  let reply = "";
  ws.on("open", () => {
    line.open = true;
    ws.send(JSON.stringify({ type: "setup", customParameters }));
    for (const raw of line.queue.splice(0)) ws.send(raw);
  });
  ws.on("message", (data) => {
    const m = JSON.parse(data.toString()) as { type: string; token?: string; last?: boolean; ttsLanguage?: string; description?: string };
    if (m.type === "text") {
      reply += m.token ?? "";
      if (m.last && reply.trim()) {
        print(`${c.green}chama line [${name}]>${c.reset} ${reply.trim()}`);
        reply = "";
      }
    } else if (m.type === "language") print(`${c.dim}(language → ${m.ttsLanguage})${c.reset}`);
    else if (m.type === "end") print(`${c.dim}(Chama Line ended the ${name} call)${c.reset}`);
    else if (m.type === "error") print(`${c.yellow}error: ${m.description}${c.reset}`);
  });
  ws.on("close", () => {
    line.open = false;
    print(`${c.dim}(${name} call closed)${c.reset}`);
    if (active === line) active = home?.open ? home : null;
    if (line === home && !active) process.exit(0);
  });
  ws.on("error", (err) => print(`${c.yellow}socket error: ${err.message}${c.reset}`));
  return line;
}

async function watchEvents() {
  try {
    const res = await fetch(`${base}/api/events?pageId=${pageId}`);
    if (!res.body) return;
    const decoder = new TextDecoder();
    let buf = "";
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buf += decoder.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = block.split("\n").find((l) => l.startsWith("data: "));
        if (!data) continue;
        const e = JSON.parse(data.slice(6)) as { type: string; pageId?: string; call?: { simCallId: string; label: string }; name?: string; summary?: string; ok?: boolean; callId?: string };
        if (e.type === "sim-incoming" && e.pageId === pageId && e.call) {
          ringing = e.call;
          print(`${c.yellow}☎  RING RING: ${e.call.label}. Type /answer to pick up.${c.reset}`);
        } else if (e.type === "sim-cancel" && e.pageId === pageId) {
          ringing = null;
          print(`${c.dim}(missed call)${c.reset}`);
        } else if (e.type === "tool") {
          print(`${c.cyan}  ⚙ ${e.name}: ${e.summary}${c.reset}`);
        }
      }
    }
  } catch (err) {
    print(`${c.yellow}live events unavailable: ${(err as Error).message}${c.reset}`);
  }
}

rl.on("line", (raw) => {
  const text = raw.trim();
  if (!text) return rl.prompt();
  const [cmd, ...rest] = text.split(/\s+/);
  if (cmd === "/answer") {
    if (!ringing) print("Nothing is ringing.");
    else {
      active = dial("guarantor", { simCallId: ringing.simCallId });
      ringing = null;
      print(`${c.dim}(answered; your own call is on hold, /back to return)${c.reset}`);
    }
  } else if (cmd === "/back") {
    if (home?.open) active = home;
    print(`${c.dim}(back on your call)${c.reset}`);
  } else if (cmd === "/hangup") {
    active?.ws.close();
  } else if (cmd === "/interrupt") {
    send(active, { type: "interrupt", utteranceUntilInterrupt: "" });
  } else if (cmd === "/dtmf") {
    for (const d of rest.join("")) send(active, { type: "dtmf", digit: d });
  } else {
    send(active, { type: "prompt", voicePrompt: text, lang: "en-US", last: true });
  }
  rl.prompt();
});

print(`${c.dim}Chama Line simulator → ${base} as "${memberId}". Type to talk; /dtmf 1234, /interrupt, /answer, /back, /hangup.${c.reset}`);
void watchEvents();
home = dial("member", { memberId, route: `sim:${pageId}` });
active = home;
