import { dollarsFor } from "../llm/pricing";
import type { LlmProvider, PromptRequest, Usage } from "../llm/provider";
import { VERIFIER_SYSTEM } from "./prompts";
import { VERIFIER_MAX_TOKENS } from "./verify-semantic";
import { WRITER_MAX_TOKENS } from "./write";

/** Rough tokens for text that is not counted exactly (about 3.5 characters per token, rounded up). */
export function roughTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

/** Share of max_tokens assumed for the low end of the range. Thinking tokens bill as output. */
const LOW_OUTPUT_SHARE = 0.15;

export interface CostInputs {
  /** Exact writer input tokens from token counting. */
  writerInputTokens: number;
  /** Approximate tokens of the fact ledger (the verifier sees cited facts). */
  ledgerTokens: number;
  writerMaxTokens?: number;
  verifierMaxTokens?: number;
  verifierSystemTokens?: number;
}

export interface CostRange {
  low: number;
  high: number;
  writerInputTokens: number;
}

/**
 * Low: writer and verifier each produce a modest share of their output cap and
 * nothing needs repair. High: both use their full output caps, plus one repair
 * round (another writer call and another verifier call).
 */
export function costRange(inputs: CostInputs): CostRange {
  const writerMax = inputs.writerMaxTokens ?? WRITER_MAX_TOKENS;
  const verifierMax = inputs.verifierMaxTokens ?? VERIFIER_MAX_TOKENS;
  const verifierSystem = inputs.verifierSystemTokens ?? roughTokens(VERIFIER_SYSTEM);

  const pass = (outputShare: number) => {
    const writerOut = writerMax * outputShare;
    const verifierIn = verifierSystem + writerOut + inputs.ledgerTokens;
    const verifierOut = verifierMax * outputShare;
    return dollarsFor({ input: inputs.writerInputTokens + verifierIn, output: writerOut + verifierOut });
  };

  return {
    low: pass(LOW_OUTPUT_SHARE),
    high: pass(1) * 2,
    writerInputTokens: inputs.writerInputTokens,
  };
}

export async function estimateCost(provider: LlmProvider, writer: PromptRequest, ledgerText: string): Promise<CostRange> {
  const writerInputTokens = await provider.countInputTokens(writer);
  return costRange({ writerInputTokens, ledgerTokens: roughTokens(ledgerText) });
}

/** Actual cost of a run from its recorded usage. */
export function actualCost(usage: Usage): number {
  return dollarsFor({
    input: usage.inputTokens,
    output: usage.outputTokens,
    cacheRead: usage.cacheReadInputTokens,
    cacheWrite: usage.cacheCreationInputTokens,
  });
}
