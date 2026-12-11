---
title: "Phase 4: Trip rewrite and review screen"
status: todo
priority: P1
effort: "1.5d"
dependencies: [3]
---

# Phase 4: Trip rewrite and review screen

## Overview

Let a user rewrite a trip in the brand voice, review the result segment by segment against its source facts, fix or override flags, and mark it final.

## Requirements

- "Rewrite in our voice" action on a trip: shows the cost estimate, then runs the pipeline with progress.
- **Review screen** (shared by Phases 4 and 5):
  - Rendered text, each segment marked supported / flagged / overridden.
  - Selecting a segment shows its cited facts (label and value) and a link that opens the trip form scrolled to that field.
  - Flagged segment actions: edit text (re-verifies that segment), delete, or override with a required reason.
  - "Mark final" disabled until the status rules in Phase 3 allow it; tooltip says why.
  - Copy-to-clipboard of final text (plain text, no citation marks).
- Stale badge when the trip changed after the content was generated, with a "regenerate" action.
- Model text is rendered as text nodes only.

## Files to Create

- `src/ui/review/review-screen.tsx`, `src/ui/review/segment-view.tsx`, `src/ui/review/fact-panel.tsx`, `src/ui/review/override-dialog.tsx`
- `src/ui/run-dialog.tsx` (estimate, confirm, progress, errors)
- `src/ui/trip-rewrite-page.tsx`
- Tests: `review-screen.test.tsx` (component), `e2e/trip-rewrite.spec.ts` with the Anthropic API mocked via Playwright route interception

## Implementation Steps

1. Run dialog with estimate and progress.
2. Review screen components, reusable by Phase 5.
3. Fact-panel link that deep-links into the trip form field.
4. Edit, delete and override flows wired to the pipeline and finalise rules.
5. E2E with mocked API responses: a clean rewrite reaches final; a rewrite containing an invented inclusion is flagged and cannot be finalised until edited or overridden.

## Todo

- [x] Run dialog (estimate, confirm, progress, error display)
- [x] Review screen with per-segment states
- [x] Fact panel with deep link to source field
- [x] Edit / delete / override flows
- [x] Mark-final gating and copy action
- [x] Stale detection and regenerate
- [x] Component and E2E tests

## Success Criteria

- AC1 and AC4 demonstrated end to end with mocked responses.
- Every price, date, place and inclusion in a supported rewrite matches the Trip Sheet value exactly (asserted in E2E).
