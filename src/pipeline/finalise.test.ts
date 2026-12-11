import { describe, expect, it } from "vitest";
import type { ContentItem, Verdict } from "../domain/content";
import { addOverride, applySegmentEdit, canCopy, canFinalise, deleteSegment, finalise } from "./finalise";

const current = { t1: 1 };

const supported: Verdict = { status: "supported", reasons: [] };
const unsupported: Verdict = { status: "unsupported", reasons: ["Invented price."] };
const unclear: Verdict = { status: "unclear", reasons: ["Not sure."] };

function item(verdicts: Record<string, Verdict>, status: ContentItem["status"] = "needs-review"): ContentItem {
  return {
    id: "c1",
    kind: "trip-rewrite",
    title: "t",
    tripIds: ["t1"],
    tripRevisions: { t1: 1 },
    options: {},
    segments: Object.keys(verdicts).map((id, i) => ({ id, text: `Segment ${id}.`, factIds: [], newParagraph: i === 0 })),
    verdicts,
    overrides: [],
    status,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  };
}

const now = new Date("2026-12-11T10:00:00.000Z");

describe("finalisation gate", () => {
  it("finalises verified content", () => {
    expect(finalise(item({ a: supported }, "verified"), current, now).status).toBe("final");
  });

  it.each([
    ["unsupported", unsupported],
    ["unclear", unclear],
  ])("refuses while an %s segment has no override", (_n, verdict) => {
    const c = item({ a: supported, b: verdict });
    expect(canFinalise(c, current)).toEqual({ ok: false, reason: expect.stringMatching(/1 flagged segment needs/) });
    expect(() => finalise(c, current, now)).toThrow(/flagged segment/);
  });

  it("allows final once every flagged segment is overridden with a reason, and logs it", () => {
    let c = item({ a: unsupported, b: unclear });
    c = addOverride(c, "a", "Price confirmed with supplier", now);
    expect(canFinalise(c, current).ok).toBe(false);
    c = addOverride(c, "b", "  Checked by Sam  ", now);
    expect(c.overrides).toEqual([
      { segmentId: "a", reason: "Price confirmed with supplier", at: now.toISOString() },
      { segmentId: "b", reason: "Checked by Sam", at: now.toISOString() },
    ]);
    expect(finalise(c, current, now).status).toBe("final");
  });

  it("requires a non-empty reason and a flagged segment for overrides", () => {
    const c = item({ a: supported, b: unsupported });
    expect(() => addOverride(c, "b", "   ", now)).toThrow(/reason/);
    expect(() => addOverride(c, "a", "why", now)).toThrow(/Only flagged/);
    expect(() => addOverride(c, "zz", "why", now)).toThrow(/no longer exists/);
  });

  it("an edit re-verifies, drops the old override and leaves final", () => {
    let c = addOverride(item({ a: unsupported }), "a", "ok", now);
    c = finalise(c, current, now);
    const edited = applySegmentEdit(c, "a", "New text.", unsupported, now);
    expect(edited.status).toBe("needs-review");
    expect(edited.overrides).toEqual([]);
    expect(applySegmentEdit(c, "a", "Fixed.", supported, now).status).toBe("verified");
  });

  it("deleting the only flagged segment makes the content verified", () => {
    const c = deleteSegment(item({ a: supported, b: unsupported }), "b", now);
    expect(c.segments.map((s) => s.id)).toEqual(["a"]);
    expect(c.status).toBe("verified");
    expect(c.verdicts).not.toHaveProperty("b");
  });

  it("deleting the first segment makes the next one start the first paragraph", () => {
    const c = deleteSegment(item({ a: supported, b: supported }), "a", now);
    expect(c.segments[0]?.newParagraph).toBe(true);
  });

  it("refuses empty or already-final content", () => {
    expect(canFinalise(item({}, "verified"), current).ok).toBe(false);
    expect(canFinalise(item({ a: supported }, "final"), current).ok).toBe(false);
  });

  it.each([
    ["the trip changed", { t1: 2 }],
    ["the trip was deleted", {}],
  ])("refuses verified content when %s, and blocks copying stale final text", (_name, revisions) => {
    const verified = item({ a: supported }, "verified");
    expect(canFinalise(verified, revisions)).toEqual({ ok: false, reason: expect.stringMatching(/changed or was deleted/) });
    expect(() => finalise(verified, revisions, now)).toThrow(/Regenerate/);
    const done = finalise(verified, current, now);
    expect(canCopy(done, current)).toBe(true);
    expect(canCopy(done, revisions)).toBe(false);
  });
});
