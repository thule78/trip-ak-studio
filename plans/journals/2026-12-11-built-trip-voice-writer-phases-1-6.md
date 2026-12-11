---
title: Built Trip Voice Writer phases 1-6
date: 2026-12-11
---

# Built Trip Voice Writer phases 1-6

# Built Trip Voice Writer phases 1-6

Implemented the whole plan in one session (`plans/261211-0301-trip-voice-writer`). All code, tests and E2E are green against a mocked Anthropic API; three tasks remain that need a real key.

## What happened

- Scaffolded Vite + React + TypeScript with Vitest and Playwright. E2E runs against the production build so the shipped CSP is what gets tested.
- Built the fact ledger, the deterministic checker, the semantic verifier, one repair round, and the finalisation gate, then the forms, run dialog and review screen.
- Wrote a five-trip corpus with ten invented-fact variants each. The code check catches all 30 number, date and name variants and passes all 40 clean segments.

## Surprises

- A strict `script-src 'self'; style-src 'self'` breaks Vite's dev server. The dev server alone now relaxes those directives; builds keep the strict policy.
- SDK 1.20 sends the API key as `Authorization: Bearer`, not `x-api-key`. The key-hygiene test now accepts either header; the live spike must confirm the API accepts it.
- The proper-noun check was the noisiest part. Title-case headlines and sentence-initial verbs ("Choose", "Imagine") produced false flags until common words and number words were accepted. A mocked blog post that said "Japan" and "Spring" was correctly flagged: neither was in the trips.

## Still open

- Phase 1 live spike: a real browser call with structured output, token counting and the refusal fallback.
- Phase 6 live eval (`npm run eval:verifier -- --yes`), which needs approval because it spends money.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
