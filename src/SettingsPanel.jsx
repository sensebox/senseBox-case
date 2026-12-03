import { t } from "./i18n";
import React from "react";
import { AlertTriangle, Box, Check, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { MeasureField } from "./NumberField";
import InsertOptions from "./InsertOptions";
import {
  DIMENSION_LIMITS,
  caseDimensions,
  dimensionOffsets,
  setCaseDimension,
  updateDimensionParameter,
} from "./caseDimensions";
import LevelEditor from "./LevelEditor";
import CutoutEditor from "./CutoutEditor";
import DividerLayout from "./DividerLayout";
import { levelsAvailable } from "./levelSupports";
import { magnets, selectedInsert, screwDiameter } from "./inserts";
import { cornerDimensions } from "./corner";
import { compartmentCount, dividerSegments } from "./geometry";
import { REFERENCE_CORNER_URL } from "./stl";
import {
  applyFabricationMode,
  fabricationMode,
  fabricationModes,
  printsPanels,
} from "./fabrication";

export const workflowSteps = [
  ["method", "Manufacturing", "Choose how you will make the case."],
  ["dimensions", "Dimensions", "Set the outer size, wall thickness and lid."],
  ["assembly", "Assembly & fit", "Choose fasteners and adjust the joints."],
  ["interior", "Interior", "Arrange dividers and optional horizontal levels."],
  ["components", "Components", "Place mounting patterns, holders and openings."],
  ["export", "Review & export", "Check the model and download your fabrication files."],
];

// Settings whose change should keep the chosen outer/inner envelope fixed.
const ENVELOPE_KEYS = ["thickness", "printedWallThickness", "lid"];

export default function SettingsPanel({
  p,
  setP,
  tab,
  setTab,
  setView,
  projectRevision,
  dimensionMode = "outer",
  setDimensionMode,
  errors = [],
  onShowPreview,
}) {
  const index = Math.max(
    0,
    workflowSteps.findIndex(([id]) => id === tab),
  );
  const [, title, description] = workflowSteps[index];
  const next = workflowSteps[index + 1];

  const update = (key, value) =>
    setP((s) =>
      ENVELOPE_KEYS.includes(key)
        ? updateDimensionParameter(s, dimensionMode, key, value)
        : { ...s, [key]: value },
    );
  // A MeasureField bound to one design parameter.
  const field = (key, label, min = 0, max = 1000, step = 0.1) => (
    <MeasureField
      key={key}
      label={label}
      min={min}
      max={max}
      step={step}
      value={p[key]}
      onValueChange={(value) => update(key, value)}
    />
  );
  const steps = {
    method: MethodStep,
    dimensions: DimensionsStep,
    assembly: p.laserOnly ? FingerJointStep : CornerStep,
    interior: InteriorStep,
    components: ComponentsStep,
    export: ExportSettingsStep,
  };
  const Step = steps[workflowSteps[index][0]];

  return (
    <aside className="settings-panel">
      <nav className="workflow-nav" aria-label={t("Case creation steps")}>
        <ol>
          {workflowSteps.map(([id, label], i) => (
            <li key={id}>
              <button
                type="button"
                aria-current={tab === id ? "step" : undefined}
                className={tab === id ? "active" : i < index ? "done" : ""}
                onClick={() => setTab(id)}
              >
                <span className="step-index">{i < index ? <Check size={13} /> : i + 1}</span>
                <span className="step-label">{t(label)}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="controls" key={tab}>
        <p className="step-count">{t(`Step ${index + 1} of ${workflowSteps.length}`)}</p>
        <h2>{t(title)}</h2>
        <p className="step-description">{t(description)}</p>
        <Step
          p={p}
          setP={setP}
          update={update}
          field={field}
          setView={setView}
          dimensionMode={dimensionMode}
          setDimensionMode={setDimensionMode}
          projectRevision={projectRevision}
        />
      </div>
      <IssueSummary errors={errors} onReview={() => setTab("export")} />
      <div className="workflow-actions">
        {onShowPreview && (
          <button type="button" className="show-preview" onClick={onShowPreview}>
            <Eye size={16} />
            {t("Preview")}
          </button>
        )}
        <button
          type="button"
          disabled={index === 0}
          className="back-button"
          onClick={() => setTab(workflowSteps[index - 1][0])}
          aria-label={t("Previous step")}
        >
          <ChevronLeft size={16} />
          <span>{t("Previous step")}</span>
        </button>
        {next && (
          <button type="button" className="primary-button" onClick={() => setTab(next[0])}>
            <span>
              {t("Next")}: {t(next[1])}
            </span>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </aside>
  );
}

function IssueSummary({ errors, onReview }) {
  if (!errors.length)
    return (
      <p className="issue-summary is-ok" role="status">
        <Check size={15} />
        {t("No problems found")}
      </p>
    );
  return (
    <details className="issue-summary" role="alert">
      <summary>
        <AlertTriangle size={15} />
        {t(errors.length === 1 ? "1 problem to fix" : `${errors.length} problems to fix`)}
      </summary>
      <ul>
        {errors.map((e) => (
          <li key={e}>{t(e)}</li>
        ))}
      </ul>
      <button type="button" className="text-button" onClick={onReview}>
        {t("Show in Review & export")}
      </button>
    </details>
  );
}

function MethodStep({ p, setP, setView }) {
  const mode = fabricationMode(p);
  return (
    <>
      <fieldset className="method-options">
        <legend>{t("Fabrication method")}</legend>
        {fabricationModes.map((m) => (
          <label key={m.id} className={"method-option" + (mode === m.id ? " selected" : "")}>
            <input
              type="radio"
              name="fabrication-method"
              value={m.id}
              checked={mode === m.id}
              onChange={() => {
                setP((s) => applyFabricationMode(s, m.id));
                setView("assembly");
              }}
            />
            <span className="method-title">{t(m.label)}</span>
            <span className="method-description">{t(m.description)}</span>
            <span className="method-tools">
              {m.tools.map((tool) => (
                <span key={tool}>{t(tool)}</span>
              ))}
            </span>
          </label>
        ))}
      </fieldset>
      <p className="hint">
        {t(
          "You can change the manufacturing method at any time. Your dimensions and component placements are kept.",
        )}
      </p>
    </>
  );
}

function DimensionsStep({ p, setP, update, field, dimensionMode, setDimensionMode }) {
  const outer = dimensionMode === "outer";
  const dimensions = caseDimensions(p)[dimensionMode],
    offsets = dimensionOffsets(p);
  // Limits are defined for the stored (outer width/depth, inner height) values.
  const dimensionField = (axis, label, min, max) => {
    const offset = axis === "height" ? (outer ? offsets.height : 0) : outer ? 0 : -offsets[axis];
    return (
      <MeasureField
        key={dimensionMode + axis}
        label={label}
        min={Math.max(0.1, min + offset)}
        max={max + offset}
        step={0.1}
        value={Number(dimensions[axis].toFixed(6))}
        onValueChange={(value) =>
          setP((current) => setCaseDimension(current, dimensionMode, axis, value))
        }
      />
    );
  };
  const insert = selectedInsert(p);
  return (
    <>
      <div className="section-label">{t("Case size")}</div>
      <div className="segmented" role="radiogroup" aria-label={t("Dimension reference")}>
        {[
          ["outer", "Outer dimensions"],
          ["inner", "Inner dimensions"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={dimensionMode === value}
            onClick={() => setDimensionMode?.(value)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {dimensionField("width", outer ? "Overall width" : "Inner width", ...DIMENSION_LIMITS.width)}
      {dimensionField("depth", outer ? "Overall depth" : "Inner depth", ...DIMENSION_LIMITS.depth)}
      {dimensionField(
        "height",
        outer ? "Case height (total)" : "Inner height",
        ...DIMENSION_LIMITS.height,
      )}
      <p className="hint">
        {t(
          outer
            ? "Total height includes the base and, when enabled, the lid."
            : "Inner height is measured above the base, up to the lid or the open rim.",
        )}
      </p>
      <label className="toggle">
        <input type="checkbox" checked={p.lid} onChange={(e) => update("lid", e.target.checked)} />
        {t("Include lid")}
      </label>
      <div className="section-label">{t("Material thickness")}</div>
      {field("thickness", printsPanels(p) ? "Base / lid thickness" : "Sheet thickness", 1, 12)}
      {printsPanels(p) && (
        <>
          {field("printedWallThickness", "Printed wall thickness", 0.6, 12, 0.1)}
          <p className="hint">
            {t(
              "Straight walls use this exact thickness. Fused walls align with the base edges; thinner walls create more interior space. Slide-in walls retain their corner-groove inset. Corner posts remain thicker to support the inserts.",
            )}
          </p>
        </>
      )}
      <details className="settings-details">
        <summary>{t("Advanced dimensions")}</summary>
        {field("chamfer", "Base / lid chamfer", 0, 30)}
        {insert?.magnet ? (
          <p className="hint">
            {t("Magnet pockets: Ø ")}
            {screwDiameter(p).toFixed(2)}
            {t(" × ")}
            {insert.pocketDepth}
            {t(" mm, not cut through. Change the fastening in Assembly & fit.")}
          </p>
        ) : insert ? (
          <p className="hint">
            {t("Screw holes: Ø ")}
            {screwDiameter(p).toFixed(2)}
            {t(" mm, matched to ")}
            {t(insert.name)}
            {t(". Change the insert in Assembly & fit.")}
          </p>
        ) : (
          <>
            {field("hole", "Corner screw hole Ø", 1, 10)}
            {field("inset", "Reference screw inset", 2, 20)}
          </>
        )}
        <p className="hint">
          {t("Actual screw inset: ")}
          {cornerDimensions(p).screwInset.toFixed(2)}
          {t(" mm; follows corner thickness.")}
        </p>
      </details>
    </>
  );
}

function FingerJointStep({ p, field }) {
  return (
    <>
      <div className="section-label">{t("FINGER JOINTS")}</div>
      {field("fingerWidth", "Target finger width", p.thickness * 2, 100, 1)}
      <p className="hint">
        {t(
          "All parts are laser cut. Interlocking wall fingers and base/lid slots share the same joint spacing. Glue the body joints; leave the slotted lid unglued to lift it off. Test the kerf and fit on scrap material first.",
        )}
      </p>
    </>
  );
}

/** Magnets for the case joints: a pair at each fastened corner of the base and lid. */
const magnetCount = (p) => (p.fullPrint ? 0 : 8) + (p.lid ? 8 : 0);

function CornerStep({ p, update, field }) {
  const insert = selectedInsert(p),
    cd = cornerDimensions(p);
  return (
    <>
      <div className="section-label">{t("Printed corners")}</div>
      <label className="select-label">
        {t("Corner fastening")}
        <select value={p.insert} onChange={(e) => update("insert", e.target.value)}>
          <option value="none">{t("None / original screw bores")}</option>
          {magnets.map((m) => (
            <option key={m.id} value={m.id}>
              {t(m.name)}
            </option>
          ))}
          <InsertOptions showSize />
        </select>
      </label>
      {insert?.printed && (
        <>
          {field("cornerScrewLength", "Corner screw length", 4, 40, 1)}
          {field("threadTolerance", "Thread radial allowance", 0, 0.4, 0.05)}
          <p className="hint">
            {t(
              "Screw length is measured under the head. The plate thickness is subtracted to set printed thread engagement. Fine threads need a test print.",
            )}
          </p>
        </>
      )}
      {insert?.magnet && (
        <p className="hint">
          {t("Snap-fit pockets: Ø ")}
          {cd.bore.toFixed(2)}
          {t(" × ")}
          {cd.endDepth.toFixed(2)}
          {t(" mm. ")}
          {t(
            p.fullPrint
              ? "The body gets pockets under the lid, and the lid gets matching pockets on its inner face."
              : "Both ends of every corner get pockets, and the base and lid get matching pockets on their inner faces. The pockets do not go through the plate.",
          )}{" "}
          {!printsPanels(p) &&
            t(
              "On laser-cut sheets the pockets are on the blue engrave layer: engrave them 2.05 mm deep into the inner face.",
            )}{" "}
          {t("Magnets needed: ")}
          {magnetCount(p)}
          {t(". Fit them with opposite poles facing each other.")}
        </p>
      )}
      {insert && !insert.magnet && (
        <>
          <p className="hint">
            {t("Receiving bore: Ø ")}
            {cd.bore.toFixed(2)}
            {t(" mm. Pocket depth: ")}
            {cd.endDepth.toFixed(1)}
            {t(" mm at each end (insert length + 1 mm). Minimum wall allowance: ")}
            {insert.wall}
            {t(" mm.")}
          </p>
          {field("screwClearance", "Screw diametral clearance", 0, 1, 0.05)}
          <p className="hint">
            {t("Base and lid screw holes: Ø ")}
            {screwDiameter(p).toFixed(2)}
            {t(
              " mm. The configured corner size is retained when the bore fits. Only larger bores can grow the body; insert length changes pocket depth only. Presets follow the supplied chart; verify fit with your insert supplier and a test print.",
            )}
          </p>
        </>
      )}
      <details className="settings-details">
        <summary>{t("Corner geometry and fit")}</summary>
        <div className="source-card">
          <Box />
          <strong>{t("Your original corner")}</strong>
          <span>{t("340 triangles · 11 × 11 × 50 mm")}</span>
        </div>
        {field("cornerHoleOffset", "Hole inward offset", 0, 10, 0.1)}
        <p className="hint">
          {t(
            "Moves all corner insert pockets and matching base/lid screw holes inward along both axes. Centre distance from the outer edges: ",
          )}
          {cd.screwInset.toFixed(2)}
          {t(" mm. Set to 0 for the original position.")}
        </p>
        {field("cornerSize", "Reference body size", 6, 30)}
        {field("cornerClearance", "Panel groove clearance", 0, 1, 0.05)}
        <p className="hint">
          {t("Actual footprint: ")}
          {cd.footprint.toFixed(2)} × {cd.footprint.toFixed(2)}
          {t(" mm. Groove width: ")}
          {cd.slot.toFixed(2)}
          {t(" mm.")}
        </p>
        {field("overlap", "Reference end setback", 1, 29)}
        <p className="hint">
          {t("Actual panel setback: ")}
          {cd.setback.toFixed(2)}
          {t(" mm.")}
        </p>
        <p className="hint">
          {t(
            "Panel grooves follow printed wall thickness in printed modes, or sheet thickness in laser mode, plus groove clearance. The body grows around them. End features follow the selected insert depth, or 7 mm for original bores.",
          )}
        </p>
        <div className="callout">
          {t(
            "Insert selection fixes receiving bore diameter and depth. Reference body size sets the minimum supporting structure; groove width stays matched to the sheet. Test one corner to check your printer’s fit.",
          )}
        </div>
        <a className="text-link" href={REFERENCE_CORNER_URL} download>
          {t("Download original STL")}
        </a>
      </details>
    </>
  );
}

function InteriorStep({ p, setP, update, field }) {
  const tabs = p.wallTabs || dividerSegments(p).some((s) => s.span);
  return (
    <>
      <details className="settings-details" open>
        <summary>{t("Vertical dividers")}</summary>
        <p className="hint">
          {t(
            "Position dividers and choose full length or stop at a perpendicular divider to create differently sized compartments. Add tabs to locate and secure both ends in matching wall slots.",
          )}
        </p>
        <DividerLayout p={p} setP={setP} />
        <div className="compartments">
          <strong>{compartmentCount(p)}</strong>
          <span>{t("compartments")}</span>
        </div>
        {field("divThickness", "Divider thickness", 1, 10)}
        {field("divHeight", "Divider height", 5, 500)}
        {!p.fullPrint && (
          <>
            {field("clearance", "Joint / end clearance", 0, 2)}
            <label className="toggle">
              <input
                type="checkbox"
                checked={p.wallTabs}
                onChange={(e) => update("wallTabs", e.target.checked)}
              />
              {t("Attach to walls with laser-cut tabs")}
            </label>
            {tabs && (
              <>
                {field("tabHeight", "Tab height", 1, 30)}
                {field("tabInset", "Tab end margin", 1, 30)}
                <div className="callout">
                  {t(
                    "Two tabs per connected end slide into matching slots. Wall tabs follow wall thickness; partial-divider tabs follow divider thickness. Assemble the divider grid, fit the walls over the tabs, then secure the case corners. Use adhesive if you need permanent retention.",
                  )}
                </div>
              </>
            )}
          </>
        )}
        <p className="hint">
          {t(
            "Partial dividers connect to their supporting divider with two tabs and matching slots, even when wall tabs are disabled. All dividers use the same thickness. X dividers slot down from the top; Y dividers slot up from the bottom. Wall slots are included in the SVG when wall attachment is enabled.",
          )}
        </p>
      </details>
      {levelsAvailable(p) ? (
        <details className="settings-details">
          <summary>{t("Horizontal levels")}</summary>
          <LevelEditor p={p} setP={setP} />
        </details>
      ) : (
        !!p.levels?.length && (
          <div className="callout">
            <p>
              {t(
                "This manufacturing method does not support levels. Change the method or remove the existing levels to continue.",
              )}
            </p>
            <button
              type="button"
              onClick={() =>
                setP((s) => ({
                  ...s,
                  levels: [],
                  cutouts: (s.cutouts || []).filter((c) => !c.panel.startsWith("level-")),
                }))
              }
            >
              {t("Remove incompatible levels")}
            </button>
          </div>
        )
      )}
    </>
  );
}

function ComponentsStep({ p, setP, projectRevision }) {
  return <CutoutEditor key={projectRevision} p={p} setP={setP} />;
}

function ExportSettingsStep({ p, field }) {
  const laserParts = !printsPanels(p) || p.levels?.some((l) => l.fabrication === "laser");
  return (
    <>
      <p className="hint">
        {t(
          "Review any dimension warnings, then download all printed parts and the editable project together.",
        )}
      </p>
      {laserParts && (
        <>
          <div className="section-label">{t("Laser setup")}</div>
          {field("kerf", "Laser kerf", 0, 1, 0.01)}
          {field("gap", "Layout gap", 2, 30, 1)}
          <p className="hint">
            {t(
              "Outlines expand by half the kerf; holes and slots shrink by half per edge. Set kerf to 0 if your laser software already compensates. Chamfer compensation is approximate.",
            )}
          </p>
          <p className="hint">
            {t(
              "Exports use explicit millimetres, closed red cut paths, and blue engraving objects on a separate layer. Panels and dividers are separate downloads when thickness differs.",
            )}
          </p>
        </>
      )}
    </>
  );
}
