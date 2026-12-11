import { beforeEach, describe, expect, it } from "vitest";
import { closeDbForTests, DB_NAME, getSetting } from "./db";
import { keyStore } from "./key-store";

beforeEach(async () => {
  await keyStore.forget();
  await closeDbForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
  });
});

describe("keyStore", () => {
  it("remembers the key on the device when asked", async () => {
    await keyStore.set("  sk-ant-remember  ", true);
    expect(keyStore.get()).toBe("sk-ant-remember");
    expect(await getSetting("anthropicApiKey")).toBe("sk-ant-remember");
    expect(await keyStore.isRemembered()).toBe(true);
  });

  it("keeps the key in memory only when not remembered", async () => {
    await keyStore.set("sk-ant-memory", false);
    expect(keyStore.get()).toBe("sk-ant-memory");
    expect(await getSetting("anthropicApiKey")).toBeUndefined();
  });

  it("switching to memory-only removes a remembered key from storage", async () => {
    await keyStore.set("sk-ant-a", true);
    await keyStore.set("sk-ant-a", false);
    expect(await getSetting("anthropicApiKey")).toBeUndefined();
  });

  it("forget clears memory and storage", async () => {
    await keyStore.set("sk-ant-gone", true);
    await keyStore.forget();
    expect(keyStore.get()).toBeNull();
    expect(await getSetting("anthropicApiKey")).toBeUndefined();
  });

  it("load restores a remembered key", async () => {
    await keyStore.set("sk-ant-load", true);
    await keyStore.forget().then(() => undefined);
    expect(await keyStore.load()).toBeNull();
    await keyStore.set("sk-ant-load", true);
    expect(await keyStore.load()).toBe("sk-ant-load");
  });

  it("rejects an empty key and never touches localStorage", async () => {
    await expect(keyStore.set("   ", true)).rejects.toThrow(/Paste an API key/);
    await keyStore.set("sk-ant-ls", true);
    expect(JSON.stringify({ ...localStorage })).not.toContain("sk-ant-ls");
  });

  it("notifies subscribers", async () => {
    let calls = 0;
    const off = keyStore.subscribe(() => calls++);
    await keyStore.set("sk-ant-x", false);
    await keyStore.forget();
    off();
    expect(calls).toBe(2);
  });
});
