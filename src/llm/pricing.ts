/** Model and price constants in one place. Prices dated 2026-11-03. */
export const MODEL_ID = "claude-opus-5-5";
export const PRICES_AS_OF = "2026-11-03";

/** US dollars per million tokens for claude-opus-5-5. */
export const PRICE_PER_MTOK = {
  input: 4,
  output: 20,
  cacheRead: 0.2,
  /** 5-minute cache write is 1.25x base input. */
  cacheWrite: 5,
} as const;

export function dollarsFor(tokens: { input?: number; output?: number; cacheRead?: number; cacheWrite?: number }): number {
  return (
    ((tokens.input ?? 0) * PRICE_PER_MTOK.input +
      (tokens.output ?? 0) * PRICE_PER_MTOK.output +
      (tokens.cacheRead ?? 0) * PRICE_PER_MTOK.cacheRead +
      (tokens.cacheWrite ?? 0) * PRICE_PER_MTOK.cacheWrite) /
    1_000_000
  );
}

export function formatDollars(amount: number): string {
  if (amount > 0 && amount < 0.01) return "under $0.01";
  return `$${amount.toFixed(2)}`;
}
