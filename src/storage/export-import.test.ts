import { beforeEach, describe, expect, it } from "vitest";
import { closeDbForTests, DB_NAME, getBrand, getContent, listTrips, saveBrand, saveContent, saveTrip, setSetting, getSetting } from "./db";
import { exportAll, importAll, parseExport } from "./export-import";
import { brand, kyotoTrip } from "../test-fixtures";
import type { ContentItem } from "../domain/content";

const content: ContentItem = {
  id: "c1",
  kind: "trip-rewrite",
  title: "Rewrite: Kyoto",
  tripIds: ["t1"],
  tripRevisions: { t1: 1 },
  options: {},
  segments: [{ id: "s1", text: "Seven days in Kyoto.", factIds: ["t1.duration"], newParagraph: true }],
  verdicts: { s1: { status: "supported", reasons: [] } },
  overrides: [],
  status: "verified",
  usage: { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

async function freshDb() {
  await closeDbForTests();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

describe("export and import", () => {
  beforeEach(freshDb);

  it("round-trips trips, brand and content into an empty database exactly", async () => {
    await saveTrip(kyotoTrip());
    await saveTrip(kyotoTrip({ id: "t2", title: "Hokkaido Snow" }));
    await saveBrand(brand());
    await saveContent(content);
    const file = JSON.stringify(await exportAll());

    await freshDb();
    const parsed = parseExport(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await importAll(parsed.data);

    expect(await listTrips()).toEqual([kyotoTrip({ id: "t2", title: "Hokkaido Snow" }), kyotoTrip()].sort((a, b) => a.title.localeCompare(b.title)));
    expect(await getBrand()).toEqual(brand());
    expect(await getContent("c1")).toEqual(content);
  });

  it("never exports settings such as the API key", async () => {
    await setSetting("anthropicApiKey", "sk-ant-secret");
    const file = JSON.stringify(await exportAll());
    expect(file).not.toContain("sk-ant-secret");
  });

  it("import replaces existing data but keeps settings", async () => {
    await saveTrip(kyotoTrip({ id: "old", title: "Old trip" }));
    await setSetting("anthropicApiKey", "sk-ant-keep");
    await importAll({ app: "trip-voice-writer", version: 1, exportedAt: "x", trips: [kyotoTrip()], brand: null, content: [] });
    expect((await listTrips()).map((t) => t.id)).toEqual(["t1"]);
    expect(await getBrand()).toBeUndefined();
    expect(await getSetting("anthropicApiKey")).toBe("sk-ant-keep");
  });

  it.each([
    ["not JSON", "{oops", /not valid JSON/],
    ["wrong app", JSON.stringify({ app: "other", version: 1 }), /not a Trip Voice Writer backup/],
    ["invalid trip", JSON.stringify({ app: "trip-voice-writer", version: 1, exportedAt: "x", trips: [{ id: "t1" }], brand: null, content: [] }), /not a Trip Voice Writer backup/],
  ])("rejects %s", (_name, text, pattern) => {
    const result = parseExport(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(pattern);
  });

  it.each([
    ["final with an unresolved flag", "final", { status: "unsupported" as const, reasons: ["x"] }, [], "needs-review"],
    ["verified with a flag", "verified", { status: "unclear" as const, reasons: ["x"] }, [], "needs-review"],
    ["final with every flag overridden", "final", { status: "unsupported" as const, reasons: ["x"] }, [{ segmentId: "s1", reason: "ok", at: "x" }], "final"],
    ["needs-review with nothing flagged", "needs-review", { status: "supported" as const, reasons: [] }, [], "verified"],
  ])("recomputes an imported item's status: %s", (_name, status, verdict, overrides, expected) => {
    const file = {
      app: "trip-voice-writer",
      version: 1,
      exportedAt: "x",
      trips: [],
      brand: null,
      content: [{ ...content, status, verdicts: { s1: verdict }, overrides }],
    };
    const parsed = parseExport(JSON.stringify(file));
    expect(parsed.ok && parsed.data.content[0]?.status).toBe(expected);
  });

  it("bumps a trip's revision only when its content changes", async () => {
    const first = await saveTrip(kyotoTrip());
    expect(first.revision).toBe(1);
    expect((await saveTrip(first)).revision).toBe(1);
    expect((await saveTrip({ ...first, title: "Kyoto Slowly" })).revision).toBe(2);
  });
});
