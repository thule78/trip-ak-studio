import { useEffect, useRef, useState } from "react";
import type { CostRange } from "../pipeline/estimate-cost";
import type { PipelineStage } from "../pipeline/run-pipeline";
import { formatDollars, MODEL_ID, PRICES_AS_OF } from "../llm/pricing";
import { LlmError } from "../llm/provider";

const STAGE_TEXT: Record<PipelineStage, string> = {
  writing: "Writing in your brand voice...",
  checking: "Checking every claim against the trip facts...",
  repairing: "Fixing unsupported claims...",
  rechecking: "Checking the fixes...",
  done: "Done.",
};

interface RunDialogProps<T> {
  title: string;
  estimate: () => Promise<CostRange>;
  run: (onProgress: (stage: PipelineStage) => void) => Promise<T>;
  onDone: (result: T) => void | Promise<void>;
  onClose: () => void;
}

type State =
  | { step: "estimating" }
  | { step: "confirm"; range: CostRange }
  | { step: "running"; stage: PipelineStage | null }
  | { step: "error"; message: string; canRetry: boolean };

function messageFor(error: unknown): string {
  if (error instanceof LlmError) return error.message;
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Shows the cost estimate, asks for confirmation, then runs with progress and readable errors. */
export function RunDialog<T>({ title, estimate, run, onDone, onClose }: RunDialogProps<T>) {
  const [state, setState] = useState<State>({ step: "estimating" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    estimate()
      .then((range) => setState({ step: "confirm", range }))
      .catch((error) => setState({ step: "error", message: messageFor(error), canRetry: false }));
  }, [estimate]);

  const go = async () => {
    setState({ step: "running", stage: null });
    try {
      const result = await run((stage) => setState({ step: "running", stage }));
      await onDone(result);
    } catch (error) {
      setState({ step: "error", message: messageFor(error), canRetry: true });
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="run-dialog-title">
        <h2 id="run-dialog-title">{title}</h2>

        {state.step === "estimating" && <p>Estimating the cost...</p>}

        {state.step === "confirm" && (
          <>
            <p data-testid="cost-estimate">
              Estimated cost: <strong>{formatDollars(state.range.low)}</strong> to <strong>{formatDollars(state.range.high)}</strong>
            </p>
            <p className="muted">
              Charged to your Anthropic key. One writing call and one fact-check call, plus one more of each if claims need fixing. Model{" "}
              {MODEL_ID}, prices as of {PRICES_AS_OF}.
            </p>
            <div className="row">
              <button type="button" className="primary" onClick={go}>
                Run
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
        )}

        {state.step === "running" && (
          <p role="status" aria-live="polite">
            {state.stage ? STAGE_TEXT[state.stage] : "Starting..."}
          </p>
        )}

        {state.step === "error" && (
          <>
            <p className="notice notice--error" role="alert">
              {state.message}
            </p>
            <div className="row">
              {state.canRetry && (
                <button type="button" className="primary" onClick={go}>
                  Try again
                </button>
              )}
              <button type="button" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
