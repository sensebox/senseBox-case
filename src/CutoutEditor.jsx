import { t } from "./i18n";
import { alignShapes } from "./cutoutEditing";
import { Copy, Trash2 } from "lucide-react";
import CustomCutoutEditor from "./CustomCutoutEditor";
import { holderDefinition, isHolder, holderMesh } from "./mcuHolder";
import { download } from "./download";
import { printedSTL } from "./printedCase";
import { isPrintedPanel } from "./thickness";
import { fitLevelMounts } from "./levelMountFit";
import { metricScrews, printedThread } from "./threads";
import BaseplateEditor from "./BaseplateEditor";
import { outlineBounds } from "./baseplate";
import { cornerDimensions } from "./corner";
import { importSVG } from "./svgImport";
import { inserts } from "./inserts";
import { bossSettings, supportsBosses } from "./mountingBosses";
import { boardModels, boardModel } from "./electronics";
import NumberField from "./NumberField";
import React, { useState, useRef, useEffect, useId } from "react";
import { catalog, outlets, extras, definition, cutoutSize, validateCutouts } from "./cutouts";
import { panels } from "./geometry";
export default function CutoutEditor({ p, setP }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="primary-button" onClick={() => setOpen(true)}>
        {t("Open panel & cutout editor")}
      </button>
      <p className="hint">
        {t(
          "Select a panel, add predefined components or draw custom cutouts with clearance guides.",
        )}
      </p>
      <p className="hint">
        {(p.cutouts || []).length} {t("placed features")}
      </p>
      {open && <PanelCutoutDialog p={p} setP={setP} onClose={() => setOpen(false)} />}
    </>
  );
}
function PanelCutoutDialog({ p, setP, onClose }) {
  const ref = useRef(null),
    titleId = useId();
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog
      className="custom-cutout-dialog panel-cutout-dialog"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="custom-cutout-header">
        <div>
          <h2 id={titleId}>{t("Panel & cutout editor")}</h2>
          <p>
            {t(
              "Select a panel, add predefined components or draw custom cutouts with clearance guides.",
            )}
          </p>
        </div>
        <button type="button" aria-label={t("Close editor")} onClick={onClose}>
          ×
        </button>
      </header>
      <PanelCutoutWorkspace p={p} setP={setP} />
      <footer className="custom-cutout-footer">
        <p className="hint">
          {t(
            "Placed features are saved automatically. Apply custom shapes before closing the editor.",
          )}
        </p>
        <button type="button" onClick={onClose}>
          {t("Done")}
        </button>
      </footer>
    </dialog>
  );
}
export function PanelCutoutWorkspace({ p, setP }) {
  const [panel, setPanel] = useState("front"),
    [type, setType] = useState("senseBox_25x25-holes"),
    [selected, setSelected] = useState([]);
  const svgFile = useRef(null);
  const [importError, setImportError] = useState("");
  const [customDraft, setCustomDraft] = useState({ panel: "front" }),
    [draftRevision, setDraftRevision] = useState(0);
  const all = panels({ ...p, kerf: 0 }),
    q = all.find((q) => q.id === panel) || all[0],
    items = (p.cutouts || []).filter((c) => c.panel === q.id),
    selectedItems = items.filter((c) => selected.includes(c.id) && c.id !== customDraft.id),
    active = selectedItems.length === 1 ? selectedItems[0] : null;
  const qb = outlineBounds(q),
    warnings = validateCutouts(q, p, cornerDimensions(p));
  function update(id, patch) {
    setP((s) => ({
      ...s,
      cutouts: (s.cutouts || []).map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        const thread = printedThread(
          next.mountInsert,
          next.screwLength ?? 8,
          next.clampedThickness ?? 2,
          next.threadTolerance ?? 0.15,
        );
        if (
          thread &&
          ["screwLength", "clampedThickness", "mountInsert"].some((key) => key in patch)
        ) {
          const previous = bossSettings(c),
            automatic =
              !c.bossHeight || (previous && Math.abs(c.bossHeight - (previous.depth + 1)) < 1e-6);
          next.bossHeight = automatic
            ? thread.depth + 1
            : Math.max(next.bossHeight || 0, thread.depth + 1);
        }
        return next;
      }),
    }));
  }
  function add() {
    if (type === holderDefinition.id && q.id !== "base") return;
    const d = definition(type),
      id = crypto.randomUUID(),
      item = { id, type, panel: q.id, x: q.w / 2, y: q.h / 2, rotation: 0 };
    if (!d.paths)
      Object.assign(item, {
        width: d.width,
        height: d.height,
        clearance: extras.includes(d) || d.attachment ? 0 : 0.3,
        ...(type === "keyhole-mount" ? { slotWidth: 3 } : {}),
        ...(d.count ? { count: d.count, spacing: d.spacing } : {}),
        ...(d.engrave ? { text: "senseBox" } : {}),
      });
    setP((s) => ({ ...s, cutouts: [...(s.cutouts || []), item] }));
    setSelected([id]);
  }
  async function uploadSVG(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setImportError("");
    try {
      if (file.size > 500000) throw new Error("SVG is too large (maximum 500 KB).");
      const imported = importSVG(await file.text()),
        id = crypto.randomUUID();
      const item = {
        ...imported,
        id,
        name: file.name.slice(0, 200),
        panel: q.id,
        x: q.w / 2,
        y: q.h / 2,
        rotation: 0,
      };
      setP((s) => ({ ...s, cutouts: [...(s.cutouts || []), item] }));
      setSelected([id]);
    } catch (error) {
      setImportError(error.message || "Could not import SVG.");
    }
  }
  const num = (key, label, min, max, step = 0.1) => (
    <label className="field">
      <span>{t(label)}</span>
      <div>
        <NumberField
          key={active.id + key}
          min={min}
          max={max}
          step={step}
          value={
            active[key] ??
            (key === "bossHeight"
              ? bossSettings(active)?.height
              : key === "bossFlare"
                ? 2
                : key === "standoff"
                  ? 3
                  : key === "screwLength"
                    ? 8
                    : key === "clampedThickness"
                      ? 2
                      : key === "threadTolerance"
                        ? 0.15
                        : 0)
          }
          onValueChange={(value) => update(active.id, { [key]: value })}
        />
        <span>
          {t(
            key === "rotation" || key.startsWith("modelRotation")
              ? "°"
              : key === "count"
                ? ""
                : "mm",
          )}
        </span>
      </div>
    </label>
  );
  const resetDraft = () => {
    setCustomDraft({ panel: q.id });
    setDraftRevision((v) => v + 1);
  };
  function duplicateCutout(c) {
    const item = { ...c, id: crypto.randomUUID(), x: c.x + 5, y: c.y + 5 };
    setP((s) => ({ ...s, cutouts: [...(s.cutouts || []), item] }));
    setSelected([item.id]);
  }
  function removeCutout(c) {
    setP((s) => ({ ...s, cutouts: (s.cutouts || []).filter((item) => item.id !== c.id) }));
    setSelected((ids) => ids.filter((id) => id !== c.id));
    if (customDraft.id === c.id) resetDraft();
  }
  function selectFeature(id, extend = false) {
    setSelected((ids) =>
      id === null
        ? []
        : extend
          ? ids.includes(id)
            ? ids.filter((value) => value !== id)
            : [...ids, id]
          : [id],
    );
  }
  function alignCutouts(axis) {
    const ids = selectedItems.map((c) => c.id);
    setP((s) => ({ ...s, cutouts: alignShapes(s.cutouts || [], ids, axis) }));
  }
  const overview = (
    <section className="placed-cutout-overview" aria-label={t("Existing cutouts")}>
      <h3>
        {t("Existing cutouts")} <span>({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="hint">{t("No added features on this panel.")}</p>
      ) : (
        <div className="placed-cutout-list">
          {items.map((c, i) => {
            const label =
              c.type === "custom-svg" ? c.name || t("Imported SVG") : t(definition(c.type)?.name);
            return (
              <div
                className={
                  "placed-cutout-row" +
                  (selectedItems.some((item) => item.id === c.id) ? " chosen" : "")
                }
                key={c.id}
              >
                <button
                  type="button"
                  className="placed-cutout-select"
                  aria-pressed={selectedItems.some((item) => item.id === c.id)}
                  disabled={c.id === customDraft.id}
                  onClick={(e) => selectFeature(c.id, e.shiftKey)}
                >
                  {i + 1}. {label}
                </button>
                <button
                  type="button"
                  title={t("Duplicate")}
                  aria-label={t("Duplicate") + " " + label}
                  onClick={() => duplicateCutout(c)}
                >
                  <Copy size={15} />
                </button>
                <button
                  type="button"
                  className="delete-cutout"
                  title={t("Remove")}
                  aria-label={t("Remove") + " " + label}
                  onClick={() => removeCutout(c)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <p className="hint">
        {t("Shift-click cutouts in the list or canvas to select several for alignment.")}
      </p>
      {selectedItems.length > 1 && (
        <div className="custom-cutout-alignment">
          <p>
            {selectedItems.length} {t("cutouts selected")}
          </p>
          <button type="button" onClick={() => alignCutouts("x")}>
            {t("Align centres horizontally")}
          </button>
          <button type="button" onClick={() => alignCutouts("y")}>
            {t("Align centres vertically")}
          </button>
        </div>
      )}
    </section>
  );
  const inspector = (
    <>
      {warnings.length > 0 && (
        <details className="callout">
          <summary>
            {t("Placement warnings")} ({warnings.length})
          </summary>
          {warnings.map((w) => (
            <p key={w}>{t(w)}</p>
          ))}
        </details>
      )}
      <label className="select-label">
        {t("Cutout, holder or engraving")}
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <optgroup label={t("senseBox mounting holes — paulas-drafts")}>
            {catalog.patterns.map((d) => (
              <option key={d.id} value={d.id}>
                {t(d.name)}
                {t(" · ")}
                {d.paths.length}
                {t(" holes")}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("Printed holders")}>
            <option value={holderDefinition.id} disabled={q.id !== "base"}>
              {t(holderDefinition.name)}
              {t(" · baseplate only")}
            </option>
          </optgroup>
          <optgroup label={t("Cable plug pass-through")}>
            {outlets.map((d) => (
              <option key={d.id} value={d.id}>
                {t(d.name)}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("Ventilation & wall mounting")}>
            {extras
              .filter((d) => !d.engrave)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {t(d.name)}
                </option>
              ))}
          </optgroup>
          <optgroup label={t("Engraving")}>
            {extras
              .filter((d) => d.engrave)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {t(d.name)}
                </option>
              ))}
          </optgroup>
        </select>
      </label>
      <button
        className="add-cutout"
        disabled={type === holderDefinition.id && q.id !== "base"}
        onClick={add}
      >
        {t("+ Add to ")}
        {q.level ? q.name : t(q.name.toLowerCase())}
      </button>
      <div className="cutout-actions">
        <button type="button" onClick={() => svgFile.current.click()}>
          {t("Import SVG cutout")}
        </button>
      </div>
      <input ref={svgFile} type="file" accept=".svg,image/svg+xml" hidden onChange={uploadSVG} />
      {importError && (
        <p className="callout" role="alert">
          {t(importError)}
        </p>
      )}
      <p className="hint">
        {t(
          "Import closed paths, circles, ellipses, rectangles or polygons. Dimensions follow SVG units (unitless coordinates use 96 dpi); curves are sampled into outlines. Nested islands, text and open strokes need conversion first.",
        )}
      </p>
      <p className="hint">
        {t(
          "Mounting-hole patterns retain the source dimensions. They do not cut out the whole board. Larger MCU patterns may require a larger panel.",
        )}
      </p>

      {q.id === "base" && <BaseplateEditor p={p} setP={setP} q={q} />}

      {active && (
        <>
          <div className="section-label">{t("02 / PLACEMENT")}</div>
          {t(num("x", "Centre X", qb.x, qb.x + qb.w))}
          {t(num("y", "Centre Y", qb.y, qb.y + qb.h))}
          {active.type === "skadis-mount" ? (
            <label className="select-label">
              {t("Orientation")}
              <select
                value={active.rotation}
                onChange={(e) => update(active.id, { rotation: Number(e.target.value) })}
              >
                {[0, 90, 180, 270].map((v) => (
                  <option key={v} value={v}>
                    {t(v)}
                    {t("°")}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            num("rotation", "Rotation", 0, 359, 1)
          )}
          {outlets.some((d) => d.id === active.type) && (
            <>
              {t(num("width", "Plug width", 1, 40))}
              {t(num("height", "Plug height", 1, 30))}
              {t(num("clearance", "Clearance per side", 0, 3, 0.05))}
              <p className="hint">
                {t("Opening: ")}
                {t(cutoutSize(active).w.toFixed(2))}
                {t(" × ")}
                {t(cutoutSize(active).h.toFixed(2))}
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
            <>
              <p className="hint">
                {t(
                  "Original-size slide-in rails for the MCU-S2 supplied on its acrylic plate: 76 × 83.5 mm, 8.01 mm high. The bottoms sit directly on the baseplate. Rotate to choose the sliding direction (along X at 0°). Leave room to insert the plate and access its connectors. This adds a holder, with no cutout or screw holes. ",
                )}
                {t(
                  p.printedPanels || p.fullPrint
                    ? "The rails are fused into the exported baseplate."
                    : "Print the rails separately and attach them to the laser-cut base; the STL has no fixing holes.",
                )}
                {t(" The supplied acrylic plate and MCU are not shown.")}
              </p>
              <button
                type="button"
                onClick={() =>
                  download(printedSTL(holderMesh()), "MCUs2_Acryl_holder.stl", "model/stl")
                }
              >
                {t("Download holder STL")}
              </button>
            </>
          )}
          {active.type === "custom-svg" && (
            <>
              {active.customShapes ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomDraft(active);
                    setSelected([]);
                  }}
                >
                  {t("Edit custom shapes")}
                </button>
              ) : (
                <>
                  {t(num("width", "SVG width", 0.1, 1000))}
                  {t(num("height", "SVG height", 0.1, 1000))}
                </>
              )}
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={!!active.svgEngrave}
                  onChange={(e) => update(active.id, { svgEngrave: e.target.checked })}
                />
                {t(" Engrave instead of cut")}
              </label>
              <p className="hint">
                {t(
                  "Custom outlines are included in project files. Drag, rotate or duplicate the cutout; edit generated shapes to change their dimensions. Circular hole patterns also support mounting inserts in printed modes.",
                )}
              </p>
            </>
          )}
          {supportsBosses(active) && (
            <>
              <label className="select-label">
                {t("Through-hole screw size")}
                <select
                  value={active.screwSize || ""}
                  onChange={(e) => update(active.id, { screwSize: e.target.value || undefined })}
                >
                  <option value="">{t("Original mounting pattern diameter")}</option>
                  {metricScrews.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(s.name)}
                      {t(" · Ø ")}
                      {t(s.diameter + 0.3)}
                      {t(" mm clearance")}
                    </option>
                  ))}
                </select>
              </label>
              {t(num("screwLength", "Screw length under head", 4, 40, 1))}
              {t(num("clampedThickness", "Mounted part thickness", 0, 20, 0.1))}
              <p className="hint">
                {t(
                  "Through holes allow a screw and a separate nut. Allow room for the nut and washers behind the plate; hardware is not included in the model.",
                )}
              </p>
            </>
          )}
          {(p.fullPrint || p.printedPanels || q.printedLevel) && supportsBosses(active) && (
            <>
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
              {bossSettings(active)?.insert.printed && (
                <>
                  {t(num("threadTolerance", "Thread radial allowance", 0, 0.4, 0.05))}
                  <p className="hint">
                    {t(
                      "Printed metric thread with real helical geometry. Screw length minus mounted-part thickness sets engagement. Fine threads may require a small nozzle and layer height; test a sample before printing the case.",
                    )}
                  </p>
                </>
              )}
              {bossSettings(active) && (
                <>
                  {t(num("bossHeight", "Boss height", bossSettings(active).depth + 1, 100))}
                  {t(num("bossFlare", "Base flare per side", 0, 10))}
                  {q.level && (
                    <button type="button" onClick={() => setP(fitLevelMounts)}>
                      {t("Fit levels and case to mounts")}
                    </button>
                  )}
                  <p className="hint">
                    {t("Tapered bosses replace this pattern’s through holes. Pocket Ø ")}
                    {t(bossSettings(active).insert.d3)}
                    {t(" mm × ")}
                    {t(bossSettings(active).depth)}
                    {t(
                      " mm deep, with at least 1 mm beneath it. Bosses project into the case; on dividers they use the same side as the board preview. Verify the board’s screw size matches the selected insert.",
                    )}
                  </p>
                </>
              )}
            </>
          )}
          {boardModel(active) && (
            <>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={active.showModel !== false}
                  onChange={(e) => update(active.id, { showModel: e.target.checked })}
                />
                {t(" Show ")}
                {t(boardModel(active).name)}
                {t(" in 3D")}
              </label>
              <label className="select-label">
                {t("3D model")}
                <select
                  value={boardModel(active).id}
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
              {boardModel(active).warning && (
                <p className="callout" role="status">
                  {t(boardModel(active).warning)}
                </p>
              )}
              {(p.fullPrint || p.printedPanels || q.printedLevel) && bossSettings(active) ? (
                <p className="hint">
                  {t("PCB standoff follows boss height: ")}
                  {t(bossSettings(active).height)}
                  {t(" mm.")}
                </p>
              ) : (
                num("standoff", "PCB standoff height", 0, 100)
              )}
              {["X", "Y", "Z"].map((axis) => (
                <React.Fragment key={axis}>
                  {t(num("modelRotation" + axis, "Model rotation " + axis, -360, 360, 1))}
                </React.Fragment>
              ))}
              <div className="cutout-actions">
                <button
                  type="button"
                  onClick={() =>
                    update(active.id, { modelRotationX: 0, modelRotationY: 0, modelRotationZ: 0 })
                  }
                >
                  {t("Reset model rotation")}
                </button>
              </div>
              <p className="hint">
                {t(
                  "Model rotations are relative to the mounting pattern, around its centre on the PCB plane. X / Y tilt the board; Z turns it in the panel plane. These controls rotate only the preview, so mounting holes may no longer align.",
                )}
              </p>
              <p className="hint">
                {t(
                  "The board follows the mounting pattern at its original size. Standoff is measured from the panel surface to the PCB reference plane. Some models have components below this plane; increase the standoff to clear them. Check the assembly view for space around connectors; electronics collisions are not automatically checked.",
                )}
              </p>
            </>
          )}
          {extras.some((d) => d.id === active.type) && (
            <>
              {active.type === "skadis-mount" ? (
                <label className="select-label">
                  {t("Hole centre spacing")}
                  <select
                    value={active.width}
                    onChange={(e) => update(active.id, { width: Number(e.target.value) })}
                  >
                    {Array.from({ length: 20 }, (_, i) => (i + 1) * 40).map((v) => (
                      <option key={v} value={v}>
                        {t(v)}
                        {t(" mm")}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                num(
                  "width",
                  active.type === "wall-mount"
                    ? "Hole centre spacing"
                    : active.type === "keyhole-mount"
                      ? "Head opening diameter"
                      : "Width",
                  1,
                  800,
                )
              )}
              {t(
                active.type === "skadis-mount"
                  ? num("height", "Screw hole diameter", 3, 4.8, 0.1)
                  : num(
                      "height",
                      active.type === "wall-mount"
                        ? "Hole diameter"
                        : active.type === "ventilation"
                          ? "Slot height"
                          : "Height",
                      1,
                      600,
                    ),
              )}
              {active.type === "keyhole-mount" && (
                <>
                  {t(num("slotWidth", "Nail shaft slot width", 1, 20))}
                  <p className="hint">
                    {t(
                      "A single keyhole: pass the nail head through the large lower opening, then lower the case so the shaft seats in the narrow upper slot. Set the opening larger than the head and the slot wider than the shaft but smaller than the head. Rotate the pattern to match the mounting orientation; leave space behind the panel for the nail head.",
                    )}
                  </p>
                </>
              )}
              {active.type === "ventilation" && (
                <>
                  {t(num("count", "Slot count", 1, 50, 1))}
                  {t(num("spacing", "Slot pitch", 1, 100))}
                  <p className="hint">
                    {t(
                      "Pitch is measured between slot centres. Leave at least 1 mm of material between slots.",
                    )}
                  </p>
                </>
              )}
              {active.type === "skadis-mount" && (
                <p className="hint">
                  {t(
                    "Mount an exterior panel against the SKÅDIS board using two M4 bolts (default holes: 4.5 mm), washers under the heads and wide washers with nuts behind the board. Rear access is required. Choose bolt length for the case panel, pegboard, washers and nut. Keep space inside for the screw heads. Duplicate this pair 40 mm vertically for four mounting points. Hardware is not included in the 3D preview.",
                  )}
                </p>
              )}
              {active.type === "wall-mount" && (
                <p className="hint">
                  {t(
                    "Two screw holes for fixing the case to a wall or bracket. Set the diameter and spacing to match your screws; allow access to their heads during assembly.",
                  )}
                </p>
              )}
              {active.type === "engrave-text" && (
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
              {definition(active.type).engrave && (
                <p className="hint">
                  {t(
                    "Blue objects export on the ENGRAVE layer. Text uses SVG text fitted to the chosen width; convert text to paths in your laser software to preserve its font. Engraving is shown in 2D previews.",
                  )}
                </p>
              )}
            </>
          )}
        </>
      )}
      <p className="hint">
        {t(
          "Edge, corner and hole conflicts are checked before export. Board bodies and cable bend space are not modelled.",
        )}
      </p>
      <a
        className="text-link"
        href="https://github.com/sensebox/lasercut/tree/paulas-drafts/Layouts"
        target="_blank"
        rel="noreferrer"
      >
        {t("Source layouts · paulas-drafts")}
      </a>
    </>
  );
  return (
    <div className="panel-cutout-workspace unified-cutout-workspace">
      <div className="panel-selector">
        <label className="select-label">
          {t("Panel / divider")}
          <select
            value={q.id}
            onChange={(e) => {
              setPanel(e.target.value);
              setSelected([]);
              setCustomDraft((draft) => (draft ? { ...draft, panel: e.target.value } : null));
            }}
          >
            {all.map((q) => (
              <option key={q.id} value={q.id}>
                {q.level ? q.name : t(q.name)}
                {t(" · ")}
                {t(q.w.toFixed(1))}
                {t(" × ")}
                {t(q.h.toFixed(1))}
                {t(" mm")}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="panel-cutout-stage">
        <CustomCutoutEditor
          embedded
          p={p}
          panel={q}
          key={(customDraft.id || "new") + draftRevision}
          initial={customDraft.id ? customDraft : undefined}
          inspectorTop={overview}
          inspectorContent={inspector}
          panelFeatures={items.filter((item) => item.id !== customDraft.id)}
          selectedFeatures={selectedItems.map((c) => c.id)}
          onSelectFeature={selectFeature}
          onMoveFeature={update}
          onCancel={resetDraft}
          onSave={(result) => {
            const id = customDraft.id || crypto.randomUUID();
            setP((s) => ({
              ...s,
              cutouts: customDraft.id
                ? (s.cutouts || []).map((c) => (c.id === id ? { ...c, ...result, panel: q.id } : c))
                : [...(s.cutouts || []), { ...result, id, panel: q.id }],
            }));
            setSelected([id]);
            resetDraft();
          }}
        />
      </div>
    </div>
  );
}
