import { describe, expect, it } from "vitest";
import { actualCost, costRange, estimateCost } from "./estimate-cost";
import { ScriptedProvider } from "../test-provider";

describe("costRange", () => {
  it("computes low and high from token counts and Opus 5.5 prices", () => {
    const range = costRange({ writerInputTokens: 2000, ledgerTokens: 500, writerMaxTokens: 1000, verifierMaxTokens: 1000, verifierSystemTokens: 300 });
    // low: input 2000 + (300 + 150 + 500) = 2950 @ $4/M; output 150 + 150 = 300 @ $20/M
    expect(range.low).toBeCloseTo((2950 * 4 + 300 * 20) / 1e6, 10);
    // high: input 2000 + (300 + 1000 + 500) = 3800; output 2000; doubled for a repair round
    expect(range.high).toBeCloseTo(((3800 * 4 + 2000 * 20) / 1e6) * 2, 10);
    expect(range.high).toBeGreaterThan(range.low);
  });

  it("uses the counted writer input from the provider", async () => {
    const provider = new ScriptedProvider([]);
    const range = await estimateCost(provider, { system: "x".repeat(400), user: "y".repeat(400) }, "ledger");
    expect(range.writerInputTokens).toBe(200);
  });
});

describe("actualCost", () => {
  it("prices input, output, cache reads and cache writes", () => {
    expect(actualCost({ inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadInputTokens: 1_000_000, cacheCreationInputTokens: 1_000_000 })).toBeCloseTo(4 + 20 + 0.2 + 5);
  });
});
