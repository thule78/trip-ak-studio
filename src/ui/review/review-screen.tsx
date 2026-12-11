import { useCallback, useEffect, useMemo, useState } from "react";
import { isStale, plainText, type ContentItem, type Segment } from "../../domain/content";
import { buildFacts, factsById } from "../../domain/facts";
import type { Brand } from "../../domain/brand";
import type { Trip } from "../../domain/trip";
import { getBrand, getContent, getTrip, saveContent } from "../../storage/db";
import { addOverride, canCopy, canFinalise, deleteSegment, finalise } from "../../pipeline/finalise";
import { estimateFor, generateContent, reverifySegment, type GenerateRequest } from "../../pipeline/content-service";
import { overLimit, PLATFORM_LIMITS, shortenedLimit } from "../../pipeline/platform-limits";
import { actualCost } from "../../pipeline/estimate-cost";
import { formatDollars } from "../../llm/pricing";
import { LlmError } from "../../llm/provider";
import { useProvider } from "../use-provider";
import { RunDialog } from "../run-dialog";
import { FactPanel } from "./fact-panel";
import { OverrideDialog } from "./override-dialog";
import { SegmentView, segmentState } from "./segment-view";

const STATUS_TEXT: Record<ContentItem["status"], string> = {
  "needs-review": "Needs review",
  verified: "Verified",
  final: "Final",
};

function paragraphs(segments: Segment[]): Segment[][] {
  const out: Segment[][] = [];
  for (const s of segments) {
    if (s.newParagraph || out.length === 0) out.push([]);
    out[out.length - 1]!.push(s);
  }
  return out;
}

