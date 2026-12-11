---
title: "Trip Voice Writer"
description: "Browser-only app that rewrites agency trips in their brand voice without adding facts, and writes blog and social content whose every claim cites a trip field, using the agency's own Anthropic key."
status: in-progress
priority: P1
effort: "9.5d"
tags: [feature, frontend, ai, greenfield]
blockedBy: []
blocks: []
created: 2026-12-11
---

# Trip Voice Writer

## Overview

Browser-only app that rewrites agency trips in their brand voice without adding facts, and writes blog and social content whose every claim cites a trip field, using the agency's own Anthropic key. Source contract: [brainstorm report](../reports/261211-0956-brainstorm-trip-voice-writer.md).

**Design (accepted):** fact ledger + verifier. Every Trip Sheet field becomes facts with stable IDs; the writer returns segments tagged with fact IDs (structured output); a deterministic checker and a semantic verifier judge every segment; unsupported segments get one repair pass, then are flagged. Nothing with an unsupported segment can be marked final without a logged override.

**Stack:** Vite + React + TypeScript, `@anthropic-ai/sdk` in the browser (`dangerouslyAllowBrowser`), Zod for schemas, `idb` for IndexedDB, Vitest, Playwright. Model `claude-opus-5-5` for writer and verifier. No backend.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | On-brand trip rewrites whose prices, dates, places and inclusions match the Trip Sheet exactly | P1 |
| 2 | Blog and social content where every claim links to its trip and field | P1 |
| 3 | Unsupported claims are never silently passed; final requires zero unsupported segments or a logged override | P1 |
| 4 | Key stays on device; network goes only to `api.anthropic.com` | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Scaffold, key handling and Anthropic browser client](./phase-01-start.md) | Pending |
| 2 | [Trip Sheet, Brand Document and fact ledger](./phase-02-trip-and-brand-data.md) | Pending |
| 3 | [Writer, verifier and finalisation gate](./phase-03-writer-and-verifier.md) | Pending |
| 4 | [Trip rewrite and review screen](./phase-04-trip-rewrite-review.md) | Pending |
| 5 | [Blog and social content](./phase-05-blog-and-social.md) | Pending |
| 6 | [Verifier corpus and hardening](./phase-06-verifier-corpus-and-hardening.md) | Pending |

## Scope Challenge

- Existing code: none (greenfield; repo holds only AgentKit config).
- Requested scope: the full contract in the brainstorm report, delivered in full.
- Complexity: six phases and ~35 files are justified by distinct layers (client, data, pipeline, two UIs, verification corpus). The provider seam is one interface with one Anthropic implementation, no registry.
- Selected mode: HOLD SCOPE.

## Load-Bearing Assumptions

1. The SDK works from the browser with `dangerouslyAllowBrowser: true`, including `messages.parse` with structured output and `messages.countTokens`. [UNVERIFIED] Proven or disproven by the Phase 1 spike; if it fails, stop and replan (a thin proxy would break the no-backend constraint).
2. Server-side refusal fallback (`fallbacks: "default"` with beta `server-side-fallback-2026-07-01`) is accepted alongside structured output. [UNVERIFIED] Phase 1 spike; if rejected, handle `stop_reason: "refusal"` as a user-visible error only.
3. Trip facts are small enough to verify one segment at a time. Breaks first on long notes; mitigated by sentence-level note facts and dedicated fields for key facts.

## Success Criteria

- [ ] AC1: trip rewrite matches every price, date, place and inclusion exactly (Phase 4 tests + Phase 6 corpus).
- [ ] AC2: an invented claim is flagged or removed, never silently passed (Phase 3, Phase 6).
- [ ] AC3: each blog/social claim shows trip + field and opens the source (Phase 5).
- [ ] AC4: content with any unsupported segment cannot be finalised without a logged override (Phase 3 gate, Phase 4/5 UI).
- [ ] AC5: key stored only on device; requests go only to self + `api.anthropic.com` (Phase 1 CSP, Phase 6 network test).
- [ ] AC6: verifier catches 100% of the seeded invented-fact corpus (Phase 6).

## Non-goals

Booking/payments, publishing to platforms, images, brand-voice generation, accounts/sync, non-Anthropic providers, hosting/deploy setup.

## Unresolved Questions

- Hosting target for the static build (not in scope; the CSP meta tag works anywhere, `frame-ancestors` needs a host header).

<!-- slug: trip-voice-writer -->
