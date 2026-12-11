import { brandAllowlist, type Brand } from "../domain/brand";
import { buildFacts, type Fact } from "../domain/facts";
import { newId, type ContentItem, type ContentKind, type ContentOptions, type Platform } from "../domain/content";
import type { Trip } from "../domain/trip";
import type { LlmProvider } from "../llm/provider";
import { estimateCost, type CostRange } from "./estimate-cost";
import { applySegmentEdit } from "./finalise";
import { PLATFORM_LIMITS } from "./platform-limits";
import { ledgerLines, PLATFORM_NAMES, type WritingTask } from "./prompts";
import { runPipeline, verifySegments, type PipelineStage } from "./run-pipeline";
import { writerRequest } from "./write";

export const DEFAULT_BLOG_WORDS = 600;

export interface GenerateRequest {
  kind: ContentKind;
  platform?: Platform;
  trips: Trip[];
  brand: Brand | undefined;
  options: ContentOptions;
}

/** The union of the selected trips' facts; IDs already carry each trip's ID. */
export function factsFor(trips: Trip[]): Fact[] {
  return trips.flatMap(buildFacts);
}

export function taskFor(req: GenerateRequest): WritingTask {
  switch (req.kind) {
    case "trip-rewrite":
      return { kind: "trip-rewrite", tripTitle: req.trips[0]?.title ?? "" };
    case "blog":
      return { kind: "blog", targetWords: req.options.targetWords ?? DEFAULT_BLOG_WORDS, angle: req.options.angle };
    case "social": {
      const platform = req.platform ?? "instagram";
      return { kind: "social", platform, charLimit: req.options.charLimit ?? PLATFORM_LIMITS[platform], angle: req.options.angle };
    }
  }
}

export function titleFor(req: GenerateRequest): string {
  const names = req.trips.map((t) => t.title).join(" + ");
  switch (req.kind) {
    case "trip-rewrite":
      return `Trip rewrite: ${names}`;
    case "blog":
      return `Blog post: ${names}`;
    case "social":
      return `${PLATFORM_NAMES[req.platform ?? "instagram"]} post: ${names}`;
  }
}

export async function estimateFor(provider: LlmProvider, req: GenerateRequest): Promise<CostRange> {
  const facts = factsFor(req.trips);
  return estimateCost(provider, writerRequest({ brand: req.brand, facts }, taskFor(req)), ledgerLines(facts));
}

/**
 * Runs the pipeline and returns a content item. Passing `replacing` keeps that
 * item's id and creation time (regenerate and shorten).
 */
export async function generateContent(
  provider: LlmProvider,
  req: GenerateRequest,
  onProgress?: (stage: PipelineStage) => void,
  replacing?: ContentItem,
  now = new Date(),
): Promise<ContentItem> {
  const facts = factsFor(req.trips);
  const result = await runPipeline({
    provider,
    brand: req.brand,
    facts,
    allowlist: brandAllowlist(req.brand),
    task: taskFor(req),
    onProgress,
  });
  return {
    id: replacing?.id ?? newId("c"),
    kind: req.kind,
    ...(req.platform ? { platform: req.platform } : {}),
    title: titleFor(req),
    tripIds: req.trips.map((t) => t.id),
    tripRevisions: Object.fromEntries(req.trips.map((t) => [t.id, t.revision])),
    options: req.options,
    segments: result.segments,
    verdicts: result.verdicts,
    overrides: [],
    status: result.status,
    usage: result.usage,
    createdAt: replacing?.createdAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

/** Re-verifies one user-edited segment against the content's trips and applies the edit. */
export async function reverifySegment(
  provider: LlmProvider,
  item: ContentItem,
  segmentId: string,
  text: string,
  trips: Trip[],
  brand: Brand | undefined,
): Promise<ContentItem> {
  const segment = item.segments.find((s) => s.id === segmentId);
  if (!segment) throw new Error("That segment no longer exists.");
  const edited = { ...segment, text: text.trim() };
  const { verdicts, usage } = await verifySegments(provider, [edited], factsFor(trips), brandAllowlist(brand));
  const verdict = verdicts[segmentId] ?? { status: "unclear" as const, reasons: ["No result from the fact check."] };
  const updated = applySegmentEdit(item, segmentId, text, verdict);
  return {
    ...updated,
    usage: {
      inputTokens: item.usage.inputTokens + usage.inputTokens,
      outputTokens: item.usage.outputTokens + usage.outputTokens,
      cacheReadInputTokens: item.usage.cacheReadInputTokens + usage.cacheReadInputTokens,
      cacheCreationInputTokens: item.usage.cacheCreationInputTokens + usage.cacheCreationInputTokens,
    },
  };
}
