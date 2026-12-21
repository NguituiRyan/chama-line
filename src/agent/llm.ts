// LLM adapter: Claude over the streaming Messages API, plus a small interface
// so the offline scripted brain (scripted.ts) can stand in without an API key.

import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";

export type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
export type ContentBlockParam = Anthropic.Beta.Messages.BetaContentBlockParam;
export type ToolDef = Anthropic.Beta.Messages.BetaTool;
export type ContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
export type ToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;
export type ToolResultBlockParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export interface LlmRequest {
  system: string;
  tools: ToolDef[];
  messages: MessageParam[];
}

export interface LlmUsage {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

export interface LlmResult {
  content: ContentBlock[];
  stopReason: string | null;
  /** Token counts, when the brain reports them (Claude does; the offline brain doesn't). */
  usage?: LlmUsage;
}

export interface LlmStream {
  onText(fn: (delta: string) => void): void;
  final(): Promise<LlmResult>;
  abort(): void;
}

export interface Llm {
  readonly name: string;
  stream(req: LlmRequest): LlmStream;
}

/** True when the error came from our own abort() (caller interrupted). */
export function isAbort(err: unknown): boolean {
  return err instanceof Anthropic.APIUserAbortError || (err instanceof Error && err.name === "AbortError");
}

// Server-side refusal fallbacks exist for the Opus/Sonnet 5.x and Fable lines, not Haiku.
const supportsFallbacks = (model: string) => /^claude-(opus-5|sonnet-5-5|fable)/.test(model);
const supportsFast = (model: string) => model === "claude-opus-5-5";

export class ClaudeLlm implements Llm {
  readonly name: string;
  private client = new Anthropic();

  constructor(
    private model = config.llm.model,
    private effort = config.llm.effort,
    private fast = config.llm.fast,
  ) {
    this.name = `claude:${model}`;
  }

  stream(req: LlmRequest): LlmStream {
    const fallbacks = supportsFallbacks(this.model);
    const stream = this.client.beta.messages.stream({
      model: this.model,
      max_tokens: 16000,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      // Optionally cache the conversation so far too (LLM_CACHE_HISTORY=1; see config.ts).
      ...(config.llm.cacheHistory ? { cache_control: { type: "ephemeral" as const } } : {}),
      tools: req.tools,
      messages: req.messages,
      thinking: { type: "adaptive" },
      output_config: { effort: this.effort },
      ...(fallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      ...(this.fast && supportsFast(this.model) ? { speed: "fast" as const } : {}),
    });
    return {
      onText: (fn) => {
        stream.on("text", fn);
      },
      final: async () => {
        const msg = await stream.finalMessage();
        const u = msg.usage;
        return {
          content: msg.content,
          stopReason: msg.stop_reason,
          usage: { input: u.input_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0, output: u.output_tokens },
        };
      },
      abort: () => stream.abort(),
    };
  }
}
