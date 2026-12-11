import type { Segment, Verdict } from "../../domain/content";

export type SegmentState = "supported" | "flagged" | "overridden";

export function segmentState(verdict: Verdict | undefined, overridden: boolean): SegmentState {
  if (verdict?.status === "supported") return "supported";
  return overridden ? "overridden" : "flagged";
}

const STATE_LABEL: Record<SegmentState, string> = {
  supported: "supported",
  flagged: "flagged: needs review",
  overridden: "flagged, overridden",
};

interface SegmentViewProps {
  segment: Segment;
  state: SegmentState;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** One segment of model text, rendered as a text node only. */
export function SegmentView({ segment, state, selected, disabled, onSelect }: SegmentViewProps) {
  return (
    <button
      type="button"
      className={`segment segment--${state}${selected ? " segment--selected" : ""}`}
      data-testid="segment"
      data-state={state}
      aria-pressed={selected}
      disabled={disabled}
      aria-label={`${segment.text} (${STATE_LABEL[state]})`}
      onClick={onSelect}
    >
      {segment.text}
    </button>
  );
}