export function ReviewScreen({ contentId }: { contentId: string }) {
  const provider = useProvider();
  const [item, setItem] = useState<ContentItem | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [trips, setTrips] = useState<Map<string, Trip>>(new Map());
  const [brand, setBrand] = useState<Brand | undefined>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editText, setEditText] = useState<string | null>(null);
  const [overriding, setOverriding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [rerun, setRerun] = useState<"regenerate" | "shorten" | null>(null);

  useEffect(() => {
    void (async () => {
      const found = await getContent(contentId);
      if (!found) {
        setNotFound(true);
        return;
      }
      const loaded = await Promise.all(found.tripIds.map((id) => getTrip(id)));
      setTrips(new Map(loaded.filter((t): t is Trip => t !== undefined).map((t) => [t.id, t])));
      setBrand(await getBrand());
      setItem(found);
    })();
  }, [contentId]);

  const facts = useMemo(() => factsById([...trips.values()].flatMap(buildFacts)), [trips]);

  const update = useCallback(async (next: ContentItem) => {
    await saveContent(next);
    setItem(next);
  }, []);

  if (notFound) return <p className="page">This content no longer exists.</p>;
  if (!item) return <p className="page">Loading...</p>;

  const overridden = new Set(item.overrides.map((o) => o.segmentId));
  const selected = item.segments.find((s) => s.id === selectedId) ?? null;
  const selectedVerdict = selected ? item.verdicts[selected.id] : undefined;
  const selectedState = selected ? segmentState(selectedVerdict, overridden.has(selected.id)) : null;
  const revisions = Object.fromEntries([...trips.values()].map((t) => [t.id, t.revision]));
  const stale = isStale(item, revisions);
  const missingTrips = item.tripIds.filter((id) => !trips.has(id));
  const finalCheck = canFinalise(item, revisions);
  const copyable = canCopy(item, revisions);
  const text = plainText(item.segments);
  const limit = item.kind === "social" && item.platform ? overLimit(text, PLATFORM_LIMITS[item.platform]) : null;
  const flaggedCount = item.segments.filter((s) => segmentState(item.verdicts[s.id], overridden.has(s.id)) === "flagged").length;

  const request = (charLimit?: number): GenerateRequest => ({
    kind: item.kind,
    ...(item.platform ? { platform: item.platform } : {}),
    trips: item.tripIds.map((id) => trips.get(id)).filter((t): t is Trip => t !== undefined),
    brand,
    options: charLimit ? { ...item.options, charLimit } : item.options,
  });
  const rerunRequest = rerun === "shorten" && limit ? request(shortenedLimit(item.options.charLimit ?? limit.limit, limit.count)) : request();

  const saveEdit = async () => {
    if (!selected || editText === null || !provider) return;
    if (!editText.trim()) {
      setMessage({ tone: "error", text: "The text is empty. Use Delete to remove a segment." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await update(await reverifySegment(provider, item, selected.id, editText, [...trips.values()], brand));
      setEditText(null);
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof LlmError ? error.message : (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  /** Runs a local change and shows any storage or validation error instead of failing silently. */
  const attempt = async (change: () => Promise<void>) => {
    try {
      await change();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    }
  };

  const remove = () =>
    attempt(async () => {
      if (!selected) return;
      await update(deleteSegment(item, selected.id));
      setSelectedId(null);
      setEditText(null);
    });

  const saveOverride = (reason: string) =>
    attempt(async () => {
      if (!selected) return;
      await update(addOverride(item, selected.id, reason));
      setOverriding(false);
    });

  const markFinal = async () => {
    try {
      await update(finalise(item, revisions));
      setMessage({ tone: "ok", text: "Marked final." });
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ tone: "ok", text: "Copied to the clipboard." });
    } catch {
      setMessage({ tone: "error", text: "The browser blocked clipboard access. Select the text and copy it instead." });
    }
  };

  return (
    <section className="page review">
      <div className="row row--spread">
        <h1>{item.title}</h1>
        <span className={`badge badge--${item.status}`} data-testid="content-status">
          {STATUS_TEXT[item.status]}
          {item.status === "final" && stale ? " (stale)" : ""}
        </span>
      </div>

      {stale && (
        <div className="notice notice--warn row row--spread">
          <span>{missingTrips.length > 0 ? "A source trip was deleted after this was written." : "A source trip changed after this was written."}</span>
          {missingTrips.length === 0 && (
            <button type="button" onClick={() => setRerun("regenerate")} disabled={!provider || busy}>
              Regenerate
            </button>
          )}
        </div>
      )}

      {limit?.over && (
        <div className="notice notice--warn row row--spread" data-testid="limit-warning">
          <span>
            {limit.count} characters: over the {limit.limit}-character limit.
          </span>
          <button type="button" onClick={() => setRerun("shorten")} disabled={!provider || busy}>
            Shorten
          </button>
        </div>
      )}
      {limit && !limit.over && (
        <p className="muted">
          {limit.count} / {limit.limit} characters
        </p>
      )}

      <p className="muted">
        {flaggedCount > 0 ? `${flaggedCount} flagged ${flaggedCount === 1 ? "segment needs" : "segments need"} review. ` : ""}
        Select any segment to see the trip facts it relies on.
      </p>

      <div className="review__layout">
        <article className="review__text" aria-label="Content">
          {paragraphs(item.segments).map((para, i) => (
            <p key={i}>
              {para.map((s) => (
                <SegmentView
                  key={s.id}
                  segment={s}
                  state={segmentState(item.verdicts[s.id], overridden.has(s.id))}
                  selected={s.id === selectedId}
                  disabled={busy}
                  onSelect={() => {
                    setSelectedId(s.id);
                    setEditText(null);
                    setMessage(null);
                  }}
                />
              ))}
            </p>
          ))}
        </article>

        <aside className="review__panel" aria-label="Segment details">
          {!selected && <p className="muted">No segment selected.</p>}
          {selected && (
            <div className="stack">
              <h2>Segment</h2>
              <p className={`state-label state-label--${selectedState}`}>
                {selectedState === "supported" && "Supported by the trip facts."}
                {selectedState === "flagged" && "Flagged: not supported by the trip facts."}
                {selectedState === "overridden" && "Flagged, overridden by you."}
              </p>
              {selectedVerdict && selectedVerdict.reasons.length > 0 && (
                <ul className="reasons">
                  {selectedVerdict.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              {overridden.has(selected.id) && (
                <p className="muted">Override reason: {item.overrides.find((o) => o.segmentId === selected.id)?.reason}</p>
              )}
              <h3>Cited facts</h3>
              <FactPanel segment={selected} facts={facts} trips={trips} />

              {item.status !== "final" && editText === null && (
                <div className="row">
                  <button type="button" onClick={() => setEditText(selected.text)} disabled={!provider}>
                    Edit
                  </button>
                  <button type="button" onClick={remove} disabled={busy}>
                    Delete
                  </button>
                  {selectedState === "flagged" && (
                    <button type="button" onClick={() => setOverriding(true)} disabled={busy}>
                      Override
                    </button>
                  )}
                </div>
              )}
              {item.status === "final" && editText === null && (
                <button type="button" onClick={() => setEditText(selected.text)} disabled={!provider}>
                  Edit (reopens review)
                </button>
              )}
              {editText !== null && (
                <div className="stack">
                  <label htmlFor="segment-edit">Edit text (checked again when saved)</label>
                  <textarea id="segment-edit" rows={4} value={editText} onChange={(e) => setEditText(e.target.value)} />
                  <div className="row">
                    <button type="button" className="primary" onClick={saveEdit} disabled={busy}>
                      {busy ? "Checking..." : "Save and check"}
                    </button>
                    <button type="button" onClick={() => setEditText(null)} disabled={busy}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              {!provider && <p className="muted">Add your API key in Settings to edit and re-check text.</p>}
            </div>
          )}
        </aside>
      </div>

      {message && (
        <p role="status" className={message.tone === "ok" ? "notice notice--ok" : "notice notice--error"}>
          {message.text}
        </p>
      )}

      <div className="row review__actions">
        <span title={finalCheck.ok ? "Mark this content as final." : finalCheck.reason}>
          <button type="button" className="primary" onClick={markFinal} disabled={!finalCheck.ok || busy}>
            Mark final
          </button>
        </span>
        {!finalCheck.ok && item.status !== "final" && <span className="muted" data-testid="final-blocked">{finalCheck.reason}</span>}
        <button
          type="button"
          onClick={copy}
          disabled={!copyable}
          title={copyable ? "Copy plain text" : stale ? "Regenerate from the current trip first" : "Mark final first"}
        >
          Copy text
        </button>
        <span className="muted">Cost so far: {formatDollars(actualCost(item.usage))}</span>
      </div>

      {overriding && selected && <OverrideDialog segmentText={selected.text} onSave={saveOverride} onCancel={() => setOverriding(false)} />}

      {rerun && provider && (
        <RunDialog
          title={rerun === "shorten" ? "Shorten this post" : "Regenerate from the current trip"}
          estimate={() => estimateFor(provider, rerunRequest)}
          run={(onProgress) => generateContent(provider, rerunRequest, onProgress, item)}
          onDone={async (next) => {
            await update(next);
            setRerun(null);
            setSelectedId(null);
          }}
          onClose={() => setRerun(null)}
        />
      )}
    </section>
  );
}
