// Spoken amounts for the phone. TTS engines read "KES 48,000" unpredictably,
// so tools hand the model ready-made words in English and Kenyan Swahili.

export type Lang = "en" | "sw";

const EN_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function enBelow1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (rest) {
    if (h) parts.push("and");
    if (rest < 20) parts.push(EN_ONES[rest]!);
    else {
      const t = Math.floor(rest / 10);
      const o = rest % 10;
      parts.push(o ? `${EN_TENS[t]}-${EN_ONES[o]}` : EN_TENS[t]!);
    }
  }
  return parts.join(" ");
}

export function numberToEnglish(n: number): string {
  n = Math.round(Math.abs(n));
  if (n === 0) return "zero";
  const scales: [number, string][] = [
    [1_000_000_000, "billion"],
    [1_000_000, "million"],
    [1_000, "thousand"],
  ];
  const parts: string[] = [];
  let rest = n;
  for (const [size, word] of scales) {
    if (rest >= size) {
      parts.push(`${enBelow1000(Math.floor(rest / size))} ${word}`);
      rest %= size;
    }
  }
  if (rest) parts.push(rest < 100 && parts.length ? `and ${enBelow1000(rest)}` : enBelow1000(rest));
  return parts.join(" ");
}

const SW_ONES = ["sifuri", "moja", "mbili", "tatu", "nne", "tano", "sita", "saba", "nane", "tisa"];
const SW_TENS = ["", "kumi", "ishirini", "thelathini", "arobaini", "hamsini", "sitini", "sabini", "themanini", "tisini"];

function swBelow100(n: number): string {
  if (n < 10) return SW_ONES[n]!;
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${SW_TENS[t]} na ${SW_ONES[o]}` : SW_TENS[t]!;
}

function swBelow1000(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (!h) return swBelow100(rest);
  const head = `mia ${SW_ONES[h]}`;
  return rest ? `${head} na ${swBelow100(rest)}` : head;
}

// Kenyan usage: elfu (thousand), laki (hundred thousand), milioni.
export function numberToSwahili(n: number): string {
  n = Math.round(Math.abs(n));
  if (n === 0) return "sifuri";
  const parts: string[] = [];
  let rest = n;
  const millions = Math.floor(rest / 1_000_000);
  if (millions) {
    parts.push(`milioni ${swBelow1000(millions)}`);
    rest %= 1_000_000;
  }
  const laki = Math.floor(rest / 100_000);
  if (laki) {
    parts.push(`laki ${SW_ONES[laki]}`);
    rest %= 100_000;
  }
  const thousands = Math.floor(rest / 1000);
  if (thousands) {
    parts.push(`elfu ${swBelow100(thousands)}`);
    rest %= 1000;
  }
  if (rest) parts.push(swBelow1000(rest));
  return parts.join(" na ");
}

/** "forty-eight thousand shillings" / "shilingi elfu arobaini na nane" */
export function spokenShillings(amount: number, lang: Lang): string {
  const n = Math.round(amount);
  if (lang === "sw") return `shilingi ${numberToSwahili(n)}`;
  return `${numberToEnglish(n)} shilling${n === 1 ? "" : "s"}`;
}

/** Both languages at once, so the model can answer in whichever the call is using. */
export function money(amount: number) {
  const n = Math.round(amount);
  return {
    kes: n,
    en: spokenShillings(n, "en"),
    sw: spokenShillings(n, "sw"),
  };
}

export function formatKes(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString("en-KE")}`;
}
