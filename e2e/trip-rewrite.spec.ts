import { expect, test } from "@playwright/test";
import { buildFacts } from "../src/domain/facts";
import { kyotoTrip } from "../src/test-fixtures";
import { CLEAN_KYOTO, importData, mockAnthropic, saveKey } from "./helpers";

test.beforeEach(async ({ page }) => {
  await importData(page, [kyotoTrip()]);
  await saveKey(page);
});

test("a clean rewrite is verified, matches the Trip Sheet exactly and can be marked final", async ({ page }) => {
  const { calls } = await mockAnthropic(page, { writer: () => ({ segments: CLEAN_KYOTO }) });

  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await expect(page.getByTestId("cost-estimate")).toContainText("Estimated cost:");
  await page.getByRole("button", { name: "Run" }).click();

  await expect(page.getByTestId("content-status")).toHaveText("Verified");
  const segments = page.getByTestId("segment");
  await expect(segments).toHaveCount(CLEAN_KYOTO.length);
  for (const state of await segments.evaluateAll((els) => els.map((e) => e.getAttribute("data-state")))) expect(state).toBe("supported");

  // AC1: every price, date, place and inclusion in the supported rewrite matches the Trip Sheet value exactly.
  const text = (await page.getByRole("article", { name: "Content" }).innerText()).replace(/\s+/g, " ");
  const facts = new Map(buildFacts(kyotoTrip()).map((f) => [f.id, f.value]));
  for (const id of ["t1.price", "t1.startDate", "t1.endDate", "t1.destinations#1", "t1.destinations#2", "t1.inclusions#1", "t1.inclusions#2", "t1.inclusions#3"]) {
    expect(text.toLowerCase()).toContain(facts.get(id)!.toLowerCase());
  }

  // The writer was given the exact ledger values, and the verifier checked every segment.
  expect(calls.map((c) => c.role)).toEqual(["writer", "verifier"]);
  expect(calls[0]!.system).toContain("t1.price: Price = NZD 4,950 per person twin share");

  await page.getByRole("button", { name: "Mark final" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Final");
  await expect(page.getByRole("button", { name: "Copy text" })).toBeEnabled();
});

test("an invented inclusion is flagged and blocks final until it is edited", async ({ page }) => {
  const invented = "Dinner is included every night.";
  await mockAnthropic(page, {
    writer: () => ({ segments: [...CLEAN_KYOTO, { text: invented, factIds: ["t1.inclusions#2"] }] }),
    // The verifier catches the invented dinner both times; the repair keeps it.
    unsupported: (segs) => segs.filter((s) => s.text.includes("Dinner")).map((s) => s.index),
    repair: (call) => ({ repairs: [{ index: Number(/Segment (\d+)/.exec(call.user)![1]), text: invented, factIds: ["t1.inclusions#2"] }] }),
  });

  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await page.getByRole("button", { name: "Run" }).click();

  await expect(page.getByTestId("content-status")).toHaveText("Needs review");
  const flagged = page.locator('[data-testid="segment"][data-state="flagged"]');
  await expect(flagged).toHaveCount(1);
  await expect(flagged).toHaveText(invented);
  await expect(page.getByRole("button", { name: "Mark final" })).toBeDisabled();
  await expect(page.getByTestId("final-blocked")).toContainText("1 flagged segment needs");

  // Fix it: edit the text, which is checked again.
  await flagged.click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel(/Edit text/).fill("Daily breakfast is included.");
  await page.getByRole("button", { name: "Save and check" }).click();

  await expect(page.locator('[data-testid="segment"][data-state="flagged"]')).toHaveCount(0);
  await expect(page.getByTestId("content-status")).toHaveText("Verified");
  await page.getByRole("button", { name: "Mark final" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Final");
});

test("an invented price is caught by the code check even when the verifier misses it", async ({ page }) => {
  await mockAnthropic(page, {
    writer: () => ({ segments: [{ text: "From NZD 3,950 per person twin share.", factIds: ["t1.price"] }] }),
    repair: () => ({ repairs: [{ index: 0, text: "From NZD 3,950 per person twin share.", factIds: ["t1.price"] }] }),
  });
  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Needs review");
  await page.getByTestId("segment").click();
  await expect(page.getByText('The amount "NZD 3,950" does not appear in the cited facts.')).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark final" })).toBeDisabled();
});

test("a flagged segment can be finalised only with a logged override reason", async ({ page }) => {
  await mockAnthropic(page, {
    writer: () => ({ segments: [CLEAN_KYOTO[0]!, { text: "The ryokan has a garden.", factIds: ["t1.accommodation"] }] }),
    unsupported: (segs) => segs.filter((s) => s.text.includes("garden")).map((s) => s.index),
    repair: () => ({ repairs: [{ index: 1, text: "The ryokan has a garden.", factIds: ["t1.accommodation"] }] }),
  });
  await page.goto("/#/trips/t1/rewrite");
  await page.getByRole("button", { name: "Rewrite in our voice" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await page.locator('[data-state="flagged"]').click();
  await page.getByRole("button", { name: "Override" }).click();
  await expect(page.getByRole("button", { name: "Save override" })).toBeDisabled();
  await page.getByLabel(/Why is this claim correct/).fill("Confirmed with the ryokan on 10 Dec");
  await page.getByRole("button", { name: "Save override" }).click();
  await expect(page.locator('[data-state="overridden"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Mark final" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Final");
});
