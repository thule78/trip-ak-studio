import { useEffect, useMemo, useSyncExternalStore } from "react";
import { keyStore } from "../storage/key-store";
import { AnthropicProvider } from "../llm/anthropic-provider";
import type { LlmProvider } from "../llm/provider";

/** The provider for the key currently held, or null when no key is set. */
export function useProvider(): LlmProvider | null {
  const key = useSyncExternalStore(
    (cb) => keyStore.subscribe(cb),
    () => keyStore.get(),
  );
  return useMemo(() => (key ? new AnthropicProvider(key) : null), [key]);
}

/** Loads a remembered key once at start-up. */
export function useLoadKey(): void {
  useEffect(() => {
    void keyStore.load();
  }, []);
}
