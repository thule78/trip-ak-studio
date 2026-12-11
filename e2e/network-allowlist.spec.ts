import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { kyotoTrip } from "../src/test-fixtures";
import { CLEAN_KYOTO, hokkaidoTrip, importData, mockAnthropic, saveKey } from "./helpers";

const APP_ORIGIN = "http://localhost:4173";
const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https://api.anthropic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'";

test("every request in a full flow goes to the app itself or api.anthropic.com", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));

  await mockAnthropic(page, {
    writer: (call) =>
      call.user.includes("blog post")
        ? { segments: [{ text: "Seven days in Kyoto.", factIds: ["t1.duration", "t1.destinations#1"] }] }
        : { segments: CLEAN_KYOTO },
  });
  await importData(page, [kyotoTrip(), hokkaidoTrip()]);
  await saveKey(page);

  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Verified");
  await page.getByRole("button", { name: "Mark final" }).click();

  await page.goto("/#/content/new");
  await page.getByLabel("Kyoto Temples and Tea").check();
  await page.getByLabel("Blog post").check();
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Verified");

  for (const path of ["/#/trips", "/#/trips/t1", "/#/content", "/#/brand", "/#/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }

  expect(urls.length).toBeGreaterThan(5);
  const anthropic = urls.filter((u) => u.startsWith("https://api.anthropic.com/"));
  expect(anthropic.length).toBeGreaterThan(0);
  const offList = urls.filter((u) => !u.startsWith(`${APP_ORIGIN}/`) && !u.startsWith("https://api.anthropic.com/"));
  expect(offList).toEqual([]);
});

test("the page's CSP blocks requests to any other host", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const violations: string[] = [];
    document.addEventListener("securitypolicyviolation", (e) => violations.push(e.blockedURI));
    let fetchFailed = false;
    try {
      await fetch("https://example.com/collect");
    } catch {
      fetchFailed = true;
    }
    await new Promise((r) => setTimeout(r, 50));
    return { fetchFailed, violations };
  });
  expect(result.fetchFailed).toBe(true);
  expect(result.violations.join(" ")).toContain("example.com");
});

test("the built index.html ships the strict CSP", async ({ page }) => {
  const built = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
  expect(built).toContain(STRICT_CSP);
  expect(built).not.toContain("unsafe-inline");
  expect(built).not.toMatch(/<script>(?!<\/script>)/); // no inline scripts

  await page.goto("/");
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", STRICT_CSP);
});
