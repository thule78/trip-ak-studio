import { useEffect, useState, type FormEvent } from "react";
import { emptyBrand, type Brand } from "../domain/brand";
import { getBrand, saveBrand } from "../storage/db";
import { ListEditor } from "./list-editor";

export function BrandForm() {
  const [brand, setBrand] = useState<Brand | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getBrand().then((b) => setBrand(b ?? emptyBrand()));
  }, []);

  if (!brand) return <p className="page">Loading...</p>;

  const set = <K extends keyof Brand>(key: K, value: Brand[K]) => {
    setSaved(false);
    setBrand({ ...brand, [key]: value });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: Brand = {
      ...brand,
      wordsToUse: brand.wordsToUse.map((s) => s.trim()).filter(Boolean),
      wordsToAvoid: brand.wordsToAvoid.map((s) => s.trim()).filter(Boolean),
      samplePassages: brand.samplePassages.map((s) => s.trim()).filter(Boolean),
      brandTerms: brand.brandTerms.map((s) => s.trim()).filter(Boolean),
    };
    await saveBrand(clean);
    setBrand(clean);
    setSaved(true);
  };

  return (
    <form className="page stack" onSubmit={submit}>
      <h1>Brand document</h1>
      <p className="muted">How your agency sounds. The writer follows this voice; it never takes facts from here.</p>

      <label htmlFor="brand-agency">Agency name</label>
      <input id="brand-agency" value={brand.agencyName} onChange={(e) => set("agencyName", e.target.value)} />

      <label htmlFor="brand-tone">Tone</label>
      <textarea id="brand-tone" rows={3} placeholder="Warm, unhurried and precise." value={brand.tone} onChange={(e) => set("tone", e.target.value)} />

      <ListEditor label="Word to use" idPrefix="brand-use" items={brand.wordsToUse} onChange={(v) => set("wordsToUse", v)} addLabel="Add word to use" />
      <ListEditor label="Word to avoid" idPrefix="brand-avoid" items={brand.wordsToAvoid} onChange={(v) => set("wordsToAvoid", v)} addLabel="Add word to avoid" />
      <ListEditor label="Sample passage" idPrefix="brand-sample" items={brand.samplePassages} onChange={(v) => set("samplePassages", v)} addLabel="Add sample passage" multiline />
      <ListEditor label="Brand term" idPrefix="brand-term" items={brand.brandTerms} onChange={(v) => set("brandTerms", v)} addLabel="Add brand term" />
      <p className="muted">Brand terms (product names, programmes, slogans) may appear in content without citing a trip.</p>

      <label htmlFor="brand-guide">Existing brand guide (optional)</label>
      <textarea id="brand-guide" rows={8} placeholder="Paste your existing voice or style guide here." value={brand.guideText} onChange={(e) => set("guideText", e.target.value)} />

      {saved && <p className="notice notice--ok" role="status">Brand document saved.</p>}
      <div className="row">
        <button type="submit" className="primary">
          Save brand document
        </button>
      </div>
    </form>
  );
}
