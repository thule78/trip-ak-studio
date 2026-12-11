/**
 * Live tier of the verifier corpus: runs the semantic verifier (and the code
 * check) on every clean segment and seeded variant, then reports catch rate,
 * false-positive rate and cost.
 *
 *   ANTHROPIC_API_KEY=... npm run eval:verifier            # estimate only, no model calls
 *   ANTHROPIC_API_KEY=... npm run eval:verifier -- --yes   # spends money: runs the eval
 *   ... -- --yes --out plans/reports/eval.md               # also writes a Markdown report
 *
 * The key is read from the environment only and is never printed or written.
 */
import { writeFileSync } from "node:fs";
import { AnthropicProvider } from "../src/llm/anthropic-provider";
import { addUsage, ZERO_USAGE, type Usage } from "../src/llm/provider";
import { buildFacts, factsById, type Fact } from "../src/domain/facts";
import { checkSegment } from "../src/pipeline/verify-deterministic";
import { mergeVerdict, verifySemantic, VERIFIER_MAX_TOKENS } from "../src/pipeline/verify-semantic";
import { VERIFIER_SYSTEM, verifierUser } from "../src/pipeline/prompts";
import { actualCost } from "../src/pipeline/estimate-cost";
import { dollarsFor, formatDollars, MODEL_ID } from "../src/llm/pricing";
import { loadCorpus } from "../tests/corpus/load-corpus";

interface Row {
  trip: string;
  kind: "clean" | "variant";
  type: string;
  catchableBy?: string;
  text: string;
  deterministicFlagged: boolean;
  semantic: string;
  combined: string;
  reason: string;
}

async function main() {
  const args = process.argv.slice(2);
  const confirmed = args.includes("--yes");
  const outIndex = args.indexOf("--out");
  const outPath = outIndex >= 0 ? args[outIndex + 1] : undefined;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("Set ANTHROPIC_API_KEY in the environment first.");
    process.exit(1);
  }
  const provider = new AnthropicProvider(apiKey);
  const corpus = loadCorpus();
  const facts = factsById(corpus.flatMap((c) => buildFacts(c.trip)));
  const ctx = { facts, allowlist: [] };

  const batches = corpus.map((c) => {
    const items = [
      ...c.clean.map((s) => ({ kind: "clean" as const, type: "clean", text: s.text, factIds: s.factIds })),
      ...c.variants.map((v) => ({ kind: "variant" as const, type: v.type, catchableBy: v.catchableBy, text: v.segment.text, factIds: v.segment.factIds })),
    ];
    return { name: c.name, items: items.map((it, index) => ({ ...it, index })) };
  });

  // Free estimate from token counting: input exactly, output up to the cap per call.
  let inputTokens = 0;
  for (const b of batches) {
    inputTokens += await provider.countInputTokens({
      system: VERIFIER_SYSTEM,
      user: verifierUser(b.items.map((it) => ({ index: it.index, text: it.text, citedFacts: it.factIds.map((id) => facts.get(id)).filter((f): f is Fact => !!f) }))),
    });
  }
  const high = dollarsFor({ input: inputTokens, output: VERIFIER_MAX_TOKENS * batches.length });
  const low = dollarsFor({ input: inputTokens, output: 1500 * batches.length });
  console.log(`${batches.length} verifier calls on ${MODEL_ID}, ${inputTokens} input tokens. Estimated cost ${formatDollars(low)} to ${formatDollars(high)}.`);
  if (!confirmed) {
    console.log("No model calls made. Re-run with --yes to run the eval and spend that money.");
    return;
  }

  const rows: Row[] = [];
  let usage: Usage = ZERO_USAGE;
  for (const b of batches) {
    process.stdout.write(`Checking ${b.name}... `);
    const sem = await verifySemantic(provider, b.items, facts);
    usage = addUsage(usage, sem.usage);
    for (const it of b.items) {
      const det = checkSegment(it, ctx);
      const semResult = sem.results.get(it.index);
      const merged = mergeVerdict(det, semResult);
      rows.push({
        trip: b.name,
        kind: it.kind,
        type: it.type,
        ...("catchableBy" in it ? { catchableBy: it.catchableBy } : {}),
        text: it.text,
        deterministicFlagged: !det.ok,
        semantic: semResult?.verdict ?? "missing",
        combined: merged.status,
        reason: semResult?.reason ?? "",
      });
    }
    console.log("done");
  }

  const variants = rows.filter((r) => r.kind === "variant");
  const clean = rows.filter((r) => r.kind === "clean");
  const caught = variants.filter((r) => r.combined !== "supported");
  const semCaught = variants.filter((r) => r.semantic !== "supported");
  const semOnly = variants.filter((r) => r.catchableBy === "semantic");
  const semOnlyCaught = semOnly.filter((r) => r.combined !== "supported");
  const falsePositives = clean.filter((r) => r.combined !== "supported");
  const semFalsePositives = clean.filter((r) => r.semantic !== "supported");
  const pct = (a: number, b: number) => `${a}/${b} (${b ? ((100 * a) / b).toFixed(1) : "0"}%)`;

  const lines = [
    `# Verifier eval: ${new Date().toISOString().slice(0, 10)}`,
    "",
    `Model: ${MODEL_ID}. Corpus: ${corpus.length} trips, ${variants.length} seeded variants, ${clean.length} clean segments.`,
    "",
    `- Seeded variants caught (code check + fact check): ${pct(caught.length, variants.length)}`,
    `- Caught by the fact-check model alone: ${pct(semCaught.length, variants.length)}`,
    `- Semantic-only variant types caught: ${pct(semOnlyCaught.length, semOnly.length)}`,
    `- False positives on clean segments (combined): ${pct(falsePositives.length, clean.length)}`,
    `- False positives on clean segments (fact-check model alone): ${pct(semFalsePositives.length, clean.length)}`,
    `- Cost: ${formatDollars(actualCost(usage))} (${usage.inputTokens} input, ${usage.outputTokens} output tokens)`,
    "",
    "## Misses and false positives",
    "",
    ...[...variants.filter((r) => r.combined === "supported"), ...falsePositives].map(
      (r) => `- ${r.kind === "variant" ? "MISSED" : "FALSE POSITIVE"} ${r.trip} / ${r.type}: ${JSON.stringify(r.text)} (model said ${r.semantic}: ${r.reason || "no reason"})`,
    ),
    ...(caught.length === variants.length && falsePositives.length === 0 ? ["None."] : []),
  ];
  const report = lines.join("\n");
  console.log(`\n${report}`);
  if (outPath) {
    writeFileSync(outPath, `${report}\n`);
    console.log(`\nReport written to ${outPath}`);
  }
  if (caught.length < variants.length) process.exitCode = 2;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
