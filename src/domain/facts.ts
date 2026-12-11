import type { Trip } from "./trip";
import { splitSentences } from "./split-sentences";

export type FactKind = "money" | "date" | "number" | "place" | "text";

export interface Fact {
  /** `${tripId}.${field}`, e.g. "t42.price", "t42.inclusions#3", "t42.day#2.title". */
  id: string;
  tripId: string;
  /** Field path within the trip; list items and note sentences are 1-based. */
  field: string;
  /** Human label, e.g. "Inclusion 3" or "Day 2 title". */
  label: string;
  value: string;
  kind: FactKind;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2027-03-12" -> "12 March 2027". */
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

export function formatAmount(amount: number): string {
  return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/**
 * Turns a trip into its fact ledger. IDs come from field positions, so the same
 * trip always yields the same IDs; editing a trip regenerates them (content made
 * from an older revision is marked stale instead).
 */
export function buildFacts(trip: Trip): Fact[] {
  const facts: Fact[] = [];
  const add = (field: string, label: string, value: string, kind: FactKind) => {
    const trimmed = value.trim();
    if (trimmed) facts.push({ id: `${trip.id}.${field}`, tripId: trip.id, field, label, value: trimmed, kind });
  };

  add("title", "Trip title", trip.title, "text");
  trip.destinations.forEach((d, i) => add(`destinations#${i + 1}`, `Destination ${i + 1}`, d, "place"));
  if (trip.startDate) add("startDate", "Start date", formatIsoDate(trip.startDate), "date");
  if (trip.endDate) add("endDate", "End date", formatIsoDate(trip.endDate), "date");
  if (trip.durationDays !== null) {
    add("duration", "Duration", `${trip.durationDays} ${trip.durationDays === 1 ? "day" : "days"}`, "number");
  }
  const { amount, currency, basis } = trip.price;
  add("price", "Price", `${currency} ${formatAmount(amount)}${basis.trim() ? ` ${basis.trim()}` : ""}`, "money");
  trip.inclusions.forEach((v, i) => add(`inclusions#${i + 1}`, `Inclusion ${i + 1}`, v, "text"));
  trip.exclusions.forEach((v, i) => add(`exclusions#${i + 1}`, `Exclusion ${i + 1} (NOT included)`, v, "text"));
  trip.itinerary.forEach((day, i) => {
    add(`day#${i + 1}.title`, `Day ${i + 1} title`, day.title, "text");
    add(`day#${i + 1}.description`, `Day ${i + 1} description`, day.description, "text");
  });
  add("accommodation", "Accommodation", trip.accommodation, "place");
  add("groupSize", "Group size", trip.groupSize, "number");
  splitSentences(trip.notes).forEach((s, i) => add(`notes#${i + 1}`, `Note ${i + 1}`, s, "text"));
  return facts;
}

/** The DOM id of the trip-form input that holds a fact's field. */
export function fieldAnchor(field: string): string {
  if (field.startsWith("notes#")) return "field-notes";
  return `field-${field.replace(/[#.]/g, "-")}`;
}

export function factsById(facts: Fact[]): Map<string, Fact> {
  return new Map(facts.map((f) => [f.id, f]));
}
