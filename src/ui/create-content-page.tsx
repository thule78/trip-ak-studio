import { useEffect, useState, type FormEvent } from "react";
import type { Trip } from "../domain/trip";
import type { Brand } from "../domain/brand";
import type { Platform } from "../domain/content";
import { getBrand, listTrips, saveContent } from "../storage/db";
import { DEFAULT_BLOG_WORDS, estimateFor, generateContent, type GenerateRequest } from "../pipeline/content-service";
import { PLATFORM_LIMITS } from "../pipeline/platform-limits";
import { PLATFORM_NAMES } from "../pipeline/prompts";
import { useProvider } from "./use-provider";
import { RunDialog } from "./run-dialog";
import { navigate } from "./use-hash-route";

type Format = "blog" | Platform;
const FORMATS: Format[] = ["blog", "instagram", "facebook", "linkedin", "x"];

export function CreateContentPage() {
  const provider = useProvider();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [brand, setBrand] = useState<Brand | undefined>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [format, setFormat] = useState<Format>("blog");
  const [angle, setAngle] = useState("");
  const [targetWords, setTargetWords] = useState(DEFAULT_BLOG_WORDS);
  const [request, setRequest] = useState<GenerateRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([listTrips(), getBrand()]).then(([t, b]) => {
      setTrips(t);
      setBrand(b);
    });
  }, []);

  if (!trips) return <p className="page">Loading...</p>;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const chosen = trips.filter((t) => selected.has(t.id));
    if (chosen.length === 0) return setError("Pick at least one trip.");
    setError(null);
    const options = { ...(angle.trim() ? { angle: angle.trim() } : {}) };
    setRequest(
      format === "blog"
        ? { kind: "blog", trips: chosen, brand, options: { ...options, targetWords } }
        : { kind: "social", platform: format, trips: chosen, brand, options },
    );
  };

  return (
    <form className="page stack" onSubmit={submit}>
      <h1>Create content</h1>
      <p className="muted">Every claim will cite the trip and field it came from.</p>

      <fieldset className="stack">
        <legend>Trips</legend>
        {trips.length === 0 && (
          <p className="muted">
            No trips yet. <a href="#/trips/new">Add one</a>.
          </p>
        )}
        {trips.map((t) => (
          <label key={t.id} className="checkbox">
            <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
            {t.title}
          </label>
        ))}
      </fieldset>

      <fieldset className="stack">
        <legend>Format</legend>
        {FORMATS.map((f) => (
          <label key={f} className="checkbox">
            <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} />
            {f === "blog" ? "Blog post" : `${PLATFORM_NAMES[f]} post (up to ${PLATFORM_LIMITS[f].toLocaleString()} characters)`}
          </label>
        ))}
      </fieldset>

      <label htmlFor="content-angle">Angle or topic (optional)</label>
      <textarea
        id="content-angle"
        rows={2}
        placeholder="For example: slow travel for first-time visitors to Japan"
        value={angle}
        onChange={(e) => setAngle(e.target.value)}
      />
      <p className="muted">The angle guides emphasis only. It is never used as a source of facts.</p>

      {format === "blog" && (
        <>
          <label htmlFor="content-length">Target length (words)</label>
          <input id="content-length" type="number" min={100} max={3000} step={50} value={targetWords} onChange={(e) => setTargetWords(Number(e.target.value) || DEFAULT_BLOG_WORDS)} />
        </>
      )}

      {error && <p className="notice notice--error">{error}</p>}
      {provider ? (
        <div className="row">
          <button type="submit" className="primary">
            Create
          </button>
        </div>
      ) : (
        <p className="notice notice--warn">
          Add your Anthropic API key in <a href="#/settings">Settings</a> first.
        </p>
      )}

      {request && provider && (
        <RunDialog
          title="Create content"
          estimate={() => estimateFor(provider, request)}
          run={(onProgress) => generateContent(provider, request, onProgress)}
          onDone={async (item) => {
            await saveContent(item);
            navigate(`/content/${item.id}`);
          }}
          onClose={() => setRequest(null)}
        />
      )}
    </form>
  );
}
