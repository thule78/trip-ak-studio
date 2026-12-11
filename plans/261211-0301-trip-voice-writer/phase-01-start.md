---
title: "Phase 1: Scaffold, key handling and Anthropic browser client"
status: todo
priority: P1
effort: "1d"
dependencies: []
---

# Phase 1: Scaffold, key handling and Anthropic browser client

## Overview

Stand up the static app, lock the CSP, store the user's key on device, and prove the browser can call Anthropic with structured output and token counting. This phase is also the spike for load-bearing assumptions 1 and 2 in `plan.md`.

## Requirements

- Vite + React + TypeScript app; `npm run dev`, `build`, `test` (Vitest), `e2e` (Playwright).
- CSP meta tag in `index.html`: `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https://api.anthropic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'`. No third-party scripts, fonts or analytics.
- Settings screen: paste key, "remember on this device" toggle (on → IndexedDB; off → memory only), "Forget key" button, "Test key" button.
- Provider seam `src/llm/provider.ts`: one interface, one Anthropic implementation.

## Files to Create

- `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/app.tsx`
- `src/llm/provider.ts`: `interface LlmProvider { generateStructured<T>(req: {system: string; user: string; schema: ZodType<T>; effort: "low"|"medium"|"high"; maxTokens: number}): Promise<{data: T; usage: Usage}>; countInputTokens(req): Promise<number>; testKey(): Promise<void> }`
- `src/llm/anthropic-provider.ts`: `new Anthropic({ apiKey, dangerouslyAllowBrowser: true })`; `client.messages.parse({ model: "claude-opus-5-5", output_config: { effort, format: zodOutputFormat(schema) }, ... })`; guard `parsed_output` null and `stop_reason === "refusal"` / `"max_tokens"`; typed SDK error chain (`AuthenticationError` → `RateLimitError` → `APIStatusError` → `APIConnectionError`) mapped to user-readable messages. `testKey` uses `messages.countTokens` (no generation cost).
- `src/llm/pricing.ts`: model ID and price constants ($4 in / $20 out per MTok for `claude-opus-5-5`, dated 2026-11-03) in one place.
- `src/storage/key-store.ts`, `src/ui/settings-page.tsx`

## Implementation Steps

1. Scaffold the app and test runners; add the CSP meta tag.
2. Build the key store and settings page.
3. Implement the provider and run the spike manually with a real key: one `messages.parse` call with a small Zod schema, one `countTokens` call, both from the browser under the CSP.
4. Spike the refusal fallback: add `betas: ["server-side-fallback-2026-07-01"]` and `fallbacks: "default"` on the beta messages path. If the API or SDK rejects it with structured output, drop it and keep the refusal guard. Record the result in this file.
5. Thinking: leave `thinking` unset (Opus 5.5 runs adaptive; disabling it returns 400). Always set `effort` explicitly (default is `medium`).

## Todo

- [x] App scaffold with Vitest and Playwright running
- [x] CSP meta tag; dev server serves it
- [x] Key store (remember / memory-only / forget) with unit tests
- [x] Anthropic provider with structured output, token counting, error mapping
- [ ] Spike result recorded: browser parse + countTokens work under CSP
- [ ] Spike result recorded: refusal fallback accepted or dropped

## Spike Results (2026-12-11)

Not yet run against the live API: it needs the agency's real key in a browser, and each call is billed. What is proven so far:

- **SDK surface.** `@anthropic-ai/sdk` 1.20.0 types accept `client.beta.messages.parse` with `betaZodOutputFormat`, `output_config.effort`, top-level `cache_control`, `betas: ["server-side-fallback-2026-07-01"]` and `fallbacks: "default"` together (typecheck passes). `messages.countTokens` is used for "Test key".
- **Browser path under the CSP.** Playwright runs the production build with the strict CSP. The SDK's requests (`/v1/messages?beta=true` and `/v1/messages/count_tokens`) go only to `https://api.anthropic.com` with the `anthropic-dangerous-direct-browser-access` header, and the parsed structured output drives the UI end to end. The Anthropic API is mocked at the network layer in these tests.
- **Auth header.** SDK 1.20 sends the key as `Authorization: Bearer <key>`, not `x-api-key`. Whether the live API accepts an API key in that header is part of the live check.
- **Refusal fallback.** On by default (`USE_REFUSAL_FALLBACK` in `src/llm/anthropic-provider.ts`). If the live API rejects it alongside structured output, set it to `false`; the `stop_reason: "refusal"` guard stays either way.
- **CSP in development.** `vite serve` cannot run under `script-src 'self'; style-src 'self'` (React refresh preamble, injected styles, HMR websocket), so the dev server alone relaxes those three directives. Builds and `vite preview` serve the strict policy, which the E2E suite asserts.

To finish the spike: `npm run dev`, paste a key in Settings, press "Test key", then run one trip rewrite.

## Success Criteria

- "Test key" succeeds with a valid key and shows a clear error for an invalid one.
- A structured-output call returns parsed data in the browser with the CSP active.
- Unit tests for key store and error mapping pass (`npm test`).

## Risk Assessment

- **Browser access rejected or CORS-blocked.** Signal: spike call fails with a CORS or 4xx error naming browser access. Response: stop and replan; do not add a proxy silently.
- **Key exposure via XSS.** Mitigation: strict CSP, no `dangerouslySetInnerHTML`, render model text as text only.

## Security Considerations

The key is never logged, never placed in a URL, and only sent in the SDK's request headers to `api.anthropic.com`.
