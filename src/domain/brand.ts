import { z } from "zod";

export const BrandSchema = z.object({
  agencyName: z.string().trim(),
  tone: z.string().trim(),
  wordsToUse: z.array(z.string().trim()),
  wordsToAvoid: z.array(z.string().trim()),
  samplePassages: z.array(z.string().trim()),
  guideText: z.string(),
  /** Product names, slogans and other capitalised terms the checker should accept. */
  brandTerms: z.array(z.string().trim()),
});

export type Brand = z.infer<typeof BrandSchema>;

export function emptyBrand(): Brand {
  return {
    agencyName: "",
    tone: "",
    wordsToUse: [],
    wordsToAvoid: [],
    samplePassages: [],
    guideText: "",
    brandTerms: [],
  };
}

/** Proper nouns that may appear without citing a trip fact. */
export function brandAllowlist(brand: Brand | undefined): string[] {
  if (!brand) return [];
  return [brand.agencyName, ...brand.brandTerms].map((s) => s.trim()).filter(Boolean);
}
