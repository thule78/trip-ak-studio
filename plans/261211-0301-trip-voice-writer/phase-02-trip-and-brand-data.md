---
title: "Phase 2: Trip Sheet, Brand Document and fact ledger"
status: todo
priority: P1
effort: "1.5d"
dependencies: [1]
---

# Phase 2: Trip Sheet, Brand Document and fact ledger

## Overview

Capture trips and the brand voice in forms, persist them locally, and turn each trip into a deterministic fact ledger with stable IDs, which is the source of truth every later phase cites.

## Requirements

- **Trip Sheet form** fields: title, destinations (list), start date, end date, duration (days), price (amount, currency, basis such as "per person twin share"), inclusions (list), exclusions (list), itinerary days (day number, title, description), accommodation, group size, notes (free text).
- **Brand Document form**: tone description, words to use (list), words to avoid (list), sample passages (list), free-text guide paste area, plus agency name and any brand terms (used as the proper-noun allowlist in Phase 3).
- **Storage**: IndexedDB via `idb`; stores `trips`, `brand`, `content`, `settings`. Export all to one JSON file and import it back (with schema validation and a confirm-before-overwrite).
- **Fact ledger** `buildFacts(trip): Fact[]` where `Fact = { id, tripId, field, label, value: string, kind: "money"|"date"|"number"|"place"|"text" }`.
  - Scalar field → one fact: `t42.price`, `t42.startDate`.
  - List item → one fact per item: `t42.inclusions#3`.
  - Itinerary day → `t42.day#2.title`, `t42.day#2.description`.
  - Notes → split into sentences, one fact each: `t42.notes#4`.
  - IDs are derived from field position, so editing a trip regenerates them; content made from an older trip version is marked stale (store a trip `revision` and the revision each content item used).

## Files to Create

- `src/domain/trip.ts` (Zod schema + types), `src/domain/brand.ts`, `src/domain/facts.ts`, `src/domain/split-sentences.ts`
- `src/storage/db.ts`, `src/storage/export-import.ts`
- `src/ui/trip-form.tsx`, `src/ui/trip-list.tsx`, `src/ui/brand-form.tsx`
- Tests: `src/domain/facts.test.ts`, `src/domain/split-sentences.test.ts`, `src/storage/export-import.test.ts`

## Implementation Steps

1. Define Zod schemas; forms validate with them (required: title, destinations, price, dates or duration).
2. Implement `buildFacts` and sentence splitting (handle abbreviations like "approx.", decimals, "a.m.").
3. Implement IndexedDB stores and export/import.
4. Trip list shows each trip with a "stale content" badge when its revision moved on.

## Todo

- [x] Trip and Brand Zod schemas
- [x] Trip Sheet form with list editors for destinations, inclusions, exclusions, itinerary
- [x] Brand Document form
- [x] `buildFacts` with stable IDs and unit tests
- [x] Sentence splitter with unit tests
- [x] IndexedDB stores, trip revisions
- [x] Export / import JSON with validation and tests

## Success Criteria

- The same trip always yields the same fact IDs; tests cover every field type.
- Export then import into an empty browser restores trips, brand and content exactly.

## Risk Assessment

- **Notes split badly** (one fact holds two claims). Signal: verifier false positives clustered on notes facts in Phase 6. Response: tighten the splitter; no replan.
