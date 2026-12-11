import { isStale, type ContentItem, type Segment, type Verdict } from "../domain/content";

/** Current revision of each trip; a missing entry means the trip was deleted. */
export type TripRevisions = Record<string, number | undefined>;

export function isFlagged(verdict: Verdict | undefined): boolean {
  return verdict?.status !== "supported";
}

export function computeStatus(segments: Segment[], verdicts: Record<string, Verdict>): "needs-review" | "verified" {
  return segments.some((s) => isFlagged(verdicts[s.id])) ? "needs-review" : "verified";
}

/** Flagged segments that have no recorded override. */
export function unresolvedSegments(item: ContentItem): Segment[] {
  const overridden = new Set(item.overrides.map((o) => o.segmentId));
  return item.segments.filter((s) => isFlagged(item.verdicts[s.id]) && !overridden.has(s.id));
}

export type FinaliseCheck = { ok: true } | { ok: false; reason: string };

export function canFinalise(item: ContentItem, currentRevisions: TripRevisions): FinaliseCheck {
  if (item.status === "final") return { ok: false, reason: "This content is already final." };
  if (item.segments.length === 0) return { ok: false, reason: "There is no text to finalise." };
  // Verdicts were judged against the trip as it was; a changed or deleted trip voids them.
  if (isStale(item, currentRevisions)) {
    return { ok: false, reason: "A source trip changed or was deleted after this was written. Regenerate it first." };
  }
  const unresolved = unresolvedSegments(item);
  if (unresolved.length > 0) {
    const n = unresolved.length;
    return {
      ok: false,
      reason: `${n} flagged ${n === 1 ? "segment needs" : "segments need"} to be edited, deleted or overridden with a reason first.`,
    };
  }
  return { ok: true };
}

/** Marks content final. Refuses while any flagged segment lacks an override, or a source trip has changed. */
export function finalise(item: ContentItem, currentRevisions: TripRevisions, now = new Date()): ContentItem {
  const check = canFinalise(item, currentRevisions);
  if (!check.ok) throw new Error(check.reason);
  return { ...item, status: "final", updatedAt: now.toISOString() };
}

/** Records a user override for a flagged segment. A non-empty reason is required. */
export function addOverride(item: ContentItem, segmentId: string, reason: string, now = new Date()): ContentItem {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error("Give a reason for the override.");
  if (!item.segments.some((s) => s.id === segmentId)) throw new Error("That segment no longer exists.");
  if (!isFlagged(item.verdicts[segmentId])) throw new Error("Only flagged segments can be overridden.");
  const overrides = [...item.overrides.filter((o) => o.segmentId !== segmentId), { segmentId, reason: trimmed, at: now.toISOString() }];
  return { ...item, overrides, updatedAt: now.toISOString() };
}

/** Applies a user edit with its fresh verdict; any old override for that segment is dropped. */
export function applySegmentEdit(item: ContentItem, segmentId: string, text: string, verdict: Verdict, now = new Date()): ContentItem {
  const segments = item.segments.map((s) => (s.id === segmentId ? { ...s, text: text.trim() } : s));
  const verdicts = { ...item.verdicts, [segmentId]: verdict };
  return {
    ...item,
    segments,
    verdicts,
    overrides: item.overrides.filter((o) => o.segmentId !== segmentId),
    status: computeStatus(segments, verdicts),
    updatedAt: now.toISOString(),
  };
}

/**
 * Final text may be copied only while it still matches its trips: stale final
 * content is not copyable until regenerated.
 */
export function canCopy(item: ContentItem, currentRevisions: TripRevisions): boolean {
  return item.status === "final" && !isStale(item, currentRevisions);
}

export function deleteSegment(item: ContentItem, segmentId: string, now = new Date()): ContentItem {
  const segments = item.segments.filter((s) => s.id !== segmentId);
  if (segments[0] && !segments[0].newParagraph) segments[0] = { ...segments[0], newParagraph: true };
  const { [segmentId]: _removed, ...verdicts } = item.verdicts;
  return {
    ...item,
    segments,
    verdicts,
    overrides: item.overrides.filter((o) => o.segmentId !== segmentId),
    status: computeStatus(segments, verdicts),
    updatedAt: now.toISOString(),
  };
}
