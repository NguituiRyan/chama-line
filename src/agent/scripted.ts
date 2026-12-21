// Offline, rule-based stand-in for Claude. It speaks the same tool protocol,
// so the whole call pipeline (relay, tools, guarantor call-out, live page)
// can be exercised with no API key: in tests, in the simulator, and as a
// last-resort demo brain. It is deliberately simple; Claude is the real agent.

import type { ContentBlock, Llm, LlmRequest, LlmResult, LlmStream, MessageParam } from "./llm.ts";

type Lang = "en" | "sw";
interface Plan {
  text: string;
  tool?: { name: string; input: Record<string, unknown> };
}

const blocksOf = (m: MessageParam | undefined) => (!m ? [] : typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content) as Array<Record<string, unknown>>;

function lastToolUse(messages: MessageParam[]): { name: string; input: Record<string, unknown> } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role !== "assistant") continue;
    const tu = blocksOf(m).filter((b) => b.type === "tool_use").pop();
    if (tu) return { name: tu.name as string, input: tu.input as Record<string, unknown> };
  }
  return null;
}

function toolResults(messages: MessageParam[], name: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const ids = new Map<string, string>();
  for (const m of messages) {
    for (const b of blocksOf(m)) {
      if (b.type === "tool_use") ids.set(b.id as string, b.name as string);
      if (b.type === "tool_result" && ids.get(b.tool_use_id as string) === name) {
        try {
          out.push(JSON.parse(String(b.content)));
        } catch {
          /* ignore */
        }
      }
    }
  }
  return out;
}

function currentLang(messages: MessageParam[]): Lang {
  let lang: Lang = "en";
  for (const m of messages) {
    for (const b of blocksOf(m)) {
      if (b.type === "text" && typeof b.text === "string" && b.text.includes("Call language now: Swahili")) lang = "sw";
      if (b.type === "tool_use" && b.name === "switch_language") lang = (b.input as { language: Lang }).language;
    }
  }
  return lang;
}

function lastAssistantText(messages: MessageParam[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.role !== "assistant") continue;
    const t = blocksOf(m).filter((b) => b.type === "text").map((b) => b.text).join(" ");
    if (t) return t;
  }
  return "";
}

const WORD_NUMS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, kumi: 10, ishirini: 20, thelathini: 30, arobaini: 40, hamsini: 50,
};

export function parseAmount(t: string): number | null {
  const s = t.toLowerCase().replace(/,(?=\d{3})/g, "");
  let m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand|elfu)\b/);
  if (m) return Math.round(Number(m[1]) * 1000);
  m = s.match(/elfu\s+(\w+)/);
  if (m && WORD_NUMS[m[1]!]) return WORD_NUMS[m[1]!]! * 1000;
  m = s.match(/\b(\w+)\s+thousand\b/);
  if (m && WORD_NUMS[m[1]!]) return WORD_NUMS[m[1]!]! * 1000;
  m = s.match(/\b(\d{3,7})\b/);
  if (m) return Number(m[1]);
  return null;
}

function parseMonths(t: string): number | null {
  const s = t.toLowerCase();
  const m = s.match(/(\d+|\w+)\s*(months?|miezi)|miezi\s+(\w+)/);
  if (!m) return null;
  const w = (m[1] && m[2] ? m[1] : m[3])!;
  const n = Number(w) || WORD_NUMS[w];
  return n ?? null;
}

