import { useEffect, useState } from "react";
import type { Trip } from "../domain/trip";
import type { Brand } from "../domain/brand";
import { isStale, type ContentItem } from "../domain/content";
import { getBrand, getTrip, listContent, saveContent } from "../storage/db";
import { estimateFor, generateContent, type GenerateRequest } from "../pipeline/content-service";
import { formatAmount } from "../domain/facts";
import { useProvider } from "./use-provider";
import { RunDialog } from "./run-dialog";
import { navigate } from "./use-hash-route";

export function TripRewritePage({ tripId }: { tripId: string }) {
  const provider = useProvider();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [brand, setBrand] = useState<Brand | undefined>();
  const [rewrites, setRewrites] = useState<ContentItem[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    void (async () => {
      const t = await getTrip(tripId);
      if (!t) return setNotFound(true);
      setTrip(t);
      setBrand(await getBrand());
      setRewrites((await listContent()).filter((c) => c.kind === "trip-rewrite" && c.tripIds.includes(tripId)));
    })();
  }, [tripId]);

  if (notFound) return <p className="page">This trip no longer exists.</p>;
  if (!trip) return <p className="page">Loading...</p>;

  const request: GenerateRequest = { kind: "trip-rewrite", trips: [trip], brand, options: {} };

  return (
    <section className="page stack">
      <h1>Rewrite in our voice</h1>
      <div className="card">
        <strong>{trip.title}</strong>
        <p className="muted">
          {trip.destinations.join(", ")} · {trip.price.currency} {formatAmount(trip.price.amount)} {trip.price.basis}
        </p>
        <a href={`#/trips/${trip.id}`}>Edit trip</a>
      </div>
      {!brand && <p className="notice notice--warn">No brand document yet. The writer will use a neutral voice. <a href="#/brand">Add one</a>.</p>}
      {provider ? (
        <div className="row">
          <button type="button" className="primary" onClick={() => setRunning(true)}>
            Rewrite in our voice
          </button>
        </div>
      ) : (
        <p className="notice notice--warn">
          Add your Anthropic API key in <a href="#/settings">Settings</a> first.
        </p>
      )}

      <h2>Earlier rewrites</h2>
      {rewrites.length === 0 && <p className="muted">None yet.</p>}
      <ul className="card-list">
        {rewrites.map((c) => (
          <li key={c.id} className="card row row--spread">
            <a href={`#/content/${c.id}`}>{new Date(c.createdAt).toLocaleString()}</a>
            <span className="row">
              {isStale(c, { [trip.id]: trip.revision }) && <span className="badge badge--stale">Stale</span>}
              <span className={`badge badge--${c.status}`}>{c.status}</span>
            </span>
          </li>
        ))}
      </ul>

      {running && provider && (
        <RunDialog
          title={`Rewrite "${trip.title}"`}
          estimate={() => estimateFor(provider, request)}
          run={(onProgress) => generateContent(provider, request, onProgress)}
          onDone={async (item) => {
            await saveContent(item);
            navigate(`/content/${item.id}`);
          }}
          onClose={() => setRunning(false)}
        />
      )}
    </section>
  );
}
