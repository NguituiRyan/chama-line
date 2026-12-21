// Chama Line demo page. Two phones and a live ledger.
// Phone 1 is the member calling in; phone 2 rings when Chama Line phones a
// guarantor or sends a reminder. Calls go through Twilio (Voice SDK) when the
// server has it configured, otherwise through the simulator: the same
// ConversationRelay protocol over /sim, with the browser's own speech.

import { Call, Device } from "@twilio/voice-sdk";

// ------------------------------------------------------------------ types

type Lang = "en" | "sw";
interface MemberCfg { id: string; name: string; firstName: string; pin: string; lang: Lang; role: string }
interface Cfg { chama: string; brain: string; twilio: boolean; browserCalling: boolean; phoneNumber: string; callMePrefixes: string[]; members: MemberCfg[] }
interface SnapMember { id: string; name: string; role: string; lang: Lang; pin: string; savings: number; arrears: number; paidThisMonth: number; pending: number; loan: { id: string; status: string; balance: number } | null; guaranteeing: number }
interface SnapLoan { id: string; memberId: string; memberName: string; guarantorName: string; amount: number; months: number; cover: number; status: string; monthly: number; interest: number; requestedAt: string; via: string }
interface SnapPayment { id: string; memberName: string; amount: number; mpesaCode: string; month: string; status: string; via: string; at: string }
interface Snapshot {
  rules: { name: string; monthlyContribution: number };
  currentMonth: string;
  nextMeeting: { en: string };
  members: SnapMember[];
  loans: SnapLoan[];
  payments: SnapPayment[];
  promises: { id: string; memberName: string; amount: number; byDate: string; at: string }[];
  notices: { id: string; at: string; text: string }[];
}
type LiveEvent =
  | { type: "snapshot"; data: Snapshot }
  | { type: "call"; callId: string; state: string; role: string; channel: string; direction: string; label: string; owner?: string }
  | { type: "transcript"; callId: string; speaker: "caller" | "agent"; text: string; lang?: string; firstWordMs?: number }
  | { type: "tool"; callId: string; name: string; ok: boolean; summary: string }
  | { type: "lang"; callId: string; lang: string }
  | { type: "sim-incoming"; pageId: string; call: { simCallId: string; role: string; label: string; params: Record<string, string> } }
  | { type: "sim-cancel"; pageId: string; simCallId: string }
  | { type: "call-ringing"; pageId: string; callSid: string; role: string; memberId?: string; lang: string; label: string };

// ------------------------------------------------------------------ helpers

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) if (c != null && c !== false) el.append(c);
  return el;
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const kes = (n: number) => `KSh ${Math.round(n).toLocaleString("en-KE")}`;
const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const monthLabel = (key: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
const pageId = (crypto.randomUUID?.() ?? `${Math.random()}${Date.now()}`).replace(/[^\w]/g, "").slice(0, 16);
const AVATAR_COLOURS = ["#0f5c40", "#b8502b", "#2c5d8f", "#7a5300", "#5a3f8a", "#127a54", "#8a3b5c"];

let toastTimer = 0;
function toast(msg: string) {
  document.querySelector(".toast")?.remove();
  const t = h("div", { class: "toast", role: "status", text: msg });
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 4200);
}

async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

function mpesaCode() {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const C = L + "0123456789";
  let s = "T" + L[Math.floor(Math.random() * L.length)];
  while (s.length < 8) s += C[Math.floor(Math.random() * C.length)];
  return s + String(Math.floor(Math.random() * 90) + 10);
}

// ------------------------------------------------------------------ state

let cfg: Cfg;
let snap: Snapshot | null = null;
let selected = "wanjiru";
let forceSim = false;
const callOwners = new Map<string, { owner?: string; role: string; label: string }>();

const memberCfg = (id: string | undefined) => cfg.members.find((m) => m.id === id);
const useTwilio = () => cfg.browserCalling && !forceSim;
const ringRoute = () => (useTwilio() ? `client:web-${pageId}` : `sim:${pageId}`);

// ------------------------------------------------------------------ speech (simulator)

interface RecResult { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { resultIndex: number; results: ArrayLike<RecResult> }
interface Rec {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: RecEvent) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
}
const RecCtor = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
const canListen = Boolean(RecCtor);
const canSpeak = "speechSynthesis" in window;

const LANG_CODE: Record<Lang, string> = { en: "en-US", sw: "sw-KE" };

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices();
  if (lang === "sw") return voices.find((v) => v.lang.toLowerCase().startsWith("sw")) ?? pickVoice("en");
  const pref = ["en-KE", "en-GB", "en-US"];
  for (const p of pref) {
    const v = voices.find((x) => x.lang === p && /natural|google|online/i.test(x.name)) ?? voices.find((x) => x.lang === p);
    if (v) return v;
  }
  return voices.find((v) => v.lang.startsWith("en"));
}
if (canSpeak) speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();

/** One shared speech queue; each utterance knows which call it belongs to. */
const speaker = {
  queue: 0,
  owner: null as SimEngine | null,
  say(owner: SimEngine, text: string, lang: Lang) {
    if (!canSpeak || !text.trim()) return;
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = v?.lang ?? LANG_CODE[lang];
    u.rate = 1.04;
    this.queue++;
    this.owner = owner;
    owner.agentSpeaking(true);
    const done = () => {
      this.queue = Math.max(0, this.queue - 1);
      owner.heardChunk(text);
      if (this.queue === 0) owner.agentSpeaking(false);
    };
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
  },
  cancel() {
    if (!canSpeak) return;
    const o = this.owner;
    this.queue = 0;
    speechSynthesis.cancel();
    o?.agentSpeaking(false);
  },
  busy() {
    return this.queue > 0;
  },
};