const pinIn = (t: string) => {
  const digits = t
    .toLowerCase()
    .split(/[\s,.-]+/)
    .map((w) => ({ one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", zero: "0", moja: "1", mbili: "2", tatu: "3", nne: "4", tano: "5", sita: "6", saba: "7", nane: "8", tisa: "9" })[w] ?? w.replace(/\D/g, ""))
    .join("");
  return digits.length === 4 ? digits : null;
};

const mpesaIn = (t: string) => t.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).find((w) => /^[A-Z][A-Z0-9]{9}$/.test(w) && /\d/.test(w)) ?? null;

const say = (lang: Lang, en: string, sw: string) => (lang === "sw" ? sw : en);

/** Short "let me check" lines, varied so the offline brain doesn't repeat itself word for word. */
const FILLERS: Array<[string, string]> = [
  ["One moment.", "Dakika moja."],
  ["Sawa, let me check.", "Sawa, ngoja niangalie."],
  ["Just a second.", "Subiri kidogo."],
  ["Let me look that up.", "Wacha nitazame."],
];
const filler = (req: LlmRequest, lang: Lang) => {
  const [en, sw] = FILLERS[req.messages.filter((x) => x.role === "assistant").length % FILLERS.length]!;
  return say(lang, en, sw);
};

/** "Let me check" lines in either language. A turn says at most one. */
const FILLER_RE = /\b(one moment|dakika moja|sawa, let me check|let me check|ngoja niangalie|just a second|subiri kidogo|let me look that up|wacha nitazame|wacha niangalie|let me record that|wacha nirekodi)\b[.!]?\s*/i;
const FILLERS_ALL = new RegExp(FILLER_RE.source, "gi");

/** What Chama Line has already said in this turn (since the caller last spoke). */
function saidThisTurn(messages: MessageParam[]): string {
  const out: string[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    const bs = blocksOf(m);
    if (m.role === "user" && bs.some((b) => b.type === "text")) break;
    if (m.role === "assistant") out.unshift(...bs.filter((b) => b.type === "text").map((b) => String(b.text)));
  }
  return out.join(" ");
}

const DAYS: Array<[RegExp, string]> = [
  [/\bkesho kutwa\b|\bday after tomorrow\b/i, "the day after tomorrow"],
  [/\b(jumatatu|monday)\b/i, "Monday"],
  [/\b(jumanne|tuesday)\b/i, "Tuesday"],
  [/\b(jumatano|wednesday)\b/i, "Wednesday"],
  [/\b(alhamisi|thursday)\b/i, "Thursday"],
  [/\b(ijumaa|friday)\b/i, "Friday"],
  [/\b(jumamosi|saturday)\b/i, "Saturday"],
  [/\b(jumapili|sunday)\b/i, "Sunday"],
  [/\b(kesho|tomorrow)\b/i, "tomorrow"],
  [/\b(leo|today|tonight|jioni)\b/i, "today"],
  [/\b(wiki ijayo|next week)\b/i, "next week"],
  [/\b(mwisho wa mwezi|end of (the )?month)\b/i, "the end of the month"],
];
/** The day in a promise ("Nitalipa Ijumaa hii" -> "Friday"), or "" if none was said. */
export function promiseDate(raw: string): string {
  const date = raw.match(/\b(\d{1,2})(st|nd|rd|th)\b/i);
  if (date) return `the ${date[1]}${date[2]!.toLowerCase()}`;
  return DAYS.find(([re]) => re.test(raw))?.[1] ?? "";
}

/** Offered to pass a loan request to the treasurer, in either language. */
const TREASURER_OFFER = /Shall I tell the treasurer\?|Nimjulishe mweka hazina\?/;

/** News from the other call, said the way a person would pass it on. */
function eventLine(ev: string, lang: Lang): string {
  const news = ev.replace(/\s*Offer to try another guarantor or a smaller amount\.?/, "").trim();
  const lead = /\baccepted\b/.test(ev) ? say(lang, "Good news! ", "Habari njema! ") : say(lang, "I've just heard back. ", "Nimepata jibu. ");
  const next = /\bdeclined\b/.test(ev)
    ? say(lang, " Would you like to try another guarantor, or a smaller amount?", " Ungependa kujaribu mdhamini mwingine, au kiasi kidogo?")
    : say(lang, " Is there anything else I can help with?", " Kuna jingine nikusaidie?");
  return lead + news + next;
}
const m = (o: unknown, lang: Lang) => (o as { en: string; sw: string })[lang];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function respondToTool(name: string, r: Record<string, unknown>, lang: Lang, role: string): Plan {
  const err = r.error as string | undefined;
  if (err) return { text: say(lang, `Sorry, ${String(r.message ?? "that didn't work")}.`, `Samahani, kuna tatizo: ${String(r.message ?? "")}.`) };
  switch (name) {
    case "identify_member": {
      if (r.verified) {
        const first = (r.member as { firstName: string }).firstName;
        // The PIN turn already began with a "let me check" line, so just thank them.
        if (role === "guarantor") return { text: say(lang, `Thank you, ${first}.`, `Asante, ${first}.`), tool: { name: "get_loan_request", input: {} } };
        if (role === "reminder") return { text: say(lang, `Thank you, ${first}.`, `Asante, ${first}.`), tool: { name: "get_statement", input: {} } };
        return { text: say(lang, `Thank you, ${first}. How can I help you today?`, `Asante, ${first}. Nikusaidie aje leo?`) };
      }
      if (r.reason === "locked") return { text: say(lang, "I'm sorry, that's too many wrong PINs. The treasurer has been told. Goodbye.", "Samahani, PIN imekosewa mara nyingi. Mweka hazina amejulishwa. Kwaheri."), tool: { name: "end_call", input: { reason: "pin locked" } } };
      if (r.reason === "need_name") return { text: say(lang, "Please tell me your full name as registered in the chama.", "Tafadhali niambie jina lako kamili kama lilivyo kwenye chama.") };
      return { text: say(lang, `That PIN didn't match. You have ${r.attemptsLeft} tries left.`, `PIN hiyo haikulingana. Umebaki na nafasi ${r.attemptsLeft}.`) };
    }
    case "get_statement": {
      const s = r as { member: { firstName: string }; savings: object; arrears: { kes: number; months: { en: string; sw: string }[] }; thisMonth: { month: { en: string; sw: string }; outstanding: { kes: number }; due: object }; nextMeeting: { en: string; sw: string } };
      const months = s.arrears.months.map((x) => x[lang]).join(lang === "sw" ? " na " : " and ");
      if (role === "reminder") {
        return {
          text: say(
            lang,
            `You are behind by ${m(s.arrears, lang)}, for ${months}. Our next meeting is ${s.nextMeeting.en}. Have you already paid, or when can you pay?`,
            `Uko nyuma kwa ${m(s.arrears, lang)}, kwa ${months}. Mkutano ujao ni ${s.nextMeeting.sw}. Umeshalipa, au utalipa lini?`,
          ),
        };
      }
      const arrears = s.arrears.kes > 0 ? say(lang, ` You are behind by ${m(s.arrears, lang)}, for ${months}.`, ` Uko nyuma kwa ${m(s.arrears, lang)}, kwa ${months}.`) : say(lang, " You are up to date.", " Hauna deni.");
      const thisMonth = s.thisMonth.outstanding.kes > 0 ? say(lang, ` Your ${s.thisMonth.month.en} contribution of ${m(s.thisMonth.due, lang)} is due by ${s.nextMeeting.en}.`, ` Mchango wa ${s.thisMonth.month.sw} wa ${m(s.thisMonth.due, lang)} unatakiwa kufikia ${s.nextMeeting.sw}.`) : "";
      return { text: say(lang, `You have saved ${m(s.savings, lang)}.`, `Umeweka akiba ya ${m(s.savings, lang)}.`) + arrears + thisMonth };
    }
    case "record_payment":
      return { text: say(lang, `Done. I've recorded ${m(r.amount, lang)} with code ${r.mpesaCodeSpelled}. The treasurer will confirm it. Anything else?`, `Sawa. Nimerekodi ${m(r.amount, lang)}, namba ya muamala ${r.mpesaCodeSpelled}. Mweka hazina atathibitisha. Kuna lingine?`) };
    case "check_loan_eligibility": {
      if (r.eligible) {
        return {
          text: say(
            lang,
            `You can borrow ${m(r.requested, lang)} over ${r.months} months. You would repay ${m(r.monthlyRepayment, lang)} a month, with ${m(r.interest, lang)} interest in total. Who will be your guarantor?`,
            `Unaweza kukopa ${m(r.requested, lang)} kwa miezi ${r.months}. Utalipa ${m(r.monthlyRepayment, lang)} kila mwezi, riba jumla ${m(r.interest, lang)}. Mdhamini wako ni nani?`,
          ),
        };
      }
      return { text: say(lang, `I'm sorry, that's not possible: ${(r.reasons as string[]).join(", ")}. The most you can borrow is ${m(r.maxLoan, lang)}.`, `Samahani, haiwezekani: ${(r.reasons as string[]).join(", ")}. Kiwango cha juu ni ${m(r.maxLoan, lang)}.`) };
    }
    case "request_loan": {
      if (!r.created) {
        const who = (r.guarantor as { firstName?: string } | undefined)?.firstName ?? say(lang, "them", "yeye");
        switch (r.reason) {
          case "guarantor_unreachable_on_this_line":
            return {
              text: say(
                lang,
                `On this line I can't phone ${who} to ask, so I haven't requested the loan yet. I can pass your request to the treasurer, or you can use the Chama Line web page, where a second phone rings for the guarantor. Shall I tell the treasurer?`,
                `Kwenye simu hii siwezi kumpigia ${who} kumuuliza, kwa hivyo sijaomba mkopo bado. Naweza kupeleka ombi lako kwa mweka hazina, au utumie ukurasa wa Chama Line, ambapo simu ya pili inalia kwa mdhamini. Nimjulishe mweka hazina?`,
              ),
            };
          case "could_not_call_guarantor":
            return {
              text: say(
                lang,
                `I couldn't reach ${who} by phone just now, so the loan hasn't been requested. You can try again in a few minutes, or I can pass it to the treasurer. Shall I tell the treasurer?`,
                `Sikuweza kumpata ${who} kwa simu sasa hivi, kwa hivyo mkopo haujaombwa. Unaweza kujaribu tena baada ya dakika chache, au nimpelekee mweka hazina. Nimjulishe mweka hazina?`,
              ),
            };
          case "ambiguous_guarantor":
            return { text: say(lang, `There is more than one: ${(r.candidates as string[]).join(" and ")}. Which one?`, `Wako zaidi ya mmoja: ${(r.candidates as string[]).join(" na ")}. Ni yupi?`) };
          default:
            return { text: say(lang, "I couldn't find a member by that name. Who is your guarantor?", "Sikumpata mwanachama wa jina hilo. Mdhamini wako ni nani?") };
        }
      }
      const g = (r.guarantor as { firstName: string }).firstName;
      if (r.calling) return { text: say(lang, `I'm calling ${g} right now to ask. Please stay on the line.`, `Ninampigia ${g} sasa hivi. Tafadhali subiri kwenye simu.`) };
      return { text: say(lang, `Your request is saved, but I can't reach ${g} by phone right now. The treasurer will follow up.`, `Ombi lako limehifadhiwa, lakini siwezi kumpata ${g} kwa simu sasa. Mweka hazina atafuatilia.`) };
    }
    case "get_loan_request":
      return {
        text: say(
          lang,
          `${(r.borrower as { firstName: string }).firstName} has asked to borrow ${m(r.amount, lang)} over ${r.months} months, repaying ${m(r.monthlyRepayment, lang)} a month. ${cap(m(r.coverHeldFromYourSavings, lang))} of your savings would be held as cover. Do you accept to guarantee it?`,
          `${(r.borrower as { firstName: string }).firstName} ameomba kukopa ${m(r.amount, lang)} kwa miezi ${r.months}, akilipa ${m(r.monthlyRepayment, lang)} kila mwezi. ${cap(m(r.coverHeldFromYourSavings, lang))} ya akiba yako itashikiliwa kama dhamana. Unakubali kumdhamini?`,
        ),
      };
    case "record_guarantor_decision":
      return { text: say(lang, "I'll let them and the treasurer know. Goodbye!", "Nitawajulisha na mweka hazina. Kwaheri!"), tool: { name: "end_call", input: { reason: "guarantor answered" } } };
    case "record_promise":
      return { text: say(lang, "Thank you, I've noted that for the treasurer. Goodbye!", "Asante, nimemwandikia mweka hazina. Kwaheri!"), tool: { name: "end_call", input: { reason: "promise recorded" } } };
    case "switch_language":
      return { text: r.language === "Swahili" ? "Sawa, tuendelee kwa Kiswahili. Nikusaidie aje?" : "Okay, let's continue in English. How can I help?" };
    case "notify_treasurer":
      return { text: say(lang, "I've let the treasurer know. They will call you back.", "Nimemjulisha mweka hazina. Atakupigia.") };
    default:
      return { text: "" };
  }
}

function respondToText(raw: string, req: LlmRequest, lang: Lang, role: string): Plan {
  const t = raw.toLowerCase();
  const verified = toolResults(req.messages, "identify_member").some((r) => r.verified);
  const event = raw.match(/<system_event>([\s\S]*?)<\/system_event>/);
  if (event) return { text: eventLine(event[1]!, lang) };

  // The switch is instant offline, and its result line greets them in the new language.
  if (/\b(kiswahili|swahili)\b/.test(t) && lang === "en") return { text: "", tool: { name: "switch_language", input: { language: "sw" } } };
  if (/\benglish\b/.test(t) && lang === "sw") return { text: "", tool: { name: "switch_language", input: { language: "en" } } };
  if (/\b(bye|goodbye|kwaheri|that'?s all|nothing else|hakuna)\b/.test(t)) {
    return { text: say(lang, "Thank you for calling Chama Line. Goodbye!", "Asante kwa kupiga Chama Line. Kwaheri!"), tool: { name: "end_call", input: { reason: "caller finished" } } };
  }

  const pin = pinIn(raw.replace(/\[caller typed on the keypad: ([\d ]+)\]/i, "$1"));
  if (!verified) {
    if (pin) return { text: filler(req, lang), tool: { name: "identify_member", input: { pin } } };
    if (role === "guarantor") return { text: say(lang, "Thank you. This is about a loan guarantee, so first, please tell me your four-digit chama PIN.", "Asante. Hii ni kuhusu udhamini wa mkopo, kwa hivyo kwanza niambie PIN yako ya tarakimu nne.") };
    return { text: say(lang, "Please tell me your four-digit chama PIN.", "Tafadhali niambie PIN yako ya tarakimu nne.") };
  }

  if (role === "guarantor") {
    if (/\b(yes|accept|ndio|ndiyo|sawa|nakubali|okay|sure)\b/.test(t)) return { text: say(lang, "Thank you.", "Asante."), tool: { name: "record_guarantor_decision", input: { decision: "accept" } } };
    if (/\b(no|decline|hapana|sikubali|siwezi)\b/.test(t)) return { text: say(lang, "Understood.", "Sawa, nimeelewa."), tool: { name: "record_guarantor_decision", input: { decision: "decline" } } };
    if (/(think|later|fikiri|baadaye)/.test(t)) return { text: say(lang, "Of course.", "Sawa kabisa."), tool: { name: "record_guarantor_decision", input: { decision: "undecided" } } };
    return { text: say(lang, "Do you accept to guarantee the loan, yes or no?", "Unakubali kudhamini mkopo, ndio au hapana?") };
  }

  const code = mpesaIn(raw);
  const amount = parseAmount(raw);
  if (code) return { text: say(lang, "Let me record that.", "Wacha nirekodi."), tool: { name: "record_payment", input: { amount: amount ?? 5000, mpesa_code: code } } };
  // A promise ("Nitalipa Ijumaa hii", "I'll pay on Friday") is not a payment: check it first.
  const promise = /\b(will pay|i'?ll pay|nitalipa|nitatuma|friday|ijumaa|next week|wiki ijayo|tomorrow|kesho)\b/.test(t);
  if (role === "reminder" && promise) {
    const owed = toolResults(req.messages, "get_statement").pop() as { arrears?: { kes: number } } | undefined;
    return { text: say(lang, "Okay.", "Sawa."), tool: { name: "record_promise", input: { amount: owed?.arrears?.kes ?? 5000, by_date: promiseDate(raw) } } };
  }
  if (!promise && /\b(paid|sent|already paid|nimetuma|nimelipa|nililipa|nimeshalipa|nimeshatuma)\b/.test(t)) {
    return { text: say(lang, "Please read me the M-Pesa code from your SMS.", "Tafadhali nisomee namba ya muamala ya M-Pesa kwenye SMS.") };
  }

  if (role === "reminder") {
    if (/\bby\b/.test(t)) {
      const owed = toolResults(req.messages, "get_statement").pop() as { arrears?: { kes: number } } | undefined;
      return { text: say(lang, "Okay.", "Sawa."), tool: { name: "record_promise", input: { amount: owed?.arrears?.kes ?? 5000, by_date: promiseDate(raw) } } };
    }
    return { text: say(lang, "When do you think you can pay?", "Unadhani utalipa lini?") };
  }

  const prevAsk = lastAssistantText(req.messages);
  const offeredTreasurer = TREASURER_OFFER.test(prevAsk);
  if (offeredTreasurer) {
    const loan = lastToolUse(req.messages.filter((x) => x.role === "assistant" && blocksOf(x).some((b) => b.type === "tool_use" && b.name === "request_loan")))?.input as { amount?: number; months?: number; guarantor_name?: string } | undefined;
    if (/\b(try again|jaribu tena)\b/.test(t) && loan) return { text: say(lang, "Okay, trying again.", "Sawa, najaribu tena."), tool: { name: "request_loan", input: loan } };
    if (/\b(yes|yeah|sure|please|okay|ok|ndio|ndiyo|sawa|tafadhali)\b/.test(t) && !/\b(no|hapana)\b/.test(t)) {
      const message = `Loan request to pass on: ${(loan?.amount ?? 0).toLocaleString()} shillings over ${loan?.months ?? "?"} months, guarantor ${loan?.guarantor_name ?? "not named"}. The guarantor could not be phoned during the call.`;
      return { text: "", tool: { name: "notify_treasurer", input: { message } } };
    }
    if (/\b(no|hapana|don'?t|usi)\b/.test(t)) return { text: say(lang, "Okay. Is there anything else I can help with?", "Sawa. Kuna jingine nikusaidie?") };
  }
  if (!offeredTreasurer && /guarantor|mdhamini/i.test(prevAsk) && /[a-z]{3,}/.test(t) && !/\b(no|hapana)\b/.test(t)) {
    const check = lastToolUse(req.messages.filter((x) => x.role === "assistant" && blocksOf(x).some((b) => b.type === "tool_use" && b.name === "check_loan_eligibility")));
    const input = check?.input as { amount?: number; months?: number } | undefined;
    const name = raw.replace(/^(my guarantor is|guarantor is|it'?s|ni|mdhamini wangu ni)\s+/i, "").replace(/[.?!]/g, "").trim();
    return { text: say(lang, "Sawa.", "Sawa."), tool: { name: "request_loan", input: { amount: input?.amount ?? 10_000, months: input?.months ?? 3, guarantor_name: name } } };
  }
  if (/(loan|mkopo|borrow|kopa)/.test(t)) {
    if (amount) return { text: filler(req, lang), tool: { name: "check_loan_eligibility", input: { amount, months: parseMonths(raw) ?? 3 } } };
    return { text: say(lang, "How much would you like to borrow, and over how many months?", "Ungependa kukopa pesa ngapi, na kwa miezi mingapi?") };
  }
  if (/(balance|statement|owe|how much|salio|deni|savings|akiba|contribution|mchango)/.test(t)) {
    return { text: filler(req, lang), tool: { name: "get_statement", input: {} } };
  }
  if (/(treasurer|person|human|mtu|mweka hazina)/.test(t)) {
    return { text: "", tool: { name: "notify_treasurer", input: { message: `Caller asked to speak to a person: "${raw.slice(0, 120)}"` } } };
  }
  return { text: say(lang, "I can tell you your balance, record an M-Pesa payment, or check a loan. What would you like?", "Naweza kukueleza salio lako, kurekodi malipo ya M-Pesa, au kuangalia mkopo. Ungependa nini?") };
}

export function decide(req: LlmRequest): Plan {
  const role = /ROLE: guarantor/.test(req.system) ? "guarantor" : /ROLE: reminder/.test(req.system) ? "reminder" : "member";
  const lang = currentLang(req.messages);
  const last = req.messages[req.messages.length - 1];
  const blocks = blocksOf(last);
  const results = blocks.filter((b) => b.type === "tool_result");
  const texts = blocks.filter((b) => b.type === "text").map((b) => String(b.text));
  const speech = texts.filter((x) => !x.startsWith("<call_context>") && !x.startsWith("[The caller interrupted")).pop();
  if (speech) return respondToText(speech, req, lang, role);
  if (results.length) {
    const tu = lastToolUse(req.messages);
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(String(results[results.length - 1]!.content));
    } catch {
      /* ignore */
    }
    if (tu) {
      const plan = respondToTool(tu.name, parsed, lang, role);
      // At most one "let me check" line per turn.
      if (FILLER_RE.test(saidThisTurn(req.messages))) plan.text = plan.text.replace(FILLERS_ALL, "").trim();
      return plan;
    }
  }
  return { text: say(lang, "Sorry, could you say that again?", "Samahani, unaweza kurudia?") };
}

let toolSeq = 0;

export class ScriptedLlm implements Llm {
  readonly name = "scripted";
  constructor(private msPerWord = 25) {}

  stream(req: LlmRequest): LlmStream {
    const plan = decide(req);
    const listeners: ((d: string) => void)[] = [];
    let aborted = false;
    let rejectFinal: ((e: Error) => void) | null = null;
    const final = new Promise<LlmResult>((resolve, reject) => {
      rejectFinal = reject;
      const words = plan.text ? plan.text.split(/(?<= )/) : [];
      let i = 0;
      const tick = () => {
        if (aborted) return;
        if (i < words.length) {
          for (const fn of listeners) fn(words[i]!);
          i++;
          setTimeout(tick, this.msPerWord);
          return;
        }
        const content: ContentBlock[] = [];
        if (plan.text) content.push({ type: "text", text: plan.text, citations: null } as ContentBlock);
        if (plan.tool) content.push({ type: "tool_use", id: `toolu_sim_${++toolSeq}`, name: plan.tool.name, input: plan.tool.input } as unknown as ContentBlock);
        resolve({ content, stopReason: plan.tool ? "tool_use" : "end_turn" });
      };
      setTimeout(tick, this.msPerWord);
    });
    return {
      onText: (fn) => void listeners.push(fn),
      final: () => final,
      abort: () => {
        aborted = true;
        const e = new Error("aborted");
        e.name = "AbortError";
        rejectFinal?.(e);
      },
    };
  }
}
