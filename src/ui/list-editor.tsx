interface ListEditorProps {
  label: string;
  /** Prefix for input ids; item n (1-based) gets `${idPrefix}-${n}`. */
  idPrefix: string;
  items: string[];
  onChange: (items: string[]) => void;
  addLabel: string;
  multiline?: boolean;
  errors?: Record<number, string>;
}

/** Editable list of text items with add and remove buttons. */
export function ListEditor({ label, idPrefix, items, onChange, addLabel, multiline, errors = {} }: ListEditorProps) {
  const update = (i: number, value: string) => onChange(items.map((item, j) => (j === i ? value : item)));
  return (
    <fieldset className="list-editor">
      <legend>{label}</legend>
      {items.length === 0 && <p className="muted">None yet.</p>}
      {items.map((item, i) => {
        const id = `${idPrefix}-${i + 1}`;
        const itemLabel = `${label} ${i + 1}`;
        return (
          <div className="list-editor__row" key={i}>
            {multiline ? (
              <textarea id={id} aria-label={itemLabel} value={item} rows={2} onChange={(e) => update(i, e.target.value)} />
            ) : (
              <input id={id} aria-label={itemLabel} value={item} onChange={(e) => update(i, e.target.value)} />
            )}
            <button type="button" className="link-button" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove ${itemLabel}`}>
              Remove
            </button>
            {errors[i] && <span className="field-error">{errors[i]}</span>}
          </div>
        );
      })}
      <button type="button" onClick={() => onChange([...items, ""])}>
        {addLabel}
      </button>
    </fieldset>
  );
}
