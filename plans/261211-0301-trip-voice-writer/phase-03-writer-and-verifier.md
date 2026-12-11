---
title: "Phase 3: Writer, verifier and finalisation gate"
status: todo
priority: P1
effort: "2.5d"
dependencies: [1, 2]
---

# Phase 3: Writer, verifier and finalisation gate

## Overview

The core pipeline: write content as fact-tagged segments, check every segment deterministically and semantically, repair once, flag what remains, and enforce that only fully supported (or explicitly overridden) content can be final. UI-independent and fully unit-tested.

## Requirements

- **Writer output schema** (Zod, structured output): `{ segments: [{ text: string, factIds: string[] }] }`. A segment is one sentence or short clause. Segments with no factual content may have `factIds: []`.
- **Writer prompt** (system): brand document, the fact ledger as `id: label = value` lines, the task (trip rewrite, blog, or social post with a character limit), and the rules: use only listed facts; restate values exactly; tag each segment with the IDs it relies on; do not mention anything not in the facts, including amenities, distances, weather, history or superlatives that imply facts.
- **Deterministic checker** `checkSegment(segment, facts, allowlist)`, runs on every segment including `factIds: []`:
  - Unknown fact ID → unsupported.
  - Every money amount, number, date and duration in the text must appear in a cited fact (normalise currency symbols, thousands separators, date formats, "7 days"/"seven days").
  - Every capitalised proper-noun phrase must appear in a cited fact or the allowlist (brand terms, agency name, month and weekday names, sentence-initial common words).
- **Semantic verifier** (second model call, effort `high`): input is the segments with their cited facts' text; output schema `{ results: [{ index, verdict: "supported"|"unsupported"|"unclear", unsupportedSpan?: string, reason: string }] }`. Instruction: a segment is supported only if every factual assertion is entailed by its cited facts; tone and opinion words that assert no checkable fact are allowed.
- **Combine**: deterministic failure wins over a semantic "supported".
- **Repair**: one pass. Send unsupported segments back to the writer with the reasons; it must rewrite them using only cited facts or return an empty segment (dropped). Re-verify the repaired segments only.
- **Status**: `needs-review` if any segment is `unsupported` or `unclear` after repair; else `verified`. `final` is reachable only from `verified`, or from `needs-review` when every remaining flagged segment has a user override `{ segmentIndex, reason, at }` (reason required, non-empty). Edits by the user to a segment re-run verification for that segment.
- **Cost estimate**: before running, count writer input tokens with `countInputTokens`, assume output up to `maxTokens`, add a verifier estimate (input ≈ writer output + cited facts), show low–high dollar range from `pricing.ts`. Record actual `usage` after the run.

## Files to Create

- `src/pipeline/schemas.ts`, `src/pipeline/prompts.ts`, `src/pipeline/write.ts`, `src/pipeline/verify-deterministic.ts`, `src/pipeline/verify-semantic.ts`, `src/pipeline/run-pipeline.ts`, `src/pipeline/finalise.ts`, `src/pipeline/estimate-cost.ts`
- `src/domain/content.ts`: `ContentItem = { id, kind: "trip-rewrite"|"blog"|"social", platform?, tripIds, tripRevisions, segments, verdicts, overrides, status, usage, createdAt }`
- Tests: `verify-deterministic.test.ts` (table-driven), `run-pipeline.test.ts` (fake `LlmProvider`), `finalise.test.ts`, `estimate-cost.test.ts`

## Implementation Steps

1. Schemas and prompts; keep the system prompt prefix stable (brand + ledger first) so prompt caching can apply across a session.
2. Deterministic checker with normalisers, table-driven tests first.
3. Semantic verifier call and result merge.
4. Pipeline orchestration with one repair round; progress events for the UI (writing → checking → repairing → done).
5. Finalisation rules and override log.
6. Cost estimate.

## Todo

- [x] Writer and verifier Zod schemas
- [x] Writer and verifier prompts
- [x] Deterministic checker with tests for money, numbers, dates, durations, proper nouns, unknown IDs
- [x] Semantic verifier call and merge rule
- [x] One-round repair and re-verify
- [x] Status machine and override log with tests (final unreachable with unoverridden flags)
- [x] Cost estimate with tests

## Success Criteria

- With a fake provider returning a segment that invents a price, date, or place, the pipeline ends in `needs-review` with that segment flagged.
- `finalise()` throws or refuses for any item with an unsupported segment lacking an override.
- All pipeline unit tests pass without network.

## Risk Assessment

- **Verifier agrees with writer's mistake.** Mitigation: deterministic layer covers numbers, dates and names independently; Phase 6 measures it.
- **Proper-noun false positives.** Signal: frequent flags on brand or ordinary words. Response: extend allowlist handling; users can override.
- **Cost surprise.** Two calls plus repair; the estimate is shown before every run.
