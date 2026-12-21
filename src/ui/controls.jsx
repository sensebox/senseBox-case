import { t } from "../i18n.js";
import { useState } from "react";
import { inserts } from "../model/inserts.js";
import { metricScrews } from "../model/threads.js";
import { Box, Download } from "lucide-react";
import { caseDimensions } from "../model/dimensions.js";

// Shared form controls. Every button, toggle, select and number input in the UI
// is built from these, so their markup and accessibility live in one place.

/** A button with an optional leading icon. `type` defaults to "button". */
export function Button({ icon: Icon, iconSize = 15, type = "button", children, ...props }) {
  return (
    <button type={type} {...props}>
      {Icon && <Icon size={iconSize} />}
      {children}
    </button>
  );
}

/** A square button showing only an icon; `label` is its tooltip and accessible name. */
export function IconButton({ icon: Icon, label, size = 16, className, title, ...props }) {
  return (
    <button
      type="button"
      className={className ? `icon-button ${className}` : "icon-button"}
      title={title ?? label}
      aria-label={label}
      {...props}
    >
      <Icon size={size} />
    </button>
  );
}

/** A labelled checkbox. `onChange` receives the new checked state. */
export function Toggle({ checked, onChange, children, ...props }) {
  return (
    <label className="toggle" {...props}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/** A labelled `<select>`. `onChange` receives the selected value as a string. */
export function SelectField({ label, value, onChange, children, ...props }) {
  return (
    <label className="select-label">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
        {children}
      </select>
    </label>
  );
}

/**
 * A row of mutually exclusive buttons. `options` are `[value, label, icon?]`;
 * labels are translated. Each button carries `data-value` for styling and tests.
 */
export function Segmented({ label, value, options, onChange, iconSize = 15 }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([option, text, Icon]) => (
        <button
          key={option}
          type="button"
          role="radio"
          data-value={option}
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          {Icon && <Icon size={iconSize} />}
          {t(text)}
        </button>
      ))}
    </div>
  );
}

// Keep the editable string separate from the numeric model so intermediate
// values (empty, a decimal point, or a value below min) aren't overwritten.
export function NumberField({ value, onValueChange, min, max, ...props }) {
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

/** `<option>`s for heat-set inserts followed by printed metric threads. */
export function InsertOptions({ showSize = false }) {
  return (
    <>
      {inserts.map((insert) => (
        <option key={insert.id} value={insert.id}>
          {showSize ? `${t(insert.name)} · Ø ${insert.d3} × ${insert.length} mm` : t(insert.name)}
        </option>
      ))}
      {metricScrews.map((s) => (
        <option key={s.id} value={"thread:" + s.id}>
          {t("Printed thread · ")}
          {s.name} × {s.pitch}
        </option>
      ))}
    </>
  );
}

/** Large download button with an icon, a title and a file description. */
export function DownloadCard({ title, detail, onClick, disabled, icon: Icon = Box }) {
  return (
    <button type="button" className="download-card" disabled={disabled} onClick={onClick}>
      <span className="export-icon">
        <Icon size={20} />
      </span>
      <span className="download-text">
        <strong>{title}</strong>
        <span>{detail}</span>
      </span>
      <Download size={18} />
    </button>
  );
}

/** Translate a part name unless the user typed it (level plates). */
export const partName = (id, name) => (id.startsWith("level-") ? name : t(name));

const format = (d) =>
  ["width", "depth", "height"].map((axis) => Number(d[axis].toFixed(2))).join(" × ");

/** Outer and inner W × D × H, highlighting the reference being edited. */
export function CaseDimensionSummary({ p, mode = "outer" }) {
  const dimensions = caseDimensions(p);
  return (
    <dl
      className="case-dimension-summary"
      aria-label={t("Case dimensions")}
      title={t(
        "Interior measured between wall faces; corners and fittings reduce usable space locally.",
      )}
    >
      {["outer", "inner"].map((type) => (
        <div key={type} className={mode === type ? "is-editing" : ""}>
          <dt>
            {t(type === "outer" ? "Outer dimensions" : "Inner dimensions")}{" "}
            <small>{t("W × D × H")}</small>
          </dt>
          <dd>
            {format(dimensions[type])} <small>mm</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}
