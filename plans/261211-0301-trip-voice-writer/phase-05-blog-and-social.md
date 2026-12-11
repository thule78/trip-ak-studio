---
title: "Phase 5: Blog and social content"
status: todo
priority: P1
effort: "1.5d"
dependencies: [3, 4]
---

# Phase 5: Blog and social content

## Overview

On request, generate a blog post or social posts from one or more selected trips, with every claim citing a trip and field, reviewed on the same screen as Phase 4.

## Requirements

- "Create content" page: pick trips (one or more), pick format: blog post (optional angle/topic text and target length) or social post for Instagram, Facebook, LinkedIn or X.
- Fact ledger passed to the writer is the union of the selected trips' facts; IDs already carry the trip ID, so citations name the trip.
- Platform character limits enforced after generation: X 280, Instagram 2,200, LinkedIn 3,000, Facebook 63,206. Over-limit output is shown with a warning and a "shorten" action (re-run writer with a tighter limit; re-verify).
- Angle text supplied by the user is treated as direction only, not as a fact source; any fact it implies must still be cited.
- Review screen from Phase 4 shows, per claim, the trip title and field label, linking to the source field.
- Content list page: all content items with kind, platform, trips, status, stale badge.

## Files to Create

- `src/ui/create-content-page.tsx`, `src/ui/content-list-page.tsx`
- `src/pipeline/platform-limits.ts`
- Prompt variants in `src/pipeline/prompts.ts` for blog and per-platform social
- Tests: `platform-limits.test.ts`, `e2e/blog-social.spec.ts` (mocked API)

## Implementation Steps

1. Content creation page and multi-trip fact ledger.
2. Blog and social prompt variants.
3. Platform limits and shorten flow.
4. Content list page.
5. E2E: a two-trip blog post where every segment cites facts from both trips; a social post that cites a fact not in the selected trips is flagged.

## Todo

- [x] Create-content page (trip selection, format, angle, length)
- [x] Multi-trip fact ledger
- [x] Blog and social prompt variants
- [x] Platform limits and shorten action
- [x] Content list page
- [x] Tests

## Success Criteria

- AC3: every claim in blog and social output shows trip + field and opens the source.
- Generated social posts within platform limits or clearly warned.
