import { useEffect, useState } from "react";
import { isStale, type ContentItem } from "../domain/content";
import type { Trip } from "../domain/trip";
import { deleteContent, listContent, listTrips } from "../storage/db";
import { PLATFORM_NAMES } from "../pipeline/prompts";

const KIND_TEXT: Record<ContentItem["kind"], string> = { "trip-rewrite": "Trip rewrite", blog: "Blog post", social: "Social post" };

export function ContentListPage() {
  const [items, setItems] = useState<ContentItem[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);

  const load = () => void Promise.all([listContent(), listTrips()]).then(([c, t]) => {
    setItems(c);
    setTrips(t);
  });
  useEffect(load, []);

  if (!items) return <p className="page">Loading...</p>;
  const tripsById = new Map(trips.map((t) => [t.id, t]));
  const revisions = Object.fromEntries(trips.map((t) => [t.id, t.revision]));

  const remove = async (item: ContentItem) => {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    await deleteContent(item.id);
    load();
  };

  return (
    <section className="page">
      <div className="row row--spread">
        <h1>Content</h1>
        <a className="button primary" href="#/content/new">
          Create content
        </a>
      </div>
      {items.length === 0 && <p className="muted">No content yet.</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Content</th>
            <th>Kind</th>
            <th>Trips</th>
            <th>Status</th>
            <th>
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id}>
              <td>
                <a href={`#/content/${c.id}`}>{c.title}</a>
                <div className="muted">{new Date(c.createdAt).toLocaleString()}</div>
              </td>
              <td>
                {KIND_TEXT[c.kind]}
                {c.platform ? ` · ${PLATFORM_NAMES[c.platform]}` : ""}
              </td>
              <td>{c.tripIds.map((id) => tripsById.get(id)?.title ?? "Deleted trip").join(", ")}</td>
              <td>
                <span className={`badge badge--${c.status}`}>{c.status}</span>{" "}
                {isStale(c, revisions) && <span className="badge badge--stale">Stale</span>}
              </td>
              <td>
                <button type="button" className="link-button" onClick={() => remove(c)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
