import type { ZodType } from "zod";

export type Effort = "low" | "medium" | "high";

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

export const ZERO_USAGE: Usage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadInputTokens: 0,
  cacheCreationInputTokens: 0,
};

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
    cacheCreationInputTokens: a.cacheCreationInputTokens + b.cacheCreationInputTokens,
  };
}

export interface PromptRequest {
  system: string;
  user: string;
}

export interface StructuredRequest<T> extends PromptRequest {
  schema: ZodType<T>;
  effort: Effort;
  maxTokens: number;
}

/** The single seam between the pipeline and a model vendor. */
export interface LlmProvider {
  generateStructured<T>(req: StructuredRequest<T>): Promise<{ data: T; usage: Usage }>;
  countInputTokens(req: PromptRequest): Promise<number>;
  /** Verifies the key without generating (and paying for) output. */
  testKey(): Promise<void>;
}

export type LlmErrorKind =
  | "auth"
  | "permission"
  | "rate-limit"
  | "overloaded"
  | "bad-request"
  | "api"
  | "network"
  | "refusal"
  | "max-tokens"
  | "parse";

/** A provider failure with a message a non-technical user can act on. */
export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  constructor(kind: LlmErrorKind, message: string) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
  }
}
