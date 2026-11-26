import { t } from "./i18n";
import { fitLevelMounts } from "./levelMountFit";
import { metricScrews } from "./threads";
import { inserts } from "./inserts";
import { supportDimensions } from "./levelSupports";
import React from "react";
import NumberField from "./NumberField";
export default function LevelEditor({ p, setP }) {
  const update = (id, patch) =>
    setP((s) => ({
      ...s,
      levels: (s.levels || []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  return (
    <>
      <div className="section-label">{t("HORIZONTAL LEVELS")}</div>
      <p className="hint">
        {t(
          "Each level is parallel to the base. Height is measured from the inside floor to the underside of the level. Laser-cut levels follow sheet thickness; printed plates have their own thickness. Add openings and engravings by selecting the level in Components.",
        )}
      </p>
      <p className="hint">
        {t(
          "Small ledges are integrated into the corners at each level. Their slopes are designed for printing the corners lengthwise with the outer corner on the bed. Download the updated corners after changing levels. Shelf holes match the ledge pilot holes. Keep vertical dividers below the lowest level.",
        )}
      </p>
      <label className="select-label">
        {t("Shelf fastening")}
        <select
          value={p.levelInsert || "none"}
          onChange={(e) => setP((s) => ({ ...s, levelInsert: e.target.value }))}
        >
          <option value="none">{t("None — M3 pilot holes")}</option>
          {inserts.map((i) => (
            <option key={i.id} value={i.id}>
              {t(i.name)}
            </option>
          ))}
          {metricScrews.map((s) => (
            <option key={s.id} value={"thread:" + s.id}>
              {t("Printed thread · ")}
              {t(s.name)}
              {t(" × ")}
              {t(s.pitch)}
            </option>
          ))}
        </select>
      </label>
      {p.levelInsert?.startsWith("thread:") && (
        <label className="field">
          <span>{t("Shelf screw length")}</span>
          <div>
            <NumberField
              value={p.levelScrewLength ?? 10}
              min={4}
              max={40}
              step={1}
              onValueChange={(levelScrewLength) => setP((s) => ({ ...s, levelScrewLength }))}
            />
            <span>{t("mm")}</span>
          </div>
        </label>
      )}
      <p className="hint">
        {t("Ledge pocket Ø ")}
        {t((supportDimensions(p).radius * 2).toFixed(1))}
        {t(" mm × ")}
        {t(supportDimensions(p).depth.toFixed(1))}
        {t(
          " mm deep. Shelf screw holes follow the selected thread. Larger inserts enlarge only the local ledges.",
        )}
      </p>
      <button
        type="button"
        className="add-cutout"
        disabled={p.laserOnly || (p.levels || []).length >= 12}
        onClick={() =>
          setP((s) => ({
            ...s,
            levels: [
              ...(s.levels || []),
              {
                id: crypto.randomUUID(),
                fabrication: s.printedPanels ? "printed" : "laser",
                name: `Level ${(s.levels || []).length + 1}`,
                height: Math.min(
                  s.height - s.thickness - 1,
                  Math.max(13, Math.round(s.height / 2), s.nx + s.ny ? s.divHeight + 2 : 0),
                ),
              },
            ],
          }))
        }
      >
        {t("+ Add level")}
      </button>
      {!!p.levels?.length && (
        <>
          <button type="button" onClick={() => setP(fitLevelMounts)}>
            {t("Fit levels and case to mounts")}
          </button>
          <p className="hint">
            {t(
              "Raises upper levels and increases case height as needed for mounting bosses and ledges. Existing level heights are kept when they already fit.",
            )}
          </p>
        </>
      )}
      {(p.levels || []).map((l) => (
        <div key={l.id}>
          <label className="select-label">
            {t("Level name")}
            <input
              value={l.name}
              maxLength={80}
              onChange={(e) => update(l.id, { name: e.target.value })}
            />
          </label>
          <label className="select-label">
            {t("Plate fabrication")}
            <select
              value={l.fabrication || "laser"}
              onChange={(e) => update(l.id, { fabrication: e.target.value })}
            >
              <option value="laser">{t("Laser-cut plate")}</option>
              <option value="printed">{t("Separate 3D printed plate")}</option>
            </select>
          </label>
          {l.fabrication === "printed" && (
            <>
              <label className="field">
                <span>{t("Plate thickness")}</span>
                <div>
                  <NumberField
                    value={l.thickness ?? p.thickness}
                    min={0.8}
                    max={20}
                    step={0.2}
                    onValueChange={(thickness) => update(l.id, { thickness })}
                  />
                  <span>{t("mm")}</span>
                </div>
              </label>
              <label className="select-label">
                {t("Plate structure")}
                <select
                  value={l.grid || "solid"}
                  onChange={(e) => update(l.id, { grid: e.target.value })}
                >
                  <option value="solid">{t("Solid")}</option>
                  <option value="square">{t("Square grid")}</option>
                  <option value="honeycomb">{t("Honeycomb grid")}</option>
                </select>
              </label>
              {l.grid && l.grid !== "solid" && (
                <>
                  {[
                    ["cellSize", "Cell opening", 10, 6, 50],
                    ["ribWidth", "Rib width", 2, 1, 8],
                  ].map(([key, label, value, min, max]) => (
                    <label className="field" key={key}>
                      <span>{t(label)}</span>
                      <div>
                        <NumberField
                          value={l[key] ?? value}
                          min={min}
                          max={max}
                          step={0.5}
                          onValueChange={(v) => update(l.id, { [key]: v })}
                        />
                        <span>{t("mm")}</span>
                      </div>
                    </label>
                  ))}
                  <p className="hint">
                    {t(
                      "The grid continues through cutout areas. Solid borders and pads remain around mounting holes, supports and insert bosses.",
                    )}
                  </p>
                </>
              )}
            </>
          )}
          <label className="field">
            <span>{t("Height above floor")}</span>
            <div>
              <NumberField
                min={1}
                max={p.height - p.thickness}
                step={1}
                value={l.height}
                onValueChange={(height) => update(l.id, { height })}
              />
              <span>{t("mm")}</span>
            </div>
          </label>
          <button
            type="button"
            onClick={() =>
              setP((s) => ({
                ...s,
                levels: s.levels.filter((v) => v.id !== l.id),
                cutouts: s.cutouts.filter((c) => c.panel !== "level-" + l.id),
              }))
            }
          >
            {t("Remove level")}
          </button>
        </div>
      ))}
    </>
  );
}