/** One microphone, attached to whichever phone is active. */
const mic = {
  rec: null as Rec | null,
  owner: null as SimEngine | null,
  running: false,
  paused: false,
  denied: false,
  attach(owner: SimEngine) {
    this.owner = owner;
    if (this.rec) this.rec.lang = LANG_CODE[owner.lang];
    this.restart();
  },
  detach(owner: SimEngine) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.rec?.abort();
  },
  setLang(owner: SimEngine) {
    if (this.owner === owner && this.rec) {
      this.rec.lang = LANG_CODE[owner.lang];
      this.restart();
    }
  },
  pause(p: boolean) {
    this.paused = p;
    if (p) this.rec?.abort();
    else this.ensure();
  },
  restart() {
    if (this.running) this.rec?.abort();
    else this.ensure();
  },
  ensure() {
    if (!RecCtor || this.denied || !this.owner || this.paused || this.running) return;
    if (!this.rec) {
      const r = new RecCtor();
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]!;
          const t = res[0].transcript.trim();
          if (res.isFinal) { if (t) this.owner?.heard(t, true); }
          else interim += ` ${t}`;
        }
        if (interim.trim()) this.owner?.heard(interim.trim(), false);
      };
      r.onend = () => {
        this.running = false;
        window.setTimeout(() => this.ensure(), 120);
      };
      r.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          this.denied = true;
          toast("Microphone blocked. You can still type or tap the suggested lines.");
        }
      };
      this.rec = r;
    }
    this.rec.lang = LANG_CODE[this.owner.lang];
    try {
      this.rec.start();
      this.running = true;
    } catch {
      /* already starting */
    }
  },
};

// ------------------------------------------------------------------ call engines

interface Engine {
  kind: "sim" | "twilio";
  sendText(text: string): void;
  dtmf(d: string): void;
  interrupt(): void;
  hangup(): void;
  setHeld(held: boolean): void;
}

class SimEngine implements Engine {
  kind = "sim" as const;
  lang: Lang;
  private ws: WebSocket;
  private buffer = "";
  private reply = "";
  private heardSoFar = "";
  private ended = false;
  private held = false;
  private duplex: () => boolean;

