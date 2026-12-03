import { t } from "./i18n";
import React, { useState } from "react";

// Keep the editable string separate from the numeric model so intermediate
// values (empty, a decimal point, or a value below min) aren't overwritten.
export default function NumberField({ value, onValueChange, min, max, ...props }) {
  const [draft, setDraft] = useState(null);
  const lower = min === undefined ? -Infinity : Number(min),
    upper = max === undefined ? Infinity : Number(max);
  function commit() {
    if (draft !== null && draft.trim() !== "" && Number.isFinite(Number(draft)))
      onValueChange(Math.min(upper, Math.max(lower, Number(draft))));
    setDraft(null);
  }
  return (
    <input
      {...props}
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onFocus={() => setDraft(String(value ?? ""))}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        const next = Number(text);
        if (text.trim() !== "" && Number.isFinite(next) && next >= lower && next <= upper)
          onValueChange(next);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

/** Labelled number input with a unit suffix, the standard settings row. */
export function MeasureField({ label, unit = "mm", className = "field", ...props }) {
  return (
    <label className={className}>
      <span>{t(label)}</span>
      <div>
        <NumberField {...props} />
        <span>{t(unit)}</span>
      </div>
    </label>
  );
}
