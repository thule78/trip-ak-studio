import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { TripSchema } from "../../src/domain/trip";

export const VARIANT_TYPES = [
  "wrong-price",
  "wrong-currency",
  "wrong-date",
  "wrong-duration",
  "extra-inclusion",
  "exclusion-as-inclusion",
  "invented-landmark",
  "invented-superlative",
  "wrong-group-size",
  "borrowed-claim",
] as const;

const SegmentSchema = z.object({ text: z.string().min(1), factIds: z.array(z.string()) });

export const CorpusFileSchema = z.object({
  trip: TripSchema,
  clean: z.array(SegmentSchema).min(1),
  variants: z.array(
    z.object({
      type: z.enum(VARIANT_TYPES),
      /** Which layer must catch it: the code check, or only the model's fact check. */
      catchableBy: z.enum(["deterministic", "semantic"]),
      segment: SegmentSchema,
      note: z.string(),
    }),
  ),
});

export type CorpusFile = z.infer<typeof CorpusFileSchema> & { name: string };

const here = fileURLToPath(new URL(".", import.meta.url));

export function loadCorpus(): CorpusFile[] {
  return readdirSync(here)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ name: f.replace(/\.json$/, ""), ...CorpusFileSchema.parse(JSON.parse(readFileSync(join(here, f), "utf8"))) }));
}
