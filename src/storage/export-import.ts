import { z } from "zod";
import { TripSchema } from "../domain/trip";
import { BrandSchema } from "../domain/brand";
import type { ContentItem } from "../domain/content";
import { computeStatus, unresolvedSegments } from "../pipeline/finalise";
import { BRAND_KEY, getDb } from "./db";

const UsageSchema = z.object({
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadInputTokens: z.number(),
  cacheCreationInputTokens: z.number(),
});

const ContentItemSchema: z.ZodType<ContentItem> = z.object({
  id: z.string().min(1),
  kind: z.enum(["trip-rewrite", "blog", "social"]),
  platform: z.enum(["instagram", "facebook", "linkedin", "x"]).optional(),
  title: z.string(),
  tripIds: z.array(z.string()),
  tripRevisions: z.record(z.string(), z.number()),
  options: z.object({
    angle: z.string().optional(),
    targetWords: z.number().optional(),
    charLimit: z.number().optional(),
  }),
  segments: z.array(
    z.object({ id: z.string(), text: z.string(), factIds: z.array(z.string()), newParagraph: z.boolean() }),
  ),
  verdicts: z.record(
    z.string(),
    z.object({
      status: z.enum(["supported", "unsupported", "unclear"]),
      reasons: z.array(z.string()),
      unsupportedSpan: z.string().optional(),
    }),
  ),
  overrides: z.array(z.object({ segmentId: z.string(), reason: z.string().min(1), at: z.string() })),
  status: z.enum(["needs-review", "verified", "final"]),
  usage: UsageSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ExportSchema = z.object({
  app: z.literal("trip-voice-writer"),
  version: z.literal(1),
  exportedAt: z.string(),
  trips: z.array(TripSchema),
  brand: BrandSchema.nullable(),
  content: z.array(ContentItemSchema),
});

export type ExportFile = z.infer<typeof ExportSchema>;

/** Everything except settings: the API key is never exported. */
export async function exportAll(): Promise<ExportFile> {
  const db = await getDb();
  return {
    app: "trip-voice-writer",
    version: 1,
    exportedAt: new Date().toISOString(),
    trips: await db.getAll("trips"),
    brand: (await db.get("brand", BRAND_KEY)) ?? null,
    content: await db.getAll("content"),
  };
}

export type ParseResult = { ok: true; data: ExportFile } | { ok: false; error: string };

export function parseExport(json: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  const result = ExportSchema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, error: `This is not a Trip Voice Writer backup (${first?.path.join(".") || "file"}: ${first?.message}).` };
  }
  return { ok: true, data: { ...result.data, content: result.data.content.map(withEarnedStatus) } };
}

/**
 * A backup may be old or hand-edited, so an item's status is recomputed from
 * its verdicts instead of trusted. "final" survives only when every flagged
 * segment has a recorded override.
 */
export function withEarnedStatus(item: ContentItem): ContentItem {
  if (item.status === "final" && unresolvedSegments(item).length === 0 && item.segments.length > 0) return item;
  return { ...item, status: computeStatus(item.segments, item.verdicts) };
}

/** Replaces all trips, brand and content with the file's contents. Settings are kept. */
export async function importAll(data: ExportFile): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["trips", "brand", "content"], "readwrite");
  await Promise.all([tx.objectStore("trips").clear(), tx.objectStore("brand").clear(), tx.objectStore("content").clear()]);
  for (const trip of data.trips) await tx.objectStore("trips").put(trip);
  if (data.brand) await tx.objectStore("brand").put(data.brand, BRAND_KEY);
  for (const item of data.content) await tx.objectStore("content").put(item);
  await tx.done;
}

export async function hasAnyData(): Promise<boolean> {
  const db = await getDb();
  return (await db.count("trips")) + (await db.count("content")) + (await db.count("brand")) > 0;
}
