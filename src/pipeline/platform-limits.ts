import type { Platform } from "../domain/content";

export const PLATFORM_LIMITS: Record<Platform, number> = {
  x: 280,
  instagram: 2_200,
  linkedin: 3_000,
  facebook: 63_206,
};

/** Characters as a reader sees them (emoji and accented letters count once). */
export function characterCount(text: string): number {
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length;
}

export function overLimit(text: string, limit: number): { over: boolean; count: number; limit: number } {
  const count = characterCount(text);
  return { over: count > limit, count, limit };
}

/** The tighter limit a "shorten" run asks the writer for. */
export function shortenedLimit(currentLimit: number, actualCount: number): number {
  return Math.max(50, Math.floor(Math.min(currentLimit, actualCount) * 0.8));
}
