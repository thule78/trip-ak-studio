import { expect, test } from "@playwright/test";
import { kyotoTrip } from "../src/test-fixtures";
import { hokkaidoTrip, importData, mockAnthropic, saveKey } from "./helpers";

test.beforeEach(async ({ page }) => {
  await importData(page, [kyotoTrip(), hokkaidoTrip()]);
  await saveKey(page);
});

test("a two-trip blog post cites facts from both trips, and each citation opens its source field", async ({ page }) => {
  const { calls } = await mockAnthropic(page, {
    writer: () => ({
      segments: [
        { text: "Ways To Slow Down", factIds: [] },
        { text: "Choose seven days in Kyoto and Nara from NZD 4,950 per person twin share.", factIds: ["t1.duration", "t1.destinations#1", "t1.destinations#2", "t1.price"], newParagraph: true },
        { text: "Or take nine days around Sapporo and Niseko from NZD 6,200 per person.", factIds: ["t2.duration", "t2.destinations#1", "t2.destinations#2", "t2.price"], newParagraph: true },
      ],
    }),
  });

  await page.goto("/#/content/new");
  await page.getByLabel("Kyoto Temples and Tea").check();
  await page.getByLabel("Hokkaido Snow Country").check();
  await page.getByLabel("Blog post").check();
  await page.getByLabel(/Angle or topic/).fill("Two seasons in Japan");
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Run" }).click();

  await expect(page.getByTestId("content-status")).toHaveText("Verified");
  // The writer saw the union of both trips' facts, and the angle only as direction.
  expect(calls[0]!.system).toContain("t1.price: Price = NZD 4,950");
  expect(calls[0]!.system).toContain("t2.price: Price = NZD 6,200");
  expect(calls[0]!.user).toContain("<angle>Two seasons in Japan</angle>");

  await page.getByTestId("segment").nth(2).click();
  const cited = page.getByTestId("cited-fact");
  await expect(cited).toHaveCount(4);
  await expect(cited.first()).toContainText("Hokkaido Snow Country · Duration");
  await expect(cited.last()).toContainText("Hokkaido Snow Country · Price");

  await cited.last().getByRole("link", { name: "Open in trip" }).click();
  await expect(page).toHaveURL(/#\/trips\/t2\?field=price$/);
  await expect(page.locator("#field-price")).toBeFocused();
  await expect(page.locator("#field-price")).toHaveValue("6200");
});

test("a social post citing a fact from a trip that was not selected is flagged", async ({ page }) => {
  await mockAnthropic(page, {
    writer: () => ({
      segments: [
        { text: "Seven days in Kyoto.", factIds: ["t1.duration", "t1.destinations#1"] },
        { text: "Or ski Niseko from NZD 6,200.", factIds: ["t2.price", "t2.destinations#2"] },
      ],
    }),
    repair: () => ({ repairs: [{ index: 1, text: "Or ski Niseko from NZD 6,200.", factIds: ["t2.price", "t2.destinations#2"] }] }),
  });

  await page.goto("/#/content/new");
  await page.getByLabel("Kyoto Temples and Tea").check();
  await page.getByLabel(/Instagram post/).check();
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Run" }).click();

  await expect(page.getByTestId("content-status")).toHaveText("Needs review");
  const flagged = page.locator('[data-testid="segment"][data-state="flagged"]');
  await expect(flagged).toHaveText("Or ski Niseko from NZD 6,200.");
  await flagged.click();
  await expect(page.getByText('Cites "t2.price", which is not a known trip fact.')).toBeVisible();
});

test("an X post over 280 characters is warned and can be shortened", async ({ page }) => {
  let writerCalls = 0;
  const { calls } = await mockAnthropic(page, {
    writer: () => {
      writerCalls++;
      const text = writerCalls === 1 ? `${"Seven days in Kyoto. ".repeat(16)}` : "Seven days in Kyoto.";
      return { segments: [{ text, factIds: ["t1.duration", "t1.destinations#1"] }] };
    },
  });
  await page.goto("/#/content/new");
  await page.getByLabel("Kyoto Temples and Tea").check();
  await page.getByLabel(/^X post/).check();
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Run" }).click();

  await expect(page.getByTestId("limit-warning")).toContainText("over the 280-character limit");
  await page.getByRole("button", { name: "Shorten" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("limit-warning")).toHaveCount(0);
  await expect(page.getByText("20 / 280 characters")).toBeVisible();
  const writers = calls.filter((c) => c.role === "writer");
  expect(writers[1]!.user).toMatch(/at most 224 characters/);
});

test("the content list shows kind, platform, trips and status", async ({ page }) => {
  await mockAnthropic(page, { writer: () => ({ segments: [{ text: "Seven days in Kyoto.", factIds: ["t1.duration", "t1.destinations#1"] }] }) });
  await page.goto("/#/content/new");
  await page.getByLabel("Kyoto Temples and Tea").check();
  await page.getByLabel(/LinkedIn post/).check();
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.getByTestId("content-status")).toHaveText("Verified");

  await page.goto("/#/content");
  const row = page.getByRole("row", { name: /LinkedIn post: Kyoto Temples and Tea/ });
  await expect(row).toContainText("Social post · LinkedIn");
  await expect(row).toContainText("verified");
});
