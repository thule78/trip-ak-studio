import { useEffect, useState } from "react";
import type { Trip } from "../domain/trip";
import { isStale, type ContentItem } from "../domain/content";
import { listContent, listTrips } from "../storage/db";
import { formatAmount } from "../domain/facts";

export function TripList() {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [content, setContent] = useState<ContentItem[]>([]);

  useEffect(() => {
    void Promise.all([listTrips(), listContent()]).then(([t, c]) => {
      setTrips(t);
      setContent(c);
    });
  }, []);

  if (!trips) return <p className="page">Loading...</p>;
  const revisions = Object.fromEntries(trips.map((t) => [t.id, t.revision]));

  return (
    <section className="page">
      <div className="row row--spread">
        <h1>Trips</h1>
        <a className="button primary" href="#/trips/new">
          New trip
        </a>
      </div>
      {trips.length === 0 && <p className="muted">No trips yet. Add your first Trip Sheet to get started.</p>}
      <ul className="card-list">
        {trips.map((trip) => {
          const made = content.filter((c) => c.tripIds.includes(trip.id));
          const stale = made.filter((c) => isStale(c, revisions)).length;
          return (
            <li key={trip.id} className="card">
              <div className="row row--spread">
                <a href={`#/trips/${trip.id}`}>
                  <strong>{trip.title}</strong>
                </a>
                {stale > 0 && (
                  <span className="badge badge--stale" title="The trip changed after this content was written.">
                    {stale} stale content
                  </span>
                )}
              </div>
              <p className="muted">
                {trip.destinations.join(", ")} · {trip.price.currency} {formatAmount(trip.price.amount)} · {made.length} content items
              </p>
              <div className="row">
                <a href={`#/trips/${trip.id}`}>Edit</a>
                <a href={`#/trips/${trip.id}/rewrite`}>Rewrite in our voice</a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
