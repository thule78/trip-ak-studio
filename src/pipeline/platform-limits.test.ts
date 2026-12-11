import { describe, expect, it } from "vitest";
import { characterCount, overLimit, PLATFORM_LIMITS, shortenedLimit } from "./platform-limits";

describe("platform limits", () => {
  it("has the documented limits", () => {
    expect(PLATFORM_LIMITS).toEqual({ x: 280, instagram: 2200, linkedin: 3000, facebook: 63206 });
  });

  it("counts what a reader sees as one character", () => {
    expect(characterCount("Kyōto 🏯")).toBe(7);
    expect(characterCount("👨‍👩‍👧")).toBe(1);
  });

  it.each([
    [280, 280, false],
    [281, 280, true],
  ])("%i characters against %i over=%s", (n, limit, over) => {
    expect(overLimit("a".repeat(n), limit)).toEqual({ over, count: n, limit });
  });

  it("shortens to 80% of the smaller of the limit and the actual length, never below 50", () => {
    expect(shortenedLimit(280, 400)).toBe(224);
    expect(shortenedLimit(3000, 1000)).toBe(800);
    expect(shortenedLimit(40, 60)).toBe(50);
  });
});
