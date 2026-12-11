import { useEffect, useState, type FormEvent } from "react";
import { emptyTrip, tripErrors, type ItineraryDay, type Trip } from "../domain/trip";
import { fieldAnchor } from "../domain/facts";
import { deleteTrip, getTrip, saveTrip } from "../storage/db";
import { ListEditor } from "./list-editor";
import { navigate } from "./use-hash-route";

interface TripFormProps {
  tripId: string | null;
  /** Field path to scroll to and highlight, e.g. "inclusions#2" (from a citation link). */
  focusField: string | null;
}

export function TripForm({ tripId, focusField }: TripFormProps) {
  const [trip, setTrip] = useState<Trip | null>(tripId ? null : emptyTrip());
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    void getTrip(tripId).then((t) => (t ? setTrip(t) : setNotFound(true)));
  }, [tripId]);

  useEffect(() => {
    if (!trip || !focusField) return;
    const el = document.getElementById(fieldAnchor(focusField));
    if (!el) return;
    el.scrollIntoView?.({ block: "center" });
    el.focus();
    el.classList.add("highlight");
    const timer = window.setTimeout(() => el.classList.remove("highlight"), 2500);
    return () => window.clearTimeout(timer);
    // Run once the trip has loaded; re-running on every edit would steal focus.
  }, [trip !== null, focusField]);

  if (notFound) return <p className="page">This trip no longer exists.</p>;
  if (!trip) return <p className="page">Loading...</p>;

  const set = <K extends keyof Trip>(key: K, value: Trip[K]) => {
    setSaved(false);
    setTrip({ ...trip, [key]: value });
  };
  const setDay = (i: number, patch: Partial<ItineraryDay>) =>
    set("itinerary", trip.itinerary.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  const listErrors = (prefix: string) => {
    const out: Record<number, string> = {};
    for (const [key, message] of Object.entries(errors)) {
      const m = new RegExp(`^${prefix}\\.(\\d+)$`).exec(key);
      if (m) out[Number(m[1])] = message;
    }
    return out;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = tripErrors(trip);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const stored = await saveTrip(trip);
    setTrip(stored);
    setSaved(true);
    if (!tripId) navigate(`/trips/${stored.id}`);
  };

  const remove = async () => {
    if (!tripId || !window.confirm(`Delete "${trip.title}"? Content made from it stays but will be marked stale.`)) return;
    await deleteTrip(tripId);
    navigate("/trips");
  };

  const err = (key: string) => errors[key] && <span className="field-error">{errors[key]}</span>;

  return (
    <form className="page stack" onSubmit={submit} noValidate>
      <h1>{tripId ? "Edit trip" : "New trip"}</h1>
      <p className="muted">This Trip Sheet is the only source of facts the writer may use.</p>

      <label htmlFor="field-title">Title</label>
      <input id="field-title" value={trip.title} onChange={(e) => set("title", e.target.value)} />
      {err("title")}

      <ListEditor
        label="Destination"
        idPrefix="field-destinations"
        items={trip.destinations}
        onChange={(v) => set("destinations", v)}
        addLabel="Add destination"
        errors={listErrors("destinations")}
      />
      {err("destinations")}

      <div className="grid-3">
        <div className="stack">
          <label htmlFor="field-startDate">Start date</label>
          <input id="field-startDate" type="date" value={trip.startDate} onChange={(e) => set("startDate", e.target.value)} />
          {err("startDate")}
        </div>
        <div className="stack">
          <label htmlFor="field-endDate">End date</label>
          <input id="field-endDate" type="date" value={trip.endDate} onChange={(e) => set("endDate", e.target.value)} />
          {err("endDate")}
        </div>
        <div className="stack">
          <label htmlFor="field-duration">Duration (days)</label>
          <input
            id="field-duration"
            type="number"
            min={1}
            value={trip.durationDays ?? ""}
            onChange={(e) => set("durationDays", e.target.value === "" ? null : Number(e.target.value))}
          />
          {err("durationDays")}
        </div>
      </div>

      <div className="grid-3">
        <div className="stack">
          <label htmlFor="field-price">Price</label>
          <input
            id="field-price"
            type="number"
            min={0}
            step="0.01"
            value={trip.price.amount || ""}
            onChange={(e) => set("price", { ...trip.price, amount: Number(e.target.value) || 0 })}
          />
          {err("price.amount")}
        </div>
        <div className="stack">
          <label htmlFor="field-price-currency">Currency</label>
          <input
            id="field-price-currency"
            maxLength={3}
            value={trip.price.currency}
            onChange={(e) => set("price", { ...trip.price, currency: e.target.value.toUpperCase() })}
          />
          {err("price.currency")}
        </div>
        <div className="stack">
          <label htmlFor="field-price-basis">Price basis</label>
          <input
            id="field-price-basis"
            placeholder="per person twin share"
            value={trip.price.basis}
            onChange={(e) => set("price", { ...trip.price, basis: e.target.value })}
          />
        </div>
      </div>

      <ListEditor label="Inclusion" idPrefix="field-inclusions" items={trip.inclusions} onChange={(v) => set("inclusions", v)} addLabel="Add inclusion" errors={listErrors("inclusions")} />
      <ListEditor label="Exclusion" idPrefix="field-exclusions" items={trip.exclusions} onChange={(v) => set("exclusions", v)} addLabel="Add exclusion" errors={listErrors("exclusions")} />

      <fieldset className="list-editor">
        <legend>Itinerary</legend>
        {trip.itinerary.length === 0 && <p className="muted">No days yet.</p>}
        {trip.itinerary.map((day, i) => (
          <div className="itinerary-day stack" key={i}>
            <strong>Day {i + 1}</strong>
            <label htmlFor={`field-day-${i + 1}-title`}>Day {i + 1} title</label>
            <input id={`field-day-${i + 1}-title`} value={day.title} onChange={(e) => setDay(i, { title: e.target.value })} />
            <label htmlFor={`field-day-${i + 1}-description`}>Day {i + 1} description</label>
            <textarea id={`field-day-${i + 1}-description`} rows={3} value={day.description} onChange={(e) => setDay(i, { description: e.target.value })} />
            <button type="button" className="link-button" onClick={() => set("itinerary", trip.itinerary.filter((_, j) => j !== i))}>
              Remove day {i + 1}
            </button>
          </div>
        ))}
        <button type="button" onClick={() => set("itinerary", [...trip.itinerary, { title: "", description: "" }])}>
          Add day
        </button>
      </fieldset>

      <label htmlFor="field-accommodation">Accommodation</label>
      <input id="field-accommodation" value={trip.accommodation} onChange={(e) => set("accommodation", e.target.value)} />

      <label htmlFor="field-groupSize">Group size</label>
      <input id="field-groupSize" placeholder="Maximum 12 travellers" value={trip.groupSize} onChange={(e) => set("groupSize", e.target.value)} />

      <label htmlFor="field-notes">Notes</label>
      <textarea id="field-notes" rows={5} value={trip.notes} onChange={(e) => set("notes", e.target.value)} />
      <p className="muted">Each sentence of the notes becomes its own fact.</p>

      {Object.keys(errors).length > 0 && <p className="notice notice--error">Fix the highlighted fields, then save again.</p>}
      {saved && <p className="notice notice--ok" role="status">Trip saved.</p>}

      <div className="row">
        <button type="submit" className="primary">
          Save trip
        </button>
        {tripId && (
          <>
            <a className="button" href={`#/trips/${tripId}/rewrite`}>
              Rewrite in our voice
            </a>
            <button type="button" className="danger" onClick={remove}>
              Delete trip
            </button>
          </>
        )}
      </div>
    </form>
  );
}
