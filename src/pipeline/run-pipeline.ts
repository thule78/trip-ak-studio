import { factsById, type Fact } from "../domain/facts";
import { newId, type Segment, type Verdict } from "../domain/content";
import { addUsage, ZERO_USAGE, type LlmProvider, type Usage } from "../llm/provider";
import type { Brand } from "../domain/brand";
import type { WritingTask } from "./prompts";
import { checkSegment } from "./verify-deterministic";
import { mergeVerdict, verifySemantic } from "./verify-semantic";
import { repair, write } from "./write";
import { computeStatus } from "./finalise";

export type PipelineStage = "writing" | "checking" | "repairing" | "rechecking" | "done";

export interface PipelineInput {
  provider: LlmProvider;
  brand: Brand | undefined;
  facts: Fact[];
  allowlist: string[];
  task: WritingTask;
  onProgress?: (stage: PipelineStage) => void;
}

export interface PipelineResult {
  segments: Segment[];
  verdicts: Record<string, Verdict>;
  status: "needs-review" | "verified";
  usage: Usage;
}

/** Deterministic plus semantic verification of the given segments. */
export async function verifySegments(
  provider: LlmProvider,
  segments: Segment[],
  facts: Fact[],
  allowlist: string[],
): Promise<{ verdicts: Record<string, Verdict>; usage: Usage }> {
  if (segments.length === 0) return { verdicts: {}, usage: ZERO_USAGE };
  const byId = factsById(facts);
  const { results, usage } = await verifySemantic(
    provider,
    segments.map((s, index) => ({ index, text: s.text, factIds: s.factIds })),
    byId,
  );
  const verdicts: Record<string, Verdict> = {};
  segments.forEach((s, index) => {
    verdicts[s.id] = mergeVerdict(checkSegment(s, { facts: byId, allowlist }), results.get(index));
  });
  return { verdicts, usage };
}

/**
 * Write, verify every segment, repair unsupported segments once, re-verify the
 * repaired ones, and report the resulting status. Never marks anything final.
 */
export async function runPipeline(input: PipelineInput): Promise<PipelineResult> {
  const { provider, brand, facts, allowlist, task, onProgress } = input;
  const ctx = { provider, brand, facts };
  let usage = ZERO_USAGE;

  onProgress?.("writing");
  const written = await write(ctx, task);
  usage = addUsage(usage, written.usage);
  let segments: Segment[] = written.data.segments
    .filter((s) => s.text.trim() !== "")
    .map((s, i) => ({ id: newId("s"), text: s.text.trim(), factIds: s.factIds, newParagraph: i === 0 || s.newParagraph }));

  onProgress?.("checking");
  const first = await verifySegments(provider, segments, facts, allowlist);
  usage = addUsage(usage, first.usage);
  const verdicts = { ...first.verdicts };

  const flagged = segments
    .map((s, index) => ({ s, index }))
    .filter(({ s }) => verdicts[s.id]?.status === "unsupported");

  if (flagged.length > 0) {
    onProgress?.("repairing");
    const repaired = await repair(
      ctx,
      flagged.map(({ s, index }) => ({ index, text: s.text, factIds: s.factIds, reasons: verdicts[s.id]?.reasons ?? [] })),
    );
    usage = addUsage(usage, repaired.usage);

    const flaggedIndexes = new Set(flagged.map((f) => f.index));
    const dropped = new Set<string>();
    const changed: Segment[] = [];
    for (const r of repaired.data.repairs) {
      if (!flaggedIndexes.has(r.index)) continue; // the writer may only touch flagged segments
      const original = segments[r.index];
      if (!original) continue;
      if (r.text.trim() === "") {
        dropped.add(original.id);
        continue;
      }
      const updated = { ...original, text: r.text.trim(), factIds: r.factIds };
      segments[r.index] = updated;
      changed.push(updated);
    }
    segments = segments.filter((s) => !dropped.has(s.id));
    for (const id of dropped) delete verdicts[id];
    if (segments[0]) segments[0] = { ...segments[0], newParagraph: true };

    if (changed.length > 0) {
      onProgress?.("rechecking");
      const recheck = await verifySegments(provider, changed, facts, allowlist);
      usage = addUsage(usage, recheck.usage);
      Object.assign(verdicts, recheck.verdicts);
    }
  }

  onProgress?.("done");
  return { segments, verdicts, status: computeStatus(segments, verdicts), usage };
}
