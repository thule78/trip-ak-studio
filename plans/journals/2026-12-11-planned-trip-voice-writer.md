---
title: Planned Trip Voice Writer
date: 2026-12-11
summary: Six-phase plan for a browser-only brand-voice trip writer with a fact ledger and verifier
---

# Planned Trip Voice Writer

## What happened
Brainstormed and planned the Trip Voice Writer: travel agencies enter trips in a form and give a Brand Document; the app rewrites trips in their voice without adding facts and writes blog/social content where every claim cites a trip field. Plan: `plans/261211-0301-trip-voice-writer/` (6 phases, ~9.5d). Contract: `plans/reports/261211-0956-brainstorm-trip-voice-writer.md`.

## Decision
- Fact ledger with stable IDs per trip field; writer returns fact-tagged segments via structured output.
- Deterministic checker (money, numbers, dates, proper nouns) plus a semantic verifier call; one repair pass; flagged segments block "final" unless overridden with a logged reason.
- In-app Trip Sheet form; Anthropic only (`claude-opus-5-5`) behind one provider interface; user's own key.
- Browser-only static app, IndexedDB storage with JSON export/import, strict CSP allowing only `api.anthropic.com`.

## Next steps
- Phase 1 spike must prove SDK browser access (`dangerouslyAllowBrowser`) with `messages.parse` and `countTokens` under the CSP; if it fails, stop and replan.
- Also check whether server-side refusal fallback works with structured output; drop it if not.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
