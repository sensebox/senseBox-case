import React from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ChevronLeft,
  Copy,
  Crosshair,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { t } from "./i18n";
import { MeasureField } from "./NumberField";
import InsertOptions from "./InsertOptions";
import BaseplateEditor from "./BaseplateEditor";
import { outlineBounds } from "./baseplate";
import { panels } from "./geometry";
import { cutoutSize, definition, extras, outlets } from "./cutouts";
import { isHolder } from "./mcuHolder";
import { enclosureType, isEnclosure } from "./enclosures";
import { fitsPanel } from "./useComponentEditing";
import { canMountOutside, mountsOutside } from "./mountSide";
import { isPrintedPanel } from "./thickness";
import { fitLevelMounts } from "./levelMountFit";
import { metricScrews, printedThread } from "./threads";
import { inserts } from "./inserts";
import { bossSettings, supportsBosses } from "./mountingBosses";
import { boardModel, boardModels } from "./electronics";

// Values used when a placed feature has not stored its own setting yet.
const FEATURE_DEFAULTS = {
  bossFlare: 2,
  standoff: 3,
  screwLength: 8,
  clampedThickness: 2,
  threadTolerance: 0.15,
};

export const featureLabel = (c) =>
  c.type === "custom-svg" ? c.name || t("Imported SVG") : t(definition(c.type)?.name);

export const panelLabel = (q) => (q.level ? q.name : t(q.name));

/**
 * Right-hand column of the component editor in place mode: the panel's
 * component list, or the settings of the selected component(s).
 */
export default function FeatureInspector({
  p,
  setP,
  q,
  items,
  selectedItems,
  warnings,
  onSelect,
  update,
  duplicate,
  remove,
  align,
  center,
  rotate,
  onPanelChange,
  onHover,
  onEditShapes,
}) {
  const warningList = warnings.length > 0 && (
    <details className="callout placement-warnings" open>
      <summary>
        {t("Placement warnings")} ({warnings.length})
      </summary>
      <ul>
        {warnings.map((w) => (
          <li key={w}>{t(w)}</li>
        ))}
      </ul>
    </details>
  );

  if (selectedItems.length > 1)
    return (
      <div className="feature-inspector">
        <InspectorHeader
          title={`${selectedItems.length} ${t("components selected")}`}
          onBack={() => onSelect(null)}
        />
        <CenterButtons center={center} group />
        <RotateButtons rotate={rotate} />
        <div className="inspector-actions">
          <button type="button" onClick={() => align("x")}>
            <AlignCenterHorizontal size={16} />
            {t("Align centres horizontally")}
          </button>
          <button type="button" onClick={() => align("y")}>
            <AlignCenterVertical size={16} />
            {t("Align centres vertically")}
          </button>
          <button type="button" className="danger" onClick={() => selectedItems.forEach(remove)}>
            <Trash2 size={16} />
            {t("Remove selected")}
          </button>
        </div>
        {warningList}
      </div>
    );

  if (selectedItems.length === 1)
    return (
      <div className="feature-inspector">
        <InspectorHeader title={featureLabel(selectedItems[0])} onBack={() => onSelect(null)}>
          <button
            type="button"
            className="icon-button"
            title={t("Duplicate")}
            aria-label={t("Duplicate")}
            onClick={() => duplicate(selectedItems[0])}
          >
            <Copy size={16} />
          </button>
          <button
            type="button"
            className="icon-button danger"
            title={t("Remove")}
            aria-label={t("Remove")}
            onClick={() => remove(selectedItems[0])}
          >
            <Trash2 size={16} />
          </button>
        </InspectorHeader>
        {warningList}
        <FeatureSettings
          p={p}
          setP={setP}
          q={q}
          active={selectedItems[0]}
          update={update}
          center={center}
          rotate={rotate}
          onPanelChange={onPanelChange}
          onEditShapes={onEditShapes}
        />
      </div>
    );

  const b = outlineBounds(q);
  return (
    <div className="feature-inspector">
      <div className="inspector-header">
        <div>
          <h3>{panelLabel(q)}</h3>
          <small>
            {b.w.toFixed(1)} × {b.h.toFixed(1)} mm
          </small>
        </div>
      </div>
      {warningList}
      <h4>
        {t("Components on this panel")} <span>({items.length})</span>
      </h4>
      {items.length === 0 ? (
        <p className="hint">
          {t("Nothing placed yet. Choose a component on the left or draw your own cutout.")}
        </p>
      ) : (
        <ol className="placed-cutout-list">
          {items.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={(e) => {
                  onHover?.(null);
                  onSelect(c.id, e.shiftKey);
                }}
                onMouseEnter={() => onHover?.(c.id)}
                onMouseLeave={() => onHover?.(null)}
                onFocus={() => onHover?.(c.id)}
                onBlur={() => onHover?.(null)}
              >
                <span>{featureLabel(c)}</span>
                <small>
                  {c.x.toFixed(1)}, {c.y.toFixed(1)} mm
                </small>
              </button>
            </li>
          ))}
        </ol>
      )}
      {items.length > 1 && (
        <p className="hint">{t("Shift-click components to select several and align them.")}</p>
      )}
      {q.id === "base" && (
        <details className="settings-details">
          <summary>{t("Baseplate extensions")}</summary>
          <BaseplateEditor p={p} setP={setP} q={q} />
        </details>
      )}
    </div>
  );
}

