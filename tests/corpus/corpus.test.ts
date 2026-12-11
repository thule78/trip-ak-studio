// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildFacts, factsById } from "../../src/domain/facts";
import { checkSegment } from "../../src/pipeline/verify-deterministic";
import { loadCorpus, VARIANT_TYPES } from "./load-corpus";

const corpus = loadCorpus();
// Every corpus trip is in the ledger, so borrowed claims cite real IDs from the wrong trip.
const facts = factsById(corpus.flatMap((c) => buildFacts(c.trip)));
const ctx = { facts, allowlist: [] };

describe("verifier corpus (offline tier: deterministic checker)", () => {
  it("has at least 5 trips, each with every variant type", () => {
    expect(corpus.length).toBeGreaterThanOrEqual(5);
    for (const c of corpus) expect(c.variants.map((v) => v.type).sort()).toEqual([...VARIANT_TYPES].sort());
  });

  it("every cited fact ID in the corpus exists", () => {
    for (const c of corpus) {
      for (const s of [...c.clean, ...c.variants.map((v) => v.segment)]) {
        for (const id of s.factIds) expect(facts.has(id), `${c.name}: ${id}`).toBe(true);
      }
    }
  });

  describe.each(corpus.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    it.each(c.clean.map((s) => [s.text, s] as const))("clean segment passes: %s", (_t, s) => {
      expect(checkSegment(s, ctx).problems).toEqual([]);
    });

    it.each(c.variants.filter((v) => v.catchableBy === "deterministic").map((v) => [v.type, v] as const))(
      "catches %s",
      (_type, v) => {
        const result = checkSegment(v.segment, ctx);
        expect(result.ok, `${v.segment.text} should be flagged (${v.note})`).toBe(false);
      },
    );
  });

  it("lists the variants that only the semantic layer is expected to catch", () => {
    const semanticOnly = new Set(corpus.flatMap((c) => c.variants.filter((v) => v.catchableBy === "semantic").map((v) => v.type)));
    expect([...semanticOnly].sort()).toEqual(["borrowed-claim", "exclusion-as-inclusion", "extra-inclusion", "invented-superlative"]);
  });
});