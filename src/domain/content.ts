import type { Usage } from "../llm/provider";

export type ContentKind = "trip-rewrite" | "blog" | "social";
export type Platform = "instagram" | "facebook" | "linkedin" | "x";

export interface Segment {
  id: string;
  text: string;
  factIds: string[];
  /** True when this segment starts a new paragraph. */
  newParagraph: boolean;
}

export type VerdictStatus = "supported" | "unsupported" | "unclear";

export interface Verdict {
  status: VerdictStatus;
  reasons: string[];
  unsupportedSpan?: string;
}

export interface Override {
  segmentId: string;
  reason: string;
  at: string;
}

export type ContentStatus = "needs-review" | "verified" | "final";

export interface ContentOptions {
  angle?: string;
  targetWords?: number;
  charLimit?: number;
}

export interface ContentItem {
  id: string;
  kind: ContentKind;
  platform?: Platform;
  title: string;
  tripIds: string[];
  /** Trip revision each source trip had when this content was generated. */
  tripRevisions: Record<string, number>;
  options: ContentOptions;
  segments: Segment[];
  verdicts: Record<string, Verdict>;
  overrides: Override[];
  status: ContentStatus;
  usage: Usage;
  createdAt: string;
  updatedAt: string;
}

export function newId(prefix: string): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

/** Plain text of the content: paragraphs separated by blank lines, no citation marks. */
export function plainText(segments: Segment[]): string {
  let out = "";
  segments.forEach((s, i) => {
    if (i > 0) out += s.newParagraph ? "\n\n" : " ";
    out += s.text.trim();
  });
  return out;
}

export function isStale(item: ContentItem, currentRevisions: Record<string, number | undefined>): boolean {
  return item.tripIds.some((id) => currentRevisions[id] !== item.tripRevisions[id]);
}
