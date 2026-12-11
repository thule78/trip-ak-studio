# Trip Voice Writer: development

A browser-only app that rewrites an agency's trips in its brand voice without adding facts, and writes blog and social posts where every claim cites a trip field. It calls Anthropic directly from the browser with the agency's own key. There is no backend.

Plan and decisions: [`plans/261211-0301-trip-voice-writer/plan.md`](../plans/261211-0301-trip-voice-writer/plan.md).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server. The CSP is relaxed here only, for hot reload. |
| `npm test` | Unit, component and offline corpus tests (no network). |
| `npm run e2e` | Builds, serves the production build, and runs Playwright with the Anthropic API mocked. Run `npx playwright install chromium` once first. |
| `npm run build` | Typecheck and production build into `dist/` with the strict CSP. |
| `npm run eval:verifier` | Live verifier eval. Reads `ANTHROPIC_API_KEY` from the environment. It prints a cost estimate and makes no model calls unless you add `-- --yes`. |

## How a run works

1. `src/domain/facts.ts` turns each trip into a fact ledger with stable IDs such as `t42.price` or `t42.inclusions#3`.
2. The writer (`src/pipeline/write.ts`) returns segments tagged with fact IDs through structured output.
3. Every segment is checked twice:
   - The code check (`src/pipeline/verify-deterministic.ts`) checks money, dates, numbers and proper nouns against the cited facts.
   - The model fact check (`src/pipeline/verify-semantic.ts`) judges meaning. A failed code check always wins.
4. Unsupported segments get one repair round and are checked again. Anything still flagged leaves the content in `needs-review`.
5. `src/pipeline/finalise.ts` allows `final` only when nothing is flagged, or when every flag has a recorded override reason.

## Where things live

- `src/llm/`: the provider seam (`provider.ts`), the Anthropic implementation, model ID and prices (`pricing.ts`).
- `src/storage/`: IndexedDB stores, the key store, and backup export and import. The key is never exported.
- `src/ui/`: forms, the run dialog, and the review screen (`src/ui/review/`).
- `tests/corpus/`: five trips with clean rewrites and ten seeded invented-fact variants each.

## Known limits of the code check

These are left to the model's fact check by design:

- Weekday names ("every Monday") and words in the broad `COMMON_WORDS` list are accepted without a citation, so claims built only from them (including hashtags such as `#BestPrice`) rely on the model.
- Extra inclusions, exclusions described as included, superlatives and facts borrowed from another trip are semantic claims. The corpus marks these variant types as `semantic`.
- A bare `$` amount matches any dollar currency.

Other rules worth knowing:

- Social character limits only produce a warning with a "Shorten" action. They do not block "Mark final", as the plan specifies.
- Content can be marked final or copied only while its trips are unchanged. A trip edit or deletion makes it stale, and it must be regenerated.
- The meta CSP cannot set `frame-ancestors`. When the app is hosted, send `Content-Security-Policy: frame-ancestors 'none'` as a response header so other sites cannot frame it.

## Changing the checker

The code check uses heuristics. When it flags ordinary words, add them to `COMMON_WORDS` in `verify-deterministic.ts`, add a passing case to `verify-deterministic.test.ts`, and keep `npm test` green. The corpus test fails if a seeded number, date or name variant stops being caught.
