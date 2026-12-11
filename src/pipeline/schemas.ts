import { z } from "zod";

export const WriterSegmentSchema = z.object({
  text: z.string(),
  factIds: z.array(z.string()),
  newParagraph: z.boolean(),
});

export const WriterOutputSchema = z.object({
  segments: z.array(WriterSegmentSchema),
});
export type WriterOutput = z.infer<typeof WriterOutputSchema>;

export const RepairOutputSchema = z.object({
  repairs: z.array(
    z.object({
      index: z.number().int(),
      /** Empty text means the segment is dropped. */
      text: z.string(),
      factIds: z.array(z.string()),
    }),
  ),
});
export type RepairOutput = z.infer<typeof RepairOutputSchema>;

export const VerifierOutputSchema = z.object({
  results: z.array(
    z.object({
      index: z.number().int(),
      verdict: z.enum(["supported", "unsupported", "unclear"]),
      /** The exact words that are not supported; empty when supported. */
      unsupportedSpan: z.string(),
      reason: z.string(),
    }),
  ),
});
export type VerifierOutput = z.infer<typeof VerifierOutputSchema>;
