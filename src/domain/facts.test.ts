import { describe, expect, it } from "vitest";
import { buildFacts, fieldAnchor } from "./facts";
import { kyotoTrip } from "../test-fixtures";

describe("buildFacts", () => {
  it("produces one fact per field, list item, itinerary part and note sentence", () => {
    const facts = buildFacts(kyotoTrip());
    expect(facts.map((f) => f.id)).toEqual([
      "t1.title",
      "t1.destinations#1",
      "t1.destinations#2",
      "t1.startDate",
      "t1.endDate",
      "t1.duration",
      "t1.price",
      "t1.inclusions#1",
      "t1.inclusions#2",
      "t1.inclusions#3",
      "t1.exclusions#1",
      "t1.exclusions#2",
      "t1.day#1.title",
      "t1.day#1.description",
      "t1.day#2.title",
      "t1.day#2.description",
      "t1.day#3.title",
      "t1.day#3.description",
      "t1.accommodation",
      "t1.groupSize",
      "t1.notes#1",
      "t1.notes#2",
      "t1.notes#3",
    ]);
  });

  it("formats values and kinds for each field type", () => {
    const byId = new Map(buildFacts(kyotoTrip()).map((f) => [f.id, f]));
    expect(byId.get("t1.price")).toMatchObject({ value: "NZD 4,950 per person twin share", kind: "money", label: "Price" });
    expect(byId.get("t1.startDate")).toMatchObject({ value: "12 March 2027", kind: "date" });
    expect(byId.get("t1.duration")).toMatchObject({ value: "7 days", kind: "number" });
    expect(byId.get("t1.destinations#2")).toMatchObject({ value: "Nara", kind: "place" });
    expect(byId.get("t1.exclusions#1")?.label).toContain("NOT included");
    expect(byId.get("t1.day#2.title")).toMatchObject({ value: "Fushimi Inari", label: "Day 2 title" });
    expect(byId.get("t1.notes#2")?.value).toBe("The tea ceremony lasts approx. 1.5 hours.");
  });

  it("is deterministic: the same trip always yields the same facts", () => {
    expect(buildFacts(kyotoTrip())).toEqual(buildFacts(kyotoTrip()));
  });

  it("skips empty fields", () => {
    const facts = buildFacts(kyotoTrip({ startDate: "", endDate: "", accommodation: "", notes: "", groupSize: "", durationDays: null }));
    const ids = facts.map((f) => f.id);
    for (const id of ["t1.startDate", "t1.endDate", "t1.accommodation", "t1.groupSize", "t1.duration"]) expect(ids).not.toContain(id);
    expect(ids.some((id) => id.startsWith("t1.notes"))).toBe(false);
  });

  it("uses singular day for a one-day trip and omits an empty price basis", () => {
    const facts = buildFacts(kyotoTrip({ durationDays: 1, price: { amount: 120.5, currency: "EUR", basis: "" } }));
    expect(facts.find((f) => f.id === "t1.duration")?.value).toBe("1 day");
    expect(facts.find((f) => f.id === "t1.price")?.value).toBe("EUR 120.5");
  });
});

describe("fieldAnchor", () => {
  it.each([
    ["price", "field-price"],
    ["inclusions#3", "field-inclusions-3"],
    ["day#2.title", "field-day-2-title"],
    ["notes#4", "field-notes"],
  ])("%s -> %s", (field, anchor) => expect(fieldAnchor(field)).toBe(anchor));
});
