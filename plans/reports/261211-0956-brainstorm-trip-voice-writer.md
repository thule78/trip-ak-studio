# Brainstorm: Trip Voice Writer

Status: accepted (2026-12-11). Feeds the implementation plan.

## Outcome

A travel agency enters trips in an in-app **Trip Sheet** form and provides a **Brand Document**. The app rewrites each trip in the agency's voice without adding facts. On request it writes blog and social content in which every factual claim cites the trip field it came from. The agency uses its own Anthropic API key.

## Decisions

- **Factuality approach: fact ledger plus verifier.**
  - Each Trip Sheet field becomes one or more facts with a stable ID (`tripId.field[#n]`).
  - The writer must return claims tagged with fact IDs, as structured JSON.
  - The verifier checks every claim in two layers. Code checks numbers, prices, dates and proper nouns against the cited facts. A second model call checks meaning.
  - Claims with no supporting fact are flagged or rewritten. Text that still has any unsupported claim cannot be marked final.
  - Unclear cases go to the user, who can override with a recorded reason.
- **Trip input:** an in-app form. Key facts (price, dates, inclusions, exclusions, destinations) are separate fields. Long notes are split into sentences, one fact each.
- **Provider:** Anthropic only at launch, behind a thin provider interface (structured output with claim tags) so others can be added later.
- **Runtime:** a static web app that runs in the browser with no backend. The browser calls Anthropic directly using the direct-browser-access header. The key and all data stay on the device.

## Defaults chosen (change if wrong)

- **Brand Document:** a structured template (tone, words to use, words to avoid, sample passages) plus a free-text area where an existing guide can be pasted.
- **Storage:** IndexedDB in the browser, with export and import as JSON for backup or moving to another device. No accounts and no sync.
- **Social formats:** Instagram, Facebook, LinkedIn and X, each checked against its platform length limit.

## Constraints

- No facts beyond the Trip Sheet. Wording and emphasis may change; facts may not.
- The key is only ever sent to `api.anthropic.com`.
- A strict CSP and no third-party scripts, because the key is stored in the browser.
- Show the estimated token cost before each run.
- Built for non-technical users: forms and a review screen.

## Non-goals

Booking or payments, publishing to blogs or social platforms, images or media, generating a brand voice, multiple users or accounts, cloud sync, and providers other than Anthropic at launch.

## Acceptance criteria

1. A trip rewrite matches every price, date, place and inclusion in the Trip Sheet exactly.
2. An invented claim is never silently passed through; it is flagged or removed.
3. Each claim in blog and social output shows its trip and field, and clicking it opens the source.
4. Text with any claim that has no source cannot be marked final.
5. The key is stored only on the device, and network calls go only to Anthropic (checked through the CSP and the network log).
6. A set of test trips with known invented facts (wrong price, extra inclusion, wrong date, made-up landmark) is caught 100% by the verifier.

## Trade-offs

- **Fact ledger plus verifier.** It depends most on Trip Sheet fields breaking down into single facts. It fails first on long free-text notes, which is reduced by splitting notes into sentences and putting key facts in their own fields. Its worst case is a false flag, which the user can override with a recorded reason. It costs about two model calls per piece of content.
- **Browser-only app.** It depends most on browser storage being safe enough to hold the key. It fails first if a malicious script is injected into the page, which is reduced by the strict CSP and no third-party scripts. It fails if agencies later need shared data across staff, because that requires a backend.

## Risks

- The verifier model may agree with the writer's mistakes. The code checks on numbers, dates and names are the guard against this.
- Anthropic's direct browser access is an opt-in feature and could change.
