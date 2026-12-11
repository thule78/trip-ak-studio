import type { LlmProvider, PromptRequest, StructuredRequest, Usage } from "./llm/provider";

type Handler = (req: StructuredRequest<unknown>) => unknown;

/**
 * Test double for LlmProvider: replies come from a queue of handlers, one per
 * call, and every reply is validated against the request's schema exactly as
 * the real structured-output path would require.
 */
export class ScriptedProvider implements LlmProvider {
  readonly calls: StructuredRequest<unknown>[] = [];
  private readonly queue: Handler[];

  constructor(handlers: Handler[], private readonly usagePerCall: Usage = { inputTokens: 100, outputTokens: 50, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 }) {
    this.queue = [...handlers];
  }

  async generateStructured<T>(req: StructuredRequest<T>): Promise<{ data: T; usage: Usage }> {
    this.calls.push(req as StructuredRequest<unknown>);
    const handler = this.queue.shift();
    if (!handler) throw new Error(`Unexpected model call #${this.calls.length}`);
    return { data: req.schema.parse(handler(req as StructuredRequest<unknown>)), usage: this.usagePerCall };
  }

  async countInputTokens(req: PromptRequest): Promise<number> {
    return Math.ceil((req.system.length + req.user.length) / 4);
  }

  async testKey(): Promise<void> {}

  get remaining(): number {
    return this.queue.length;
  }
}

/** A verifier reply that marks every segment in the request with the given verdicts by index (default supported). */
export function verifierReply(verdicts: Record<number, "supported" | "unsupported" | "unclear"> = {}): Handler {
  return (req) => {
    const indexes = [...req.user.matchAll(/^Segment (\d+):/gm)].map((m) => Number(m[1]));
    return {
      results: indexes.map((index) => {
        const verdict = verdicts[index] ?? "supported";
        return { index, verdict, unsupportedSpan: verdict === "supported" ? "" : "span", reason: verdict === "supported" ? "" : "Not in the cited facts." };
      }),
    };
  };
}
