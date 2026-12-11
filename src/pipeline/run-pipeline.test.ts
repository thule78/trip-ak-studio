import { describe, expect, it } from "vitest";
import { buildFacts } from "../domain/facts";
import { brandAllowlist } from "../domain/brand";
import { brand, kyotoTrip } from "../test-fixtures";
import { ScriptedProvider, verifierReply } from "../test-provider";
import { runPipeline, type PipelineStage } from "./run-pipeline";

const facts = buildFacts(kyotoTrip());
const base = { brand: brand(), facts, allowlist: brandAllowlist(brand()), task: { kind: "trip-rewrite" as const, tripTitle: "Kyoto Temples and Tea" } };

const clean = {
  segments: [
    { text: "Seven unhurried days in Kyoto and Nara.", factIds: ["t1.duration", "t1.destinations#1", "t1.destinations#2"], newParagraph: true },
    { text: "From NZD 4,950 per person twin share.", factIds: ["t1.price"], newParagraph: false },
    { text: "Pack light.", factIds: [], newParagraph: false },
  ],
};

describe("runPipeline", () => {
  it("verifies clean content without a repair round", async () => {
    const provider = new ScriptedProvider([() => clean, verifierReply()]);
    const stages: PipelineStage[] = [];
    const result = await runPipeline({ ...base, provider, onProgress: (s) => stages.push(s) });
    expect(result.status).toBe("verified");
    expect(result.segments.map((s) => s.text)).toEqual(clean.segments.map((s) => s.text));
    expect(Object.values(result.verdicts).every((v) => v.status === "supported")).toBe(true);
    expect(stages).toEqual(["writing", "checking", "done"]);
    expect(provider.calls).toHaveLength(2);
    expect(result.usage.inputTokens).toBe(200);
  });

  it.each([
    ["an invented price", { text: "From NZD 3,950 per person.", factIds: ["t1.price"] }],
    ["an invented date", { text: "We leave on 2 April 2027.", factIds: ["t1.startDate"] }],
    ["an invented place", { text: "End with a night in Osaka.", factIds: ["t1.destinations#1"] }],
  ])("flags %s even when the semantic verifier and the repair both miss it", async (_name, bad) => {
    const written = { segments: [...clean.segments, { ...bad, newParagraph: false }] };
    const provider = new ScriptedProvider([
      () => written,
      verifierReply(), // verifier wrongly says everything is supported
      () => ({ repairs: [{ index: 3, text: bad.text, factIds: bad.factIds }] }), // repair changes nothing
      verifierReply(),
    ]);
    const result = await runPipeline({ ...base, provider });
    expect(result.status).toBe("needs-review");
    const flagged = result.segments.filter((s) => result.verdicts[s.id]?.status !== "supported");
    expect(flagged.map((s) => s.text)).toEqual([bad.text]);
    expect(provider.remaining).toBe(0);
  });

  it("repairs an unsupported segment and re-verifies only the repaired one", async () => {
    const written = { segments: [...clean.segments, { text: "Breakfast and dinner included daily.", factIds: ["t1.inclusions#2"], newParagraph: false }] };
    const provider = new ScriptedProvider([
      () => written,
      verifierReply({ 3: "unsupported" }),
      () => ({ repairs: [{ index: 3, text: "Breakfast is included daily.", factIds: ["t1.inclusions#2"] }] }),
      verifierReply(),
    ]);
    const stages: PipelineStage[] = [];
    const result = await runPipeline({ ...base, provider, onProgress: (s) => stages.push(s) });
    expect(result.status).toBe("verified");
    expect(result.segments[3]?.text).toBe("Breakfast is included daily.");
    expect(stages).toEqual(["writing", "checking", "repairing", "rechecking", "done"]);
    // The recheck call only carries the one repaired segment.
    expect(provider.calls[3]?.user.match(/^Segment \d+:/gm)).toHaveLength(1);
  });

  it("drops a segment the repair returns empty", async () => {
    const written = { segments: [...clean.segments, { text: "The only ryokan in Gion.", factIds: ["t1.accommodation"], newParagraph: false }] };
    const provider = new ScriptedProvider([
      () => written,
      verifierReply({ 3: "unsupported" }),
      () => ({ repairs: [{ index: 3, text: "", factIds: [] }] }),
    ]);
    const result = await runPipeline({ ...base, provider });
    expect(result.segments).toHaveLength(3);
    expect(result.status).toBe("verified");
    expect(Object.keys(result.verdicts)).toHaveLength(3);
  });

  it("leaves unclear segments for the user without repairing them", async () => {
    const provider = new ScriptedProvider([() => clean, verifierReply({ 0: "unclear" })]);
    const result = await runPipeline({ ...base, provider });
    expect(result.status).toBe("needs-review");
    expect(provider.calls).toHaveLength(2);
  });

  it("ignores repairs aimed at segments that were not flagged", async () => {
    const written = { segments: [...clean.segments, { text: "Lunch included.", factIds: [], newParagraph: false }] };
    const provider = new ScriptedProvider([
      () => written,
      verifierReply({ 3: "unsupported" }),
      () => ({ repairs: [{ index: 0, text: "Hijacked.", factIds: [] }, { index: 3, text: "", factIds: [] }] }),
    ]);
    const result = await runPipeline({ ...base, provider });
    expect(result.segments[0]?.text).toBe(clean.segments[0]!.text);
  });

  it("treats a missing verifier result as unclear", async () => {
    const provider = new ScriptedProvider([() => clean, () => ({ results: [] })]);
    const result = await runPipeline({ ...base, provider });
    expect(result.status).toBe("needs-review");
    expect(Object.values(result.verdicts).every((v) => v.status === "unclear")).toBe(true);
  });

  it("puts brand and ledger in the system prompt and the task in the user turn", async () => {
    const provider = new ScriptedProvider([() => clean, verifierReply()]);
    await runPipeline({ ...base, provider });
    const writerCall = provider.calls[0]!;
    expect(writerCall.system).toContain("Lantern & Path Journeys");
    expect(writerCall.system).toContain("t1.price: Price = NZD 4,950 per person twin share");
    expect(writerCall.user).toContain("Kyoto Temples and Tea");
    expect(writerCall.effort).toBe("medium");
    expect(provider.calls[1]!.effort).toBe("high");
  });
});
