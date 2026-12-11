import { deleteSetting, getSetting, setSetting } from "./db";

const KEY_SETTING = "anthropicApiKey";

/**
 * Holds the agency's Anthropic key. "Remember on this device" persists it in
 * IndexedDB; otherwise it lives only in memory and is gone on reload. The key
 * is never written to localStorage, logged, or put in a URL.
 */
class KeyStore {
  private memoryKey: string | null = null;
  private listeners = new Set<() => void>();

  /** Loads a remembered key from IndexedDB into memory, if one exists. */
  async load(): Promise<string | null> {
    const stored = await getSetting(KEY_SETTING);
    if (stored) this.memoryKey = stored;
    this.emit();
    return this.memoryKey;
  }

  get(): string | null {
    return this.memoryKey;
  }

  async isRemembered(): Promise<boolean> {
    return (await getSetting(KEY_SETTING)) !== undefined;
  }

  async set(key: string, remember: boolean): Promise<void> {
    const trimmed = key.trim();
    if (!trimmed) throw new Error("Paste an API key first.");
    this.memoryKey = trimmed;
    if (remember) await setSetting(KEY_SETTING, trimmed);
    else await deleteSetting(KEY_SETTING);
    this.emit();
  }

  async forget(): Promise<void> {
    this.memoryKey = null;
    await deleteSetting(KEY_SETTING);
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}

export const keyStore = new KeyStore();
export type { KeyStore };
