---
title: "Phase 6: Verifier corpus and hardening"
status: todo
priority: P1
effort: "1.5d"
dependencies: [3, 4, 5]
---

# Phase 6: Verifier corpus and hardening

## Overview

Prove AC5 and AC6: a seeded corpus of invented facts is caught 100% of the time, and the app only ever talks to itself and `api.anthropic.com`.

## Requirements

- **Corpus** `tests/corpus/`: at least 5 realistic trips, each with a clean rewrite and seeded variants covering: wrong price, wrong currency, wrong date, wrong duration, extra inclusion ("breakfast included"), moved exclusion into inclusions, invented landmark, invented superlative fact ("the only lodge on the island"), wrong group size, claim borrowed from a different trip. Each variant records the expected flagged segment.
- **Offline tier** (runs in `npm test`): deterministic checker over every variant; must catch every number/date/name variant. Variants only the semantic layer can catch are listed as such.
- **Live tier** (`npm run eval:verifier`, Node script, uses `ANTHROPIC_API_KEY` from the environment, never committed): runs the semantic verifier on every variant, prints catch rate and cost. Requires the user's approval to run because it spends money. Target 100% caught (flagged `unsupported` or `unclear`); false-positive rate on clean rewrites reported.
- **Network test**: Playwright records every request during a full flow (mocked Anthropic); asserts each URL is same-origin or `https://api.anthropic.com/`. A second check confirms the built `dist/index.html` contains the CSP.
- **Key hygiene test**: after "Forget key", IndexedDB and memory hold no key; the key never appears in console output or `localStorage`.

## Files to Create

- `tests/corpus/*.json`, `tests/corpus/corpus.test.ts`
- `scripts/eval-verifier.ts`
- `e2e/network-allowlist.spec.ts`, `e2e/key-hygiene.spec.ts`

## Implementation Steps

1. Write the corpus trips and variants.
2. Offline corpus test against the deterministic checker.
3. Live eval script; run it once with approval and record results in the plan's reports folder.
4. Network and key-hygiene E2E tests.
5. Tighten checker or prompts for any miss; re-run until 100%.

## Todo

- [x] Corpus: 5+ trips × 10 variant types
- [x] Offline corpus test in `npm test`
- [x] Live eval script with catch rate, false-positive rate, cost
- [ ] Live eval run recorded (with user approval)
- [x] Network allowlist E2E
- [x] Key hygiene E2E
- [x] Full `npm test`, `npm run e2e`, `npm run build` green

## Success Criteria

- AC6: live eval reports 100% of seeded variants caught.
- AC5: network and key-hygiene tests pass.

## Risk Assessment

- **Semantic misses on subtle variants.** Signal: live catch rate below 100%. Response: strengthen the verifier prompt or add a deterministic rule for that variant type, then re-run; if misses persist after two rounds, stop and replan the verifier design.
