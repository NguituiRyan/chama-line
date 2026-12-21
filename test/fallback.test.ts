// The offline brain takes over a turn when Claude fails before speaking.

import assert from "node:assert/strict";
import { test } from "node:test";
import { FallbackLlm } from "../src/agent/fallback.ts";
import type { ContentBlock, Llm, LlmResult, LlmStream } from "../src/agent/llm.ts";

/** A brain that says `words`, then finishes or fails as told. */
function fake(name: string, words: string[], outcome: "ok" | "fail" | "hang"): Llm & { calls: number } {
  const brain = {
    name,
    calls: 0,
    stream(): LlmStream {
      brain.calls++;
      const fns: ((d: string) => void)[] = [];
      let abortFn: (() => void) | null = null;
      const final = new Promise<LlmResult>((resolve, reject) => {
        abortFn = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        setTimeout(() => {
          for (const w of words) fns.forEach((fn) => fn(w));
          const text = words.join("");
          if (outcome === "ok") resolve({ content: [{ type: "text", text, citations: null } as ContentBlock], stopReason: "end_turn" });
          if (outcome === "fail") reject(new Error("503 overloaded"));
        }, 5);
      });
      return { onText: (fn) => void fns.push(fn), final: () => final, abort: () => abortFn?.() };
    },
  };
  return brain;
}

async function say(llm: Llm) {
  const s = llm.stream({ system: "", tools: [], messages: [] });
  let heard = "";
  s.onText((d) => (heard += d));
  const r = await s.final();
  return { heard, text: (r.content[0] as { text: string }).text };
}

test("a failed silent turn is re-run on the backup, and the breaker keeps the next turn there", async () => {
  const primary = fake("claude", [], "fail");
  const backup = fake("scripted", ["Hello ", "there"], "ok");
  const llm = new FallbackLlm(primary, backup, { coolOffMs: 60_000 });
  assert.deepEqual(await say(llm), { heard: "Hello there", text: "Hello there" });
  assert.equal(llm.degraded, true);
  await say(llm);
  assert.equal(primary.calls, 1, "the second turn should skip the failing brain");
  assert.equal(backup.calls, 2);
});

test("Claude is tried again after the cool-off", async () => {
  let t = 0;
  const primary = fake("claude", [], "fail");
  const llm = new FallbackLlm(primary, fake("scripted", ["ok"], "ok"), { coolOffMs: 1000, now: () => t });
  await say(llm);
  t = 1001;
  await say(llm);
  assert.equal(primary.calls, 2);
});

test("a primary that stays silent too long is abandoned for the backup", async () => {
  const llm = new FallbackLlm(fake("claude", [], "hang"), fake("scripted", ["still here"], "ok"), { firstEventMs: 50 });
  assert.equal((await say(llm)).heard, "still here");
});

test("a turn that fails after speaking is not re-run (the caller would hear two answers)", async () => {
  const backup = fake("scripted", ["second answer"], "ok");
  const llm = new FallbackLlm(fake("claude", ["First "], "fail"), backup);
  await assert.rejects(say(llm), /503/);
  assert.equal(backup.calls, 0);
});

test("a healthy primary is used as is", async () => {
  const backup = fake("scripted", ["no"], "ok");
  const llm = new FallbackLlm(fake("claude", ["Habari ", "yako"], "ok"), backup);
  assert.equal((await say(llm)).heard, "Habari yako");
  assert.equal(backup.calls, 0);
  assert.equal(llm.degraded, false);
});
