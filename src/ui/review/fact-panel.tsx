import type { Fact } from "../../domain/facts";
import type { Segment } from "../../domain/content";
import type { Trip } from "../../domain/trip";

interface FactPanelProps {
  segment: Segment;
  facts: Map<string, Fact>;
  trips: Map<string, Trip>;
}

/** The facts a segment cites, each with its trip, field and a link to the source field. */
export function FactPanel({ segment, facts, trips }: FactPanelProps) {
  if (segment.factIds.length === 0) return <p className="muted">This segment cites no facts.</p>;
  return (
    <ul className="fact-list" aria-label="Cited facts">
      {segment.factIds.map((id) => {
        const fact = facts.get(id);
        if (!fact) {
          return (
            <li key={id} className="fact fact--missing">
              <code>{id}</code>: this fact no longer exists in the trip.
            </li>
          );
        }
        const trip = trips.get(fact.tripId);
        return (
          <li key={id} className="fact" data-testid="cited-fact">
            <div className="muted">
              {trip?.title ?? "Deleted trip"} · {fact.label}
            </div>
            <div>{fact.value}</div>
            {trip && <a href={`#/trips/${fact.tripId}?field=${encodeURIComponent(fact.field)}`}>Open in trip</a>}
          </li>
        );
      })}
    </ul>
  );
}
