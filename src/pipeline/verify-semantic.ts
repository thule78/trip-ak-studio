import type { Fact } from "../domain/facts";
import type { Verdict } from "../domain/content";
import type { LlmProvider, Usage } from "../llm/provider";
import { VERIFIER_SYSTEM, verifierUser, type SegmentForVerification } from "./prompts";
import { VerifierOutputSchema } from "./schemas";
import type { CheckResult } from "./verify-deterministic";

export const VERIFIER_MAX_TOKENS = 16_000;
export const VERIFIER_EFFORT = "high" as const;

export interface SemanticResult {
  verdict: Verdict["status"];
  unsupportedSpan: string;
  reason: string;
}

export async function verifySemantic(
  provider: LlmProvider,
  segments: { index: number; text: string; factIds: string[] }[],
  facts: Map<string, Fact>,
): Promise<{ results: Map<number, SemanticResult>; usage: Usage }> {
  const items: SegmentForVerification[] = segments.map((s) => ({
    index: s.index,
    text: s.text,
    citedFacts: s.factIds.map((id) => facts.get(id)).filter((f): f is Fact => f !== undefined),
  }));
  const { data, usage } = await provider.generateStructured({
    system: VERIFIER_SYSTEM,
    user: verifierUser(items),
    schema: VerifierOutputSchema,
    effort: VERIFIER_EFFORT,
    maxTokens: VERIFIER_MAX_TOKENS,
  });
  const results = new Map<number, SemanticResult>();
  for (const r of data.results) results.set(r.index, { verdict: r.verdict, unsupportedSpan: r.unsupportedSpan, reason: r.reason });
  return { results, usage };
}

/** A deterministic failure always wins over a semantic "supported". */
export function mergeVerdict(det: CheckResult, sem: SemanticResult | undefined): Verdict {
  const semReason = sem?.reason.trim() ? [`Fact check: ${sem.reason.trim()}`] : [];
  if (!det.ok) {
    return {
      status: "unsupported",
      reasons: [...det.problems, ...(sem && sem.verdict !== "supported" ? semReason : [])],
      ...(sem?.unsupportedSpan ? { unsupportedSpan: sem.unsupportedSpan } : {}),
    };
  }
  if (!sem) return { status: "unclear", reasons: ["The fact checker returned no result for this segment."] };
  return {
    status: sem.verdict,
    reasons: sem.verdict === "supported" ? [] : semReason,
    ...(sem.verdict !== "supported" && sem.unsupportedSpan ? { unsupportedSpan: sem.unsupportedSpan } : {}),
  };
}
