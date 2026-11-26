import { t } from "./i18n";
import { MeasureField } from "./NumberField";
import React, { useMemo } from "react";
import { Download } from "lucide-react";
import { download } from "./download";
import { materialLayout, sheetMarkup, sheetSizes, sheetSVG } from "./material";

const area = (value) => (value / 1e6).toFixed(4);
export default function MaterialExport({ p, disabled, material, setMaterial }) {
  const layout = useMemo(() => materialLayout(p, material), [p, material]);
  const update = (key, value) => setMaterial((m) => ({ ...m, [key]: value }));
  return (
    <section className="material-export" aria-labelledby="material-heading">
      <h2 id="material-heading">{t("Material & SVG sheets")}</h2>
      <div className="material-controls">
        <label className="select-label">
          {t("Sheet size")}
          <select
            value={material.size}
            onChange={(e) => {
              const size = e.target.value,
                dimensions = sheetSizes[size];
              setMaterial((m) => ({
                ...m,
                size,
                ...(dimensions ? { width: dimensions[0], height: dimensions[1] } : {}),
              }));
            }}
          >
            {Object.entries(sheetSizes).map(([name, [w, h]]) => (
              <option key={name} value={name}>
                {name} · {w} × {h} mm
              </option>
            ))}
            <option value="custom">{t("Custom")}</option>
          </select>
        </label>
        {material.size === "custom" &&
          [
            ["width", "Sheet width"],
            ["height", "Sheet height"],
          ].map(([key, label]) => (
            <MeasureField
              key={key}
              label={label}
              min="1"
              step="1"
              value={material[key]}
              onValueChange={(value) => update(key, value)}
            />
          ))}
        <MeasureField
          label="Edge margin"
          min="0"
          step="0.5"
          value={material.margin}
          onValueChange={(value) => update("margin", value)}
        />
        <label className="toggle">
          <input
            type="checkbox"
            checked={material.rotate}
            onChange={(e) => update("rotate", e.target.checked)}
          />
          {t(" Allow 90° rotation")}
        </label>
      </div>
      <p className="hint">
        {t("Parts use ")}
        {p.gap}
        {t(
          " mm spacing (adjust in Review & export), with kerf included. Disable rotation for directional material. Sheets are separated by thickness.",
        )}
      </p>
      {layout.errors.length > 0 ? (
        <div className="errors" role="alert">
          {layout.errors.map((error) => (
            <p key={error}>{t(error)}</p>
          ))}
          <p>
            {t(
              "Choose a larger sheet or reduce the case dimensions. Sheet exports are disabled until every part fits.",
            )}
          </p>
        </div>
      ) : (
        <>
          <p className="material-total">
            <strong>
              {layout.sheetCount}
              {t(" sheets needed · ")}
              {area(layout.stockArea)}
              {t(" m² of stock")}
            </strong>
          </p>
          {layout.groups.map((group) => (
            <p key={group.thickness}>
              {group.thickness}
              {t(" mm material: ")}
              {group.sheets.length} × {material.width} × {material.height}
              {t(" mm = ")}
              {area(group.stockArea)}
              {t(" m². Part bounding area: ")}
              {area(group.boundsArea)}
              {t(" m² (")}
              {group.utilization.toFixed(1)}
              {t("% of stock).")}
            </p>
          ))}
        </>
      )}
      <p className="hint">
        {t(
          "Estimate from rectangular packing, not a guaranteed minimum. Bounding area includes kerf and excludes spacing; holes and chamfers are not subtracted. Stock area includes margins and unused material.",
        )}
      </p>
      <div className="material-sheets">
        {layout.groups.flatMap((group) =>
          group.sheets.map((sheet, index) => (
            <div className="material-sheet" key={`${group.thickness}-${index}`}>
              <svg
                role="img"
                aria-label={t(`${group.thickness} mm material, sheet ${index + 1}`)}
                viewBox={`0 0 ${material.width} ${material.height}`}
              >
                <rect width={material.width} height={material.height} fill="white" />
                <rect
                  x={material.margin}
                  y={material.margin}
                  width={material.width - 2 * material.margin}
                  height={material.height - 2 * material.margin}
                  fill="none"
                  stroke="#aaa"
                  strokeWidth="0.5"
                  strokeDasharray="3 3"
                />
                <g
                  fill="var(--panel-fill)"
                  stroke="var(--panel-stroke)"
                  strokeWidth="0.3"
                  dangerouslySetInnerHTML={{ __html: sheetMarkup(p, sheet) }}
                />
                <g
                  fill="none"
                  stroke="#0000ff"
                  strokeWidth="0.3"
                  dangerouslySetInnerHTML={{ __html: sheetMarkup(p, sheet, true) }}
                />
              </svg>
              <span>
                {group.thickness}
                {t(" mm · Sheet ")}
                {index + 1} · {sheet.parts.length}
                {t(" parts")}
              </span>
              <button
                type="button"
                disabled={disabled || !!layout.errors.length}
                onClick={() =>
                  download(
                    sheetSVG(p, material, sheet),
                    `case-${group.thickness}mm-sheet-${index + 1}.svg`,
                    "image/svg+xml",
                  )
                }
              >
                <Download size={16} />
                {t(" Download SVG")}
              </button>
            </div>
          )),
        )}
      </div>
    </section>
  );
}
