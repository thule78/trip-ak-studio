import { useState, type FormEvent } from "react";

interface OverrideDialogProps {
  segmentText: string;
  onSave: (reason: string) => void;
  onCancel: () => void;
}

/** Records why a flagged segment is acceptable. A reason is required and is logged. */
export function OverrideDialog({ segmentText, onSave, onCancel }: OverrideDialogProps) {
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim()) onSave(reason.trim());
  };
  return (
    <div className="modal-backdrop">
      <form className="modal stack" role="dialog" aria-modal="true" aria-labelledby="override-title" onSubmit={submit}>
        <h2 id="override-title">Override this flag</h2>
        <blockquote>{segmentText}</blockquote>
        <label htmlFor="override-reason">Why is this claim correct? (required, saved with the content)</label>
        <textarea id="override-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        <div className="row">
          <button type="submit" className="primary" disabled={!reason.trim()}>
            Save override
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