  constructor(private ui: PhoneUI, setup: Record<string, string>, lang: Lang, duplex: () => boolean) {
    this.lang = lang;
    this.duplex = duplex;
    this.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/sim`);
    this.ws.onopen = () => {
      this.ws.send(JSON.stringify({ type: "setup", customParameters: setup }));
      ui.live();
      mic.attach(this);
    };
    this.ws.onmessage = (ev) => this.onMessage(JSON.parse(String(ev.data)) as { type: string; token?: string; last?: boolean; ttsLanguage?: string; description?: string });
    this.ws.onclose = (ev) => {
      if (ev.code === 1006 && !this.ended) toast("The simulator is busy or unreachable. Try again in a minute.");
      this.finish();
    };
  }

  private onMessage(m: { type: string; token?: string; last?: boolean; ttsLanguage?: string; description?: string }) {
    if (m.type === "text") {
      if (!this.reply) this.heardSoFar = "";
      this.buffer += m.token ?? "";
      this.reply += m.token ?? "";
      if (this.reply.trim()) this.ui.caption("Chama Line", this.reply);
      // Speak whole sentences as they arrive rather than waiting for the end.
      const cut = this.buffer.search(/[.!?](\s|$)(?=[^.!?]*$)/);
      if (m.last) {
        this.speak(this.buffer);
        this.buffer = "";
        this.reply = "";
      } else if (cut >= 0) {
        this.speak(this.buffer.slice(0, cut + 1));
        this.buffer = this.buffer.slice(cut + 1);
      }
    } else if (m.type === "language") {
      this.lang = m.ttsLanguage?.toLowerCase().startsWith("sw") ? "sw" : "en";
      mic.setLang(this);
      this.ui.setLangNote(this.lang);
    } else if (m.type === "end") {
      this.ended = true;
      const wait = () => (speaker.busy() ? window.setTimeout(wait, 200) : this.hangup());
      wait();
    } else if (m.type === "error") {
      toast(m.description ?? "Call error");
    }
  }

  private heldSpeech: string[] = [];

  private speak(text: string) {
    if (this.held) this.heldSpeech.push(text);
    else speaker.say(this, text, this.lang);
  }

  agentSpeaking(on: boolean) {
    this.ui.speaking(on ? "agent" : null);
    if (!this.duplex()) mic.pause(on);
  }

  heardChunk(text: string) {
    this.heardSoFar += `${text} `;
  }

  heard(text: string, final: boolean) {
    if (this.ended) return;
    if (speaker.busy() && speaker.owner === this) this.interrupt();
    this.ui.speaking(final ? null : "caller");
    this.ui.caption("You", text);
    if (final) this.prompt(text);
  }

  private prompt(text: string) {
    if (this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "prompt", voicePrompt: text, lang: LANG_CODE[this.lang], last: true }));
  }

  sendText(text: string) {
    if (speaker.busy() && speaker.owner === this) this.interrupt();
    this.ui.caption("You", text);
    this.prompt(text);
  }

  dtmf(d: string) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: "dtmf", digit: d }));
  }

  interrupt() {
    speaker.cancel();
    this.buffer = "";
    this.reply = "";
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: this.heardSoFar.trim() }));
  }

  hangup() {
    this.ended = true;
    if (speaker.owner === this) speaker.cancel();
    if (this.ws.readyState <= WebSocket.OPEN) this.ws.close();
    this.finish();
  }

  setHeld(held: boolean) {
    this.held = held;
    if (held) {
      if (speaker.owner === this) speaker.cancel();
      mic.detach(this);
    } else {
      mic.attach(this);
      // Anything said while on hold (e.g. the guarantor's answer) plays now.
      for (const t of this.heldSpeech.splice(0)) speaker.say(this, t, this.lang);
    }
  }

  private finish() {
    mic.detach(this);
    this.ui.ended();
  }
}

let device: Device | null = null;
let deviceReady: Promise<Device> | null = null;

function getDevice(): Promise<Device> {
  if (deviceReady) return deviceReady;
  deviceReady = (async () => {
    const { token } = await api<{ token: string }>("/api/token", { pageId });
    const d = new Device(token, { allowIncomingWhileBusy: true, closeProtection: true, codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU] });
    d.on(Device.EventName.Incoming, (call: Call) => ringTwilio(call));
    d.on(Device.EventName.TokenWillExpire, async () => {
      const { token: t } = await api<{ token: string }>("/api/token", { pageId });
      d.updateToken(t);
    });
    d.on(Device.EventName.Error, (err: { message?: string }) => toast(`Twilio: ${err.message ?? "device error"}`));
    await d.register();
    device = d;
    return d;
  })();
  deviceReady.catch(() => (deviceReady = null));
  return deviceReady;
}

class TwilioEngine implements Engine {
  kind = "twilio" as const;
  constructor(private ui: PhoneUI, private call: Call) {
    call.on("accept", () => ui.live());
    call.on("disconnect", () => ui.ended());
    call.on("cancel", () => ui.ended());
    call.on("reject", () => ui.ended());
    call.on("error", (e: { message?: string }) => toast(`Call error: ${e.message ?? "unknown"}`));
    call.on("volume", (input: number, output: number) => ui.speaking(output > 0.03 ? "agent" : input > 0.06 ? "caller" : null));
  }
  sendText() {
    toast("This is a real phone call, so speak to Chama Line. Use “No microphone?” to type instead.");
  }
  dtmf(d: string) {
    this.call.sendDigits(d);
  }
  interrupt() {
    /* Twilio detects barge-in itself: just start talking. */
  }
  hangup() {
    this.call.disconnect();
    this.ui.ended();
  }
  setHeld(held: boolean) {
    this.call.mute(held);
  }
}

// ------------------------------------------------------------------ ringtone

let ringCtx: AudioContext | null = null;
let ringTimer = 0;
function ring(on: boolean) {
  window.clearInterval(ringTimer);
  if (!on) return;
  try {
    ringCtx ??= new AudioContext();
  } catch {
    return;
  }
  const ctx = ringCtx;
  const burst = () => {
    for (const f of [440, 480]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.05);
      g.gain.setValueAtTime(0.05, ctx.currentTime + 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 1.45);
    }
  };
  burst();
  ringTimer = window.setInterval(burst, 3000);
}

// ------------------------------------------------------------------ phone UI

type PhoneState = "idle" | "ringing" | "live" | "hold" | "ended";

class PhoneUI {
  root: HTMLElement;
  state: PhoneState = "idle";
  engine: Engine | null = null;
  callIds = new Set<string>();
  private captionEl: HTMLElement;
  private subEl: HTMLElement;
  private timerEl: HTMLElement;
  private waveNote: HTMLElement;
  private controls: HTMLElement;
  private keypad: HTMLElement;
  private chipsEl: HTMLElement;
  private form: HTMLFormElement;
  private modeEl: HTMLElement;
  private holdEl: HTMLElement;
  private startedAt = 0;
  private tick = 0;
  onEnded: (() => void) | null = null;

  constructor(mount: HTMLElement, title: string) {
    this.subEl = h("p", { class: "sub" });
    this.timerEl = h("span", { class: "timer" });
    this.captionEl = h("p", { class: "caption" });
    this.waveNote = h("span", { class: "hearing" });
    this.controls = h("div", { class: "controls" });
    this.keypad = h("div", { class: "keypad", hidden: true });
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]) {
      this.keypad.append(h("button", { class: "key", type: "button", text: k, "aria-label": `Keypad ${k}`, onclick: () => this.engine?.dtmf(k) }));
    }
    const input = h("input", { type: "text", placeholder: "Or type what you'd say…", "aria-label": "Type what you'd say", autocomplete: "off", enterkeyhint: "send" });
    this.form = h("form", { class: "type", hidden: true }, input, h("button", { class: "btn small", type: "submit", text: "Send" }));
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const t = input.value.trim();
      if (t && this.engine) {
        this.engine.sendText(t);
        input.value = "";
      }
    });
    this.chipsEl = h("div", { class: "chips" });
    this.modeEl = h("p", { class: "mode" });
    this.holdEl = h("p", { class: "hold-note", hidden: true });
    this.root = h(
      "article",
      { class: "phone", "data-state": "idle", "aria-label": title },
      h("header", {}, h("span", { class: "led", "aria-hidden": "true" }), h("div", {}, h("h3", { text: title }), this.subEl), this.timerEl),
      this.holdEl,
      h("div", { class: "screen" }, this.captionEl, h("div", { class: "wave", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"), h("i"), this.waveNote)),
      this.controls,
      this.keypad,
      this.form,
      this.chipsEl,
      this.modeEl,
    );
    mount.replaceWith(this.root);
  }

  setSub(text: string) { this.subEl.textContent = text; }
  setMode(content: Child[]) { this.modeEl.replaceChildren(...content.filter((c): c is Node | string => Boolean(c))); }
  setHoldNote(text: string | null) {
    this.holdEl.hidden = !text;
    this.holdEl.textContent = text ?? "";
  }

  setState(s: PhoneState) {
    this.state = s;
    this.root.dataset.state = s;
  }

  caption(who: string, text: string) {
    this.captionEl.replaceChildren(h("span", { class: "who", text: who }), text);
  }

  idleCaption(text: string) {
    this.captionEl.replaceChildren(text);
  }

  speaking(who: "agent" | "caller" | null) {
    if (who) this.root.dataset.speaking = who;
    else delete this.root.dataset.speaking;
    this.waveNote.textContent = who === "agent" ? "Chama Line is speaking" : who === "caller" ? "listening…" : this.state === "live" ? "your turn" : "";
  }

  setLangNote(lang: Lang) {
    this.waveNote.textContent = lang === "sw" ? "Kiswahili" : "English";
  }

  setControls(...buttons: HTMLElement[]) {
    this.controls.replaceChildren(...buttons);
  }

  setChips(label: string, lines: string[], clickable: boolean) {
    this.chipsEl.replaceChildren(
      h("span", { class: "label", text: label }),
      ...lines.map((line) =>
        h("button", {
          class: "chip",
          type: "button",
          text: `“${line}”`,
          "aria-disabled": clickable ? false : "true",
          onclick: () => {
            if (clickable && this.engine && this.state === "live") this.engine.sendText(line);
            else if (!clickable) toast("Read it aloud: this is a real call.");
          },
        }),
      ),
    );
  }

  live() {
    this.setState("live");
    this.startedAt = Date.now();
    window.clearInterval(this.tick);
    const upd = () => {
      const s = Math.floor((Date.now() - this.startedAt) / 1000);
      this.timerEl.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };
    upd();
    this.tick = window.setInterval(upd, 1000);
    this.keypad.hidden = true;
    this.form.hidden = this.engine?.kind !== "sim";
    this.speaking(null);
    this.onLive?.();
  }
  onLive: (() => void) | null = null;

  ended() {
    if (this.state === "ended" || this.state === "idle") return;
    window.clearInterval(this.tick);
    this.setState("ended");
    this.engine = null;
    this.callIds.clear();
    this.form.hidden = true;
    this.keypad.hidden = true;
    this.speaking(null);
    this.setHoldNote(null);
    this.onEnded?.();
  }

  toggleKeypad() {
    this.keypad.hidden = !this.keypad.hidden;
  }
}

// ------------------------------------------------------------------ phone 1 (member)

const phone1 = new PhoneUI($("phone1"), "Your phone");
let headphones = false;

function memberLines(m: MemberCfg): string[] {
  const guarantor = m.id === "akinyi" ? "Grace" : "Akinyi";
  const pin = m.pin.split("").join(" ");
  return m.lang === "sw"
    ? [`PIN yangu ni ${pin}`, "Salio langu ni ngapi?", `Nimetuma elfu tano, namba ${mpesaCode()}`, "Nataka mkopo wa elfu ishirini kwa miezi mitatu", `Mdhamini wangu ni ${guarantor}`, "Let's speak English", "Asante, kwaheri"]
    : [`My PIN is ${pin}`, "What's my balance?", `I've paid 5,000. The code is ${mpesaCode()}`, "Can I borrow 30,000 over 3 months?", `My guarantor is ${guarantor}`, "Tuongee Kiswahili", "Thanks, bye"];
}

function renderPhone1() {
  const m = memberCfg(selected);
  if (!m) return;
  if (phone1.state === "idle" || phone1.state === "ended") {
    phone1.setSub(`Calling as ${m.name}`);
    phone1.idleCaption(phone1.state === "ended" ? "Call ended. Call again any time." : `Tap Call. When Chama Line asks, say or type ${m.firstName}'s PIN, ${m.pin}.`);
    phone1.setControls(h("button", { class: "btn call", type: "button", onclick: startMemberCall }, "📞 Call Chama Line"));
  }
  phone1.setChips(useTwilio() ? "Things to say" : "Try saying, or tap", memberLines(m), !useTwilio());
  const modeBits: Child[] = useTwilio()
    ? ["Real call through Twilio ConversationRelay, in your browser. ", h("button", { class: "chip", type: "button", text: "No microphone? Type instead", onclick: () => { forceSim = true; renderPhone1(); renderPhone2(); } })]
    : [
        cfg.browserCalling ? "Text and browser-speech simulator: same agent, no phone network. " : "Simulator: the same agent and protocol, with your browser's speech instead of a phone line. ",
        canListen ? "" : "This browser can't listen, so type or tap the lines. ",
        canListen ? h("label", { class: "switch" }, h("input", { type: "checkbox", ...(headphones ? { checked: true } : {}), onchange: (e: Event) => (headphones = (e.target as HTMLInputElement).checked) }), " Headphones on (talk over it)") : "",
        cfg.browserCalling && forceSim ? h("button", { class: "chip", type: "button", text: "Back to a real call", onclick: () => { forceSim = false; renderPhone1(); renderPhone2(); } }) : "",
      ];
  phone1.setMode(modeBits);
}

function liveControls(p: PhoneUI, name: string) {
  const ctrls: HTMLElement[] = [
    h("button", { class: "btn hang", type: "button", onclick: () => p.engine?.hangup() }, "Hang up"),
    h("button", { class: "btn ghost small", type: "button", onclick: () => p.toggleKeypad() }, "Keypad"),
  ];
  if (p.engine?.kind === "sim") ctrls.splice(1, 0, h("button", { class: "btn ghost small", type: "button", onclick: () => p.engine?.interrupt() }, "Interrupt"));
  p.setControls(...ctrls);
  p.setSub(name);
}

async function startMemberCall() {
  const m = memberCfg(selected);
  if (!m || phone1.state === "live" || phone1.state === "ringing") return;
  phone1.setState("ringing");
  phone1.idleCaption("Connecting…");
  phone1.setSub(`Calling as ${m.name}`);
  try {
    if (useTwilio()) {
      const d = await getDevice();
      const call = await d.connect({ params: { memberId: m.id, route: ringRoute() } });
      phone1.engine = new TwilioEngine(phone1, call);
      phone1.idleCaption("Ringing Chama Line…");
    } else {
      phone1.engine = new SimEngine(phone1, { memberId: m.id, route: ringRoute() }, m.lang, () => headphones);
    }
    liveControls(phone1, `On a call as ${m.name}`);
  } catch (err) {
    phone1.setState("idle");
    toast(err instanceof Error ? err.message : "Could not start the call");
    renderPhone1();
  }
}

phone1.onEnded = () => {
  phone1.setHoldNote(null);
  renderPhone1();
};

// ------------------------------------------------------------------ phone 2 (guarantor / reminder)

const phone2 = new PhoneUI($("phone2"), "Guarantor's phone");
let pendingSim: { simCallId: string; role: string; label: string; params: Record<string, string> } | null = null;
let pendingTwilio: Call | null = null;
/** Who a real (Twilio) incoming call is for, pushed by the server as it dials; keyed by CallSid. */
type RingInfo = { role: string; memberId?: string; lang: string; label: string };
const ringInfo = new Map<string, RingInfo>();

function calleeLines(role: string, memberId: string | undefined, lang?: string): string[] {
  const m = memberCfg(memberId);
  const pin = m ? m.pin.split("").join(" ") : "(their PIN)";
  const sw = (lang ?? m?.lang) === "sw";
  if (role === "reminder") {
    return sw
      ? ["Ndiyo, ni mimi", `PIN yangu ni ${pin}`, "Nitalipa Ijumaa hii", `Nimeshalipa, namba ${mpesaCode()}`]
      : ["Yes, speaking", `My PIN is ${pin}`, "I'll pay on Friday", `I already paid, the code is ${mpesaCode()}`];
  }
  return sw
    ? ["Ndiyo, ni mimi", `PIN yangu ni ${pin}`, "Ndiyo, nakubali", "Hapana, siwezi", "Nipe muda nifikirie"]
    : ["Yes, it's me", `My PIN is ${pin}`, "Yes, I accept", "No, I can't this time", "Let me think about it"];
}

function renderPhone2() {
  if (phone2.state === "idle" || phone2.state === "ended") {
    phone2.setSub("Rings when Chama Line calls out");
    phone2.idleCaption(phone2.state === "ended" ? "Call ended." : "When Chama Line phones a guarantor or sends a payment reminder, it rings here.");
    phone2.setControls();
    phone2.setChips("Then you can say", calleeLines("guarantor", "akinyi").slice(0, 3), false);
    phone2.setMode([useTwilio() ? "Rings through the Twilio Voice SDK on this page." : "Simulated phone on this page."]);
  }
}

function showRinging(label: string, role: string, memberId: string | undefined, onAnswer: () => void, onDecline: () => void, lang?: string) {
  phone2.setState("ringing");
  phone2.setSub(role === "reminder" ? "Payment reminder" : "Guarantor call");
  phone2.caption("Incoming call", label);
  phone2.setControls(
    h("button", { class: "btn call", type: "button", onclick: onAnswer }, "Answer"),
    h("button", { class: "btn hang", type: "button", onclick: onDecline }, "Decline"),
  );
  phone2.setChips(`Then, as ${memberCfg(memberId)?.firstName ?? "them"}, say`, calleeLines(role, memberId, lang), false);
  ring(true);
  phone2.root.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function holdPhone1(hold: boolean, as?: string) {
  if (!phone1.engine || phone1.state === "ended" || phone1.state === "idle") return;
  phone1.engine.setHeld(hold);
  phone1.setState(hold ? "hold" : "live");
  phone1.setHoldNote(hold ? `On hold while you answer as ${as ?? "the guarantor"}. Hang up phone 2 to come back.` : null);
}

const phone2Sim = {
  ring(call: { simCallId: string; role: string; label: string; params: Record<string, string> }) {
    if (phone2.state === "live" || phone2.state === "ringing") return;
    pendingSim = call;
    const memberId = call.params.memberId;
    showRinging(call.label, call.role, memberId, () => phone2Sim.answer(), () => phone2Sim.decline(), call.params.lang);
  },
  answer() {
    const call = pendingSim;
    if (!call) return;
    pendingSim = null;
    ring(false);
    const m = memberCfg(call.params.memberId);
    holdPhone1(true, m?.firstName);
    phone2.engine = new SimEngine(phone2, { simCallId: call.simCallId }, (call.params.lang as Lang) ?? m?.lang ?? "en", () => headphones);
    liveControls(phone2, `Answering as ${m?.name ?? "member"}`);
    phone2.setChips("Try saying, or tap", calleeLines(call.role, call.params.memberId, call.params.lang), true);
  },
  decline() {
    const call = pendingSim;
    pendingSim = null;
    ring(false);
    if (call) void api("/api/sim/decline", { simCallId: call.simCallId }).catch(() => {});
    phone2.setState("idle");
    renderPhone2();
  },
  cancel(simCallId: string) {
    if (pendingSim?.simCallId !== simCallId) return;
    pendingSim = null;
    ring(false);
    phone2.setState("ended");
    phone2.idleCaption("Missed call: nobody answered in time.");
    phone2.setControls();
  },
};

function ringTwilio(call: Call) {
  if (phone2.state === "live" || phone2.state === "ringing") {
    call.reject();
    return;
  }
  pendingTwilio = call;
  showTwilioRinging(call);
  call.on("cancel", () => {
    ring(false);
    pendingTwilio = null;
    phone2.setState("ended");
    phone2.idleCaption("Missed call.");
    phone2.setControls();
  });
}

/** Rings phone 2 for a real call, with the right member, role and language once the server has said who it is for. */
function showTwilioRinging(call: Call) {
  const info = ringInfo.get(call.parameters?.CallSid ?? "");
  const m = memberCfg(info?.memberId);
  showRinging(
    info?.label ?? "Chama Line is calling",
    info?.role ?? "guarantor",
    info?.memberId,
    () => {
      ring(false);
      pendingTwilio = null;
      holdPhone1(true, m?.firstName);
      call.accept();
      phone2.engine = new TwilioEngine(phone2, call);
      liveControls(phone2, m ? `Answering as ${m.name}` : "Answering Chama Line");
      phone2.setChips(m ? `As ${m.firstName}, say` : "Things to say", calleeLines(info?.role ?? "guarantor", info?.memberId, info?.lang), false);
    },
    () => {
      ring(false);
      pendingTwilio = null;
      call.reject();
      phone2.setState("idle");
      renderPhone2();
    },
    info?.lang,
  );
}

phone2.onEnded = () => {
  ring(false);
  holdPhone1(false);
  renderPhone2();
};

// ------------------------------------------------------------------ member picker

function renderMembers() {
  const wrap = $("members");
  const bySnap = new Map(snap?.members.map((m) => [m.id, m]));
  wrap.replaceChildren(
    ...cfg.members.map((m, i) => {
      const s = bySnap.get(m.id);
      const tags: Child[] = [];
      if (m.lang === "sw") tags.push(h("span", { class: "tag sw", text: "Kiswahili" }));
      if (m.role !== "member") tags.push(h("span", { class: "tag role", text: m.role }));
      if (s && s.arrears > 0) tags.push(h("span", { class: "tag bad", text: `behind ${kes(s.arrears)}` }));
      else if (s?.loan) tags.push(h("span", { class: "tag", text: "has a loan" }));
      else if (s && s.savings >= 30000) tags.push(h("span", { class: "tag ok", text: `${kes(s.savings)} saved` }));
      const initials = m.name.split(" ").map((p) => p[0]).join("").slice(0, 2);
      return h(
        "button",
        {
          class: "member",
          type: "button",
          role: "radio",
          "aria-checked": String(m.id === selected),
          onclick: () => {
            selected = m.id;
            renderMembers();
            renderPhone1();
          },
        },
        h("span", { class: "avatar", style: `background:${AVATAR_COLOURS[i % AVATAR_COLOURS.length]}`, text: initials, "aria-hidden": "true" }),
        h("span", { class: "name", text: m.name }),
        h("span", { class: "meta" }, h("span", { class: "pin", title: "Demo PIN", text: m.pin }), ...tags),
      );
    }),
  );
}

// ------------------------------------------------------------------ live ledger

let prevRows = new Map<string, string>();

function renderLedger() {
  if (!snap) return;
  const s = snap;
  $("chama-name").textContent = s.rules.name;
  $("th-month").textContent = monthLabel(s.currentMonth);
  $("ledger-sub").textContent = `${s.members.length} members · ${kes(s.rules.monthlyContribution)} a month · next meeting ${s.nextMeeting.en}. Everything Chama Line does on a call lands here at once.`;

  const rows = new Map<string, string>();
  $("ledger-body").replaceChildren(
    ...s.members.map((m) => {
      const key = JSON.stringify([m.savings, m.arrears, m.paidThisMonth, m.pending, m.loan, m.guaranteeing]);
      rows.set(m.id, key);
      const changed = prevRows.size > 0 && prevRows.get(m.id) !== key;
      const due = s.rules.monthlyContribution;
      const month =
        m.paidThisMonth >= due
          ? h("span", { class: "status-chip confirmed", text: "paid" })
          : m.pending > 0
            ? h("span", { class: "status-chip pending", text: `${kes(m.pending)} pending` })
            : h("span", { class: "sm", text: m.paidThisMonth ? `${kes(m.paidThisMonth)} of ${kes(due)}` : "not yet" });
      return h(
        "tr",
        { class: changed ? "flash" : "" },
        h("td", {}, h("span", { class: "nm", text: m.name }), h("span", { class: "sm", text: `${m.role === "member" ? "" : `${m.role} · `}${m.lang === "sw" ? "Kiswahili" : "English"}` })),
        h("td", { class: "num-col", "data-label": "Saved", text: kes(m.savings) }),
        h("td", { "data-label": "This month" }, month),
        h("td", { class: "num-col", "data-label": "Behind" }, m.arrears > 0 ? h("span", { class: "tag bad", text: kes(m.arrears) }) : "—"),
        h("td", { "data-label": "Loan" }, m.loan ? h("span", {}, kes(m.loan.balance), h("span", { class: "sm", text: m.loan.status.replace(/_/g, " ") })) : "—"),
        h("td", { class: "num-col", "data-label": "Guaranteeing", text: m.guaranteeing ? kes(m.guaranteeing) : "—" }),
        h(
          "td",
          { class: "act" },
          m.arrears > 0
            ? h("button", { class: "btn small ghost", type: "button", "aria-label": `Remind ${m.name} by phone`, onclick: () => remind(m.id) }, "📞 Remind")
            : null,
        ),
      );
    }),
  );
  prevRows = rows;

  const loans = $("loans");
  loans.replaceChildren(
    ...(s.loans.length
      ? s.loans.slice(0, 6).map((l) =>
          h(
            "li",
            {},
            h("div", { class: "row" }, h("b", { text: `${l.memberName} · ${kes(l.amount)} over ${l.months} months` }), h("span", { class: `status-chip ${l.status}`, text: l.status.replace(/_/g, " ") })),
            h("span", { class: "sm", text: `${kes(l.monthly)} a month · guarantor ${l.guarantorName}${l.cover ? ` (${kes(l.cover)} cover)` : ""}${l.via === "voice" ? " · requested by phone" : ""}` }),
            l.status === "awaiting_treasurer"
              ? h("div", { class: "row" }, h("button", { class: "btn small primary", type: "button", onclick: () => approve(l.id) }, "Approve as treasurer"))
              : null,
          ),
        )
      : [h("li", { class: "empty", text: "No loans yet." })]),
  );

  const pays = $("payments");
  pays.replaceChildren(
    ...(s.payments.length
      ? s.payments.slice(0, 6).map((p) =>
          h(
            "li",
            {},
            h("div", { class: "row" }, h("b", { text: `${p.memberName} · ${kes(p.amount)}` }), h("span", { class: `status-chip ${p.status}`, text: p.status })),
            h("span", { class: "sm", text: `M-Pesa ${p.mpesaCode} · for ${monthLabel(p.month)} · ${time(p.at)}` }),
            p.status === "pending" ? h("div", { class: "row" }, h("button", { class: "btn small", type: "button", onclick: () => confirmPayment(p.id) }, "Confirm in M-Pesa statement")) : null,
          ),
        )
      : [h("li", { class: "empty", text: "Payments members report by phone appear here for the treasurer to confirm." })]),
  );

  const inbox = $("notices");
  inbox.replaceChildren(
    ...(s.notices.length
      ? s.notices.slice(0, 8).map((n) => h("li", { class: n.text.startsWith("Message for ") ? "sms" : "" }, h("span", { text: n.text }), h("span", { class: "when", text: time(n.at) })))
      : [h("li", { class: "empty", text: "Messages for the treasurer appear here." })]),
  );
}

async function remind(memberId: string) {
  try {
    await api("/api/reminder", { memberId, route: ringRoute(), pageId });
    toast("Chama Line is phoning them. Phone 2 will ring.");
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not call");
  }
}
async function approve(id: string) {
  try {
    await api(`/api/loans/${encodeURIComponent(id)}/approve`, { pageId });
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not approve");
  }
}
async function confirmPayment(id: string) {
  try {
    await api(`/api/payments/${encodeURIComponent(id)}/confirm`, { pageId });
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not confirm");
  }
}

// ------------------------------------------------------------------ live feed

interface FeedItem { callId: string; node: HTMLElement }
const feedItems: FeedItem[] = [];
const feedAll = $<HTMLInputElement>("feed-all");

const mine = (callId: string) => callOwners.get(callId)?.owner === pageId;

function addFeed(callId: string, node: HTMLElement) {
  feedItems.push({ callId, node });
  if (feedItems.length > 240) feedItems.shift();
  if (feedAll.checked || mine(callId)) {
    $("feed").append(node);
    $("feed-empty").hidden = true;
    const f = $("feed");
    f.scrollTop = f.scrollHeight;
  }
}

function rerenderFeed() {
  const shown = feedItems.filter((i) => feedAll.checked || mine(i.callId)).map((i) => i.node);
  $("feed").replaceChildren(...shown);
  $("feed-empty").hidden = shown.length > 0;
}
feedAll.addEventListener("change", rerenderFeed);

const TOOL_LABELS: Record<string, string> = {
  identify_member: "PIN check",
  get_statement: "Read statement",
  record_payment: "Recorded M-Pesa payment",
  check_loan_eligibility: "Checked loan rules",
  request_loan: "Loan request",
  get_loan_request: "Read loan request",
  record_guarantor_decision: "Guarantor decision",
  record_promise: "Promise to pay",
  notify_treasurer: "Told the treasurer",
  switch_language: "Switched language",
  end_call: "Ended call",
};

function phoneFor(callId: string): PhoneUI | null {
  if (phone1.callIds.has(callId)) return phone1;
  if (phone2.callIds.has(callId)) return phone2;
  return null;
}

function onEvent(e: LiveEvent) {
  switch (e.type) {
    case "snapshot":
      snap = e.data;
      renderLedger();
      renderMembers();
      return;
    case "call": {
      callOwners.set(e.callId, { owner: e.owner, role: e.role, label: e.label });
      if (e.state === "started") {
        if (e.owner === pageId) {
          const p = e.role === "member" ? phone1 : phone2;
          if (p.state === "live" || p.state === "hold" || p.state === "ringing") p.callIds.add(e.callId);
        }
        const who = e.role === "member" ? `${e.label.charAt(0).toUpperCase()}${e.label.slice(1)} called Chama Line` : `Chama Line called ${e.label}`;
        addFeed(e.callId, h("li", { class: "f-sys" }, e.role === "member" ? "📞 " : "📲 ", h("b", { text: who }), e.channel === "sim" ? " · simulator" : e.channel === "browser" ? " · browser" : " · phone"));
      } else if (e.state === "ended") {
        addFeed(e.callId, h("li", { class: "f-sys", text: `Call ended · ${e.label}` }));
      }
      return;
    }
    case "transcript": {
      const who = e.speaker === "agent" ? "Chama Line" : callOwners.get(e.callId)?.label?.replace(/ \((guarantor|reminder)\)$/, "") ?? "Caller";
      // Only meaningful for Claude: the offline brain answers instantly, which would look fake.
      const speed =
        e.firstWordMs && cfg.brain.startsWith("claude:")
          ? h("span", {
              class: "speed",
              title: "Our server's time from receiving the caller's words to sending Chama Line's first word. Phone speech recognition and the voice add to this.",
              text: `first word ${e.firstWordMs < 1000 ? `${e.firstWordMs} ms` : `${(e.firstWordMs / 1000).toFixed(1)} s`} (server)`,
            })
          : null;
      addFeed(e.callId, h("li", { class: e.speaker === "agent" ? "f-agent" : "f-caller" }, h("div", { class: "bubble" }, h("span", { class: "who", text: who }), e.text, ...(speed ? [speed] : []))));
      const p = phoneFor(e.callId);
      if (p?.engine?.kind === "twilio") p.caption(e.speaker === "agent" ? "Chama Line" : "You", e.text);
      return;
    }
    case "tool":
      addFeed(e.callId, h("li", { class: `f-tool${e.ok ? "" : " fail"}`, text: `${e.ok ? "✓" : "✗"} ${TOOL_LABELS[e.name] ?? e.name} · ${e.summary}` }));
      return;
    case "lang":
      addFeed(e.callId, h("li", { class: "f-sys", text: e.lang === "sw" ? "🗣 Switched to Kiswahili" : "🗣 Switched to English" }));
      return;
    case "sim-incoming":
      if (e.pageId === pageId) phone2Sim.ring(e.call);
      return;
    case "sim-cancel":
      if (e.pageId === pageId) phone2Sim.cancel(e.simCallId);
      return;
    case "call-ringing":
      if (e.pageId !== pageId) return;
      ringInfo.set(e.callSid, e);
      // The call may have started ringing before this news arrived: fix the lines now.
      if (pendingTwilio?.parameters?.CallSid === e.callSid && phone2.state === "ringing") showTwilioRinging(pendingTwilio);
      return;
  }
}

function connectEvents() {
  const es = new EventSource(`/api/events?pageId=${pageId}`);
  es.onmessage = (m) => {
    try {
      onEvent(JSON.parse(m.data) as LiveEvent);
    } catch (err) {
      console.error(err);
    }
  };
}

// ------------------------------------------------------------------ boot

async function boot() {
  cfg = await api<Cfg>("/api/config");
  const status = $("status");
  const brainLabel = cfg.brain.startsWith("claude:") ? `Claude ${cfg.brain.replace("claude:claude-", "").replace(/-(\d)-(\d)$/, " $1.$2").replace(/-(\d)$/, " $1").replace(/^\w/, (c) => c.toUpperCase())}` : "Offline demo brain";
  status.replaceChildren(
    h("span", { class: `pill main ${cfg.brain.startsWith("claude:") ? "on" : "warn"}`, title: cfg.brain, text: brainLabel }),
    h("span", { class: `pill ${cfg.twilio ? "on" : ""}`, text: cfg.twilio ? "Twilio live" : "Simulator mode" }),
  );
  if (cfg.phoneNumber) {
    $("dial-in").replaceChildren(
      "or call ",
      h("a", { href: `tel:${cfg.phoneNumber}`, text: cfg.phoneNumber }),
      " from any phone",
      h("span", { class: "dial-note", text: "Dialling in uses a separate demo chama that isn't shown on this page. To watch a call live here, use Call me below." }),
    );
  }
  if (cfg.twilio) {
    const form = $<HTMLFormElement>("callme");
    form.hidden = false;
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const number = $<HTMLInputElement>("callme-number").value;
      const msg = $("callme-msg");
      msg.textContent = "Calling…";
      try {
        await api("/api/call-me", { number, memberId: selected, guarantorRoute: ringRoute(), pageId });
        msg.textContent = `Your phone should ring in a few seconds. Answer it as ${memberCfg(selected)?.firstName}.`;
        if (useTwilio()) void getDevice().catch(() => {});
      } catch (err) {
        msg.textContent = err instanceof Error ? err.message : "Could not call";
      }
    });
  }
  $("reset").addEventListener("click", async () => {
    if (!confirm("Reset your demo chama to its starting balances? This clears the loans and payments you made on calls. Other visitors are not affected.")) return;
    prevRows = new Map();
    await api("/api/reset", { pageId }).catch((err: Error) => toast(err.message));
    feedItems.length = 0;
    rerenderFeed();
  });
  renderMembers();
  renderPhone1();
  renderPhone2();
  connectEvents();
  // Register the browser phone early so a guarantor call can ring it.
  if (cfg.browserCalling) void getDevice().catch((err: Error) => toast(`Browser calling unavailable: ${err.message}`));
}

void boot().catch((err) => {
  console.error(err);
  toast("Could not reach the Chama Line server.");
});

void device;
void pendingTwilio;
