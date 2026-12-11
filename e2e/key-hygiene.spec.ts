import { expect, test, type Page } from "@playwright/test";
import { kyotoTrip } from "../src/test-fixtures";
import { CLEAN_KYOTO, importData, mockAnthropic, saveKey, TEST_KEY } from "./helpers";

/** Every value in every IndexedDB store of the app, as one string. */
async function allStoredData(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("trip-voice-writer");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const out: unknown[] = [];
    for (const name of Array.from(db.objectStoreNames)) {
      const values = await new Promise<unknown[]>((resolve) => {
        const req = db.transaction(name).objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result);
      });
      out.push(name, values);
    }
    db.close();
    return JSON.stringify(out);
  });
}

async function webStorage(page: Page): Promise<string> {
  return page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, cookies: document.cookie }));
}

test("the key is sent only as a header to Anthropic and is fully removed by Forget key", async ({ page }) => {
  const consoleText: string[] = [];
  page.on("console", (m) => consoleText.push(m.text()));
  page.on("pageerror", (e) => consoleText.push(e.message));

  const { requests } = await mockAnthropic(page, { writer: () => ({ segments: CLEAN_KYOTO }) });
  await importData(page, [kyotoTrip()]);
  await saveKey(page, true);
  expect(await allStoredData(page)).toContain(TEST_KEY); // remembered on this device

  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Verified");

  expect(requests.length).toBeGreaterThan(0);
  for (const r of requests) {
    expect(new URL(r.url()).origin).toBe("https://api.anthropic.com");
    expect(r.url()).not.toContain(TEST_KEY);
    // SDK 1.20 sends the key as "Authorization: Bearer"; older releases used x-api-key.
    const auth = (await r.headerValue("authorization")) ?? "";
    const apiKeyHeader = (await r.headerValue("x-api-key")) ?? "";
    expect([auth, apiKeyHeader]).toContainEqual(expect.stringContaining(TEST_KEY));
    expect(r.postData() ?? "").not.toContain(TEST_KEY);
  }

  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Forget key" }).click();
  await expect(page.getByTestId("key-status")).toHaveText("no key");
  await expect(page.getByRole("link", { name: "No API key" })).toBeVisible();

  expect(await allStoredData(page)).not.toContain(TEST_KEY);
  expect(await webStorage(page)).not.toContain(TEST_KEY);

  // Nothing is held in memory either: after a reload the app still has no key.
  await page.reload();
  await expect(page.getByTestId("key-status")).toHaveText("no key");
  expect(consoleText.join("\n")).not.toContain(TEST_KEY);
});

test("a memory-only key is never written to storage and is gone after a reload", async ({ page }) => {
  await saveKey(page, false);
  await expect(page.getByTestId("key-status")).toHaveText("held for this session");
  expect(await allStoredData(page)).not.toContain(TEST_KEY);
  expect(await webStorage(page)).not.toContain(TEST_KEY);
  await page.reload();
  await expect(page.getByTestId("key-status")).toHaveText("no key");
});

test("a backup export never contains the key", async ({ page }) => {
  await importData(page, [kyotoTrip()]);
  await saveKey(page, true);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const file = await download;
  const body = await (await file.createReadStream()).toArray();
  const text = Buffer.concat(body as Buffer[]).toString("utf8");
  expect(text).toContain("Kyoto Temples and Tea");
  expect(text).not.toContain(TEST_KEY);
});