function InspectorHeader({ title, onBack, children }) {
  return (
    <div className="inspector-header">
      <button
        type="button"
        className="icon-button"
        title={t("All components")}
        aria-label={t("All components")}
        onClick={onBack}
      >
        <ChevronLeft size={18} />
      </button>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

/** Centre the selection on the panel horizontally, vertically or both. */
export function CenterButtons({ center, group = false }) {
  if (!center) return null;
  return (
    <div className="center-buttons" role="group" aria-label={t("Centre on panel")}>
      <button type="button" data-center="both" onClick={() => center("both")}>
        <Crosshair size={16} />
        {t(group ? "Centre group on panel" : "Centre on panel")}
      </button>
      <button
        type="button"
        className="icon-button"
        data-center="x"
        title={t("Centre horizontally")}
        aria-label={t("Centre horizontally")}
        onClick={() => center("x")}
      >
        <AlignHorizontalJustifyCenter size={16} />
      </button>
      <button
        type="button"
        className="icon-button"
        data-center="y"
        title={t("Centre vertically")}
        aria-label={t("Centre vertically")}
        onClick={() => center("y")}
      >
        <AlignVerticalJustifyCenter size={16} />
      </button>
    </div>
  );
}

/** Quarter-turn buttons; each component turns about its own centre. */
export function RotateButtons({ rotate }) {
  if (!rotate) return null;
  return (
    <div className="rotate-buttons" role="group" aria-label={t("Rotate")}>
      <button type="button" data-rotate="-90" onClick={() => rotate(-90)}>
        <RotateCcw size={16} />
        {t("90° left")}
      </button>
      <button type="button" data-rotate="90" onClick={() => rotate(90)}>
        <RotateCw size={16} />
        {t("90° right")}
      </button>
    </div>
  );
}

/** Whether a component sits inside the case or on the outside of its panel. */
function MountSidePicker({ active, update }) {
  const outside = mountsOutside(active);
  return (
    <div className="mount-side">
      <span>{t("Mounted")}</span>
      <div className="segmented" role="radiogroup" aria-label={t("Mounted")}>
        {[
          ["inside", "Inside the case"],
          ["outside", "Outside"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            data-side={value}
            aria-checked={outside === (value === "outside")}
            onClick={() => update(active.id, { mountSide: value })}
          >
            {t(label)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Moves a component to another panel, keeping its position inside the new outline. */
function PanelPicker({ p, active, update, onPanelChange }) {
  const all = panels({ ...p, kerf: 0 }).filter((x) => fitsPanel(active.type, x));
  return (
    <label className="select-label">
      {t("Panel")}
      <select
        value={active.panel}
        onChange={(e) => {
          const target = all.find((x) => x.id === e.target.value),
            b = outlineBounds(target),
            clamp = (v, min, max) => Math.max(min, Math.min(max, v));
          update(active.id, {
            panel: target.id,
            x: clamp(active.x, b.x, b.x + b.w),
            y: clamp(active.y, b.y, b.y + b.h),
          });
          onPanelChange?.(target.id);
        }}
      >
        {all.map((x) => (
          <option key={x.id} value={x.id}>
            {panelLabel(x)}
          </option>
        ))}
      </select>
    </label>
  );
}

function FeatureSettings({
  p,
  setP,
  q,
  active,
  update,
  center,
  rotate,
  onPanelChange,
  onEditShapes,
}) {
  const qb = outlineBounds(q);
  const num = (key, label, min, max, step = 0.1) => (
    <MeasureField
      key={active.id + key}
      label={label}
      unit={
        key === "rotation" || key.startsWith("modelRotation") ? "°" : key === "count" ? "" : "mm"
      }
      min={min}
      max={max}
      step={step}
      value={
        active[key] ??
        (key === "bossHeight" ? bossSettings(active)?.height : (FEATURE_DEFAULTS[key] ?? 0))
      }
      onValueChange={(value) => update(active.id, { [key]: value })}
    />
  );
  const boss = bossSettings(active),
    printedPanel = isPrintedPanel(p, q),
    model = boardModel(active);
  return (
    <>
      <div className="section-label">{t("Position")}</div>
      {!isHolder(active) && (
        <PanelPicker p={p} active={active} update={update} onPanelChange={onPanelChange} />
      )}
      {num("x", "Centre X", qb.x, qb.x + qb.w)}
      {num("y", "Centre Y", qb.y, qb.y + qb.h)}
      <CenterButtons center={center} />
      {active.type === "skadis-mount" ? (
        <label className="select-label">
          {t("Orientation")}
          <select
            value={active.rotation}
            onChange={(e) => update(active.id, { rotation: Number(e.target.value) })}
          >
            {[0, 90, 180, 270].map((v) => (
              <option key={v} value={v}>
                {v}°
              </option>
            ))}
          </select>
        </label>
      ) : (
        num("rotation", "Rotation", 0, 359, 1)
      )}
      <RotateButtons rotate={rotate} />
      {canMountOutside(active) && (model || isEnclosure(active) || (printedPanel && boss)) && (
        <MountSidePicker active={active} update={update} />
      )}

      {active.type === "custom-svg" && (
        <>
          <div className="section-label">{t("Custom cutout")}</div>
          {active.customShapes ? (
            <button type="button" className="primary-button" onClick={() => onEditShapes(active)}>
              {t("Edit custom shapes")}
            </button>
          ) : (
            <>
              {num("width", "SVG width", 0.1, 1000)}
              {num("height", "SVG height", 0.1, 1000)}
            </>
          )}
          <label className="toggle">
            <input
              type="checkbox"
              checked={!!active.svgEngrave}
              onChange={(e) => update(active.id, { svgEngrave: e.target.checked })}
            />
            {t("Engrave instead of cut")}
          </label>
        </>
      )}

      {outlets.some((d) => d.id === active.type) && (
        <>
          <div className="section-label">{t("Size")}</div>
          {num("width", "Plug width", 1, 40)}
          {num("height", "Plug height", 1, 30)}
          {num("clearance", "Clearance per side", 0, 3, 0.05)}
          <p className="hint">
            {t("Opening: ")}
            {cutoutSize(active).w.toFixed(2)} × {cutoutSize(active).h.toFixed(2)}
            {t(
              " mm. Sized for passing a cable plug through, not for holding a board socket. Qwiic uses the conservative 7 mm SH housing envelope, including protrusions. Check your actual cable before cutting.",
            )}
          </p>
          <a
            className="text-link"
            href={definition(active.type).source}
            target="_blank"
            rel="noreferrer"
          >
            {t("Connector dimensions")}
          </a>
        </>
      )}

      {isHolder(active) && (
        <p className="hint">
          {t(
            "Original-size slide-in rails for the MCU-S2 supplied on its acrylic plate: 76 × 83.5 mm, 8.01 mm high. The bottoms sit directly on the baseplate. Rotate to choose the sliding direction (along X at 0°). Leave room to insert the plate and access its connectors. This adds a holder, with no cutout or screw holes. ",
          )}
          {t(
            p.printedPanels || p.fullPrint
              ? "The rails are fused into the exported baseplate."
              : "Print the rails separately and attach them to the laser-cut base; the STL has no fixing holes.",
          )}
        </p>
      )}

      {isEnclosure(active) && (
        <p className="hint">
          {t(enclosureType(active.type).hint)}{" "}
          {!printedPanel &&
            t(
              mountsOutside(active)
                ? "On a laser-cut sheet the pockets are on the blue engrave layer: engrave them 2.05 mm deep into the outer face."
                : "On a laser-cut sheet the pockets are on the blue engrave layer: engrave them 2.05 mm deep into the inner face. The cut file shows this panel from the inside, so lay the sheet inner face up.",
            )}
        </p>
      )}

      {extras.some((d) => d.id === active.type) && (
        <ExtraSettings active={active} update={update} num={num} />
      )}

      {supportsBosses(active) && (
        <>
          <div className="section-label">{t("Fastening")}</div>
          {printedPanel && (
            <label className="select-label">
              {t("Mounting fastener")}
              <select
                value={active.mountInsert || "none"}
                onChange={(e) => {
                  const insert =
                    inserts.find((i) => i.id === e.target.value) ||
                    printedThread(
                      e.target.value,
                      active.screwLength ?? 8,
                      active.clampedThickness ?? 2,
                      active.threadTolerance ?? 0.15,
                    );
                  update(active.id, {
                    mountInsert: e.target.value,
                    ...(insert
                      ? { bossHeight: Math.max(active.bossHeight || 0, insert.length + 2) }
                      : {}),
                  });
                }}
              >
                <option value="none">{t("Through holes — screw and nut")}</option>
                <InsertOptions />
              </select>
            </label>
          )}
          {!(printedPanel && boss) && (
            <label className="select-label">
              {t("Through-hole screw size")}
              <select
                value={active.screwSize || ""}
                onChange={(e) => update(active.id, { screwSize: e.target.value || undefined })}
              >
                <option value="">{t("Original mounting pattern diameter")}</option>
                {metricScrews.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · Ø {s.diameter + 0.3}
                    {t(" mm clearance")}
                  </option>
                ))}
              </select>
            </label>
          )}
          {num("screwLength", "Screw length under head", 4, 40, 1)}
          {num("clampedThickness", "Mounted part thickness", 0, 20, 0.1)}
          {printedPanel && boss ? (
            <>
              {boss.insert.printed &&
                num("threadTolerance", "Thread radial allowance", 0, 0.4, 0.05)}
              {num("bossHeight", "Boss height", boss.depth + 1, 100)}
              {num("bossFlare", "Base flare per side", 0, 10)}
              {q.level && (
                <button type="button" onClick={() => setP(fitLevelMounts)}>
                  {t("Fit levels and case to mounts")}
                </button>
              )}
              <p className="hint">
                {t("Tapered bosses replace this pattern’s through holes. Pocket Ø ")}
                {boss.insert.d3}
                {t(" mm × ")}
                {boss.depth}
                {t(
                  " mm deep, with at least 1 mm beneath it. Bosses project on the component’s side: into the case, or outwards when it is mounted outside. On dividers they use the same side as the board preview. Verify the board’s screw size matches the selected insert.",
                )}
              </p>
            </>
          ) : (
            <p className="hint">
              {t(
                "Through holes allow a screw and a separate nut. Allow room for the nut and washers behind the plate; hardware is not included in the model.",
              )}
            </p>
          )}
        </>
      )}

      {model && (
        <details className="settings-details">
          <summary>{t("3D board preview")}</summary>
          <label className="toggle">
            <input
              type="checkbox"
              checked={active.showModel !== false}
              onChange={(e) => update(active.id, { showModel: e.target.checked })}
            />
            {t(" Show ")}
            {t(model.name)}
            {t(" in 3D")}
          </label>
          {boardModels.filter((m) => m.pattern === active.type).length > 1 && (
            <label className="select-label">
              {t("3D model")}
              <select
                value={model.id}
                onChange={(e) => update(active.id, { model: e.target.value })}
              >
                {boardModels
                  .filter((m) => m.pattern === active.type)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {t(m.name)}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {model.warning && (
            <p className="callout" role="status">
              {t(model.warning)}
            </p>
          )}
          {printedPanel && boss ? (
            <p className="hint">
              {t("PCB standoff follows boss height: ")}
              {boss.height}
              {t(" mm.")}
            </p>
          ) : (
            num("standoff", "PCB standoff height", 0, 100)
          )}
          {["X", "Y", "Z"].map((axis) => (
            <React.Fragment key={axis}>
              {num("modelRotation" + axis, "Model rotation " + axis, -360, 360, 1)}
            </React.Fragment>
          ))}
          <button
            type="button"
            onClick={() =>
              update(active.id, { modelRotationX: 0, modelRotationY: 0, modelRotationZ: 0 })
            }
          >
            {t("Reset model rotation")}
          </button>
          <p className="hint">
            {t(
              "Model rotations are relative to the mounting pattern, around its centre on the PCB plane. X / Y tilt the board; Z turns it in the panel plane. These controls rotate only the preview, so mounting holes may no longer align.",
            )}
          </p>
        </details>
      )}
    </>
  );
}

function ExtraSettings({ active, update, num }) {
  const type = active.type;
  return (
    <>
      <div className="section-label">{t("Size")}</div>
      {type === "engrave-text" && (
        <label className="select-label">
          {t("Text")}
          <input
            className="engraving-text"
            type="text"
            maxLength={200}
            value={active.text}
            onChange={(e) => update(active.id, { text: e.target.value })}
          />
        </label>
      )}
      {type === "skadis-mount" ? (
        <label className="select-label">
          {t("Hole centre spacing")}
          <select
            value={active.width}
            onChange={(e) => update(active.id, { width: Number(e.target.value) })}
          >
            {Array.from({ length: 20 }, (_, i) => (i + 1) * 40).map((v) => (
              <option key={v} value={v}>
                {v} mm
              </option>
            ))}
          </select>
        </label>
      ) : (
        num(
          "width",
          type === "wall-mount"
            ? "Hole centre spacing"
            : type === "keyhole-mount"
              ? "Head opening diameter"
              : "Width",
          1,
          800,
        )
      )}
      {type === "skadis-mount"
        ? num("height", "Screw hole diameter", 3, 4.8, 0.1)
        : num(
            "height",
            type === "wall-mount"
              ? "Hole diameter"
              : type === "ventilation"
                ? "Slot height"
                : "Height",
            1,
            600,
          )}
      {type === "keyhole-mount" && num("slotWidth", "Nail shaft slot width", 1, 20)}
      {type === "ventilation" && (
        <>
          {num("count", "Slot count", 1, 50, 1)}
          {num("spacing", "Slot pitch", 1, 100)}
        </>
      )}
      <p className="hint">{t(EXTRA_HINTS[type] ?? EXTRA_HINTS.engrave)}</p>
    </>
  );
}

const EXTRA_HINTS = {
  "keyhole-mount":
    "A single keyhole: pass the nail head through the large lower opening, then lower the case so the shaft seats in the narrow upper slot. Set the opening larger than the head and the slot wider than the shaft but smaller than the head. Rotate the pattern to match the mounting orientation; leave space behind the panel for the nail head.",
  ventilation:
    "Pitch is measured between slot centres. Leave at least 1 mm of material between slots.",
  "skadis-mount":
    "Mount an exterior panel against the SKÅDIS board using two M4 bolts (default holes: 4.5 mm), washers under the heads and wide washers with nuts behind the board. Rear access is required. Choose bolt length for the case panel, pegboard, washers and nut. Keep space inside for the screw heads. Duplicate this pair 40 mm vertically for four mounting points. Hardware is not included in the 3D preview.",
  "wall-mount":
    "Two screw holes for fixing the case to a wall or bracket. Set the diameter and spacing to match your screws; allow access to their heads during assembly.",
  engrave:
    "Blue objects export on the ENGRAVE layer. Text uses SVG text fitted to the chosen width; convert text to paths in your laser software to preserve its font. Engraving is shown in 2D previews.",
};
