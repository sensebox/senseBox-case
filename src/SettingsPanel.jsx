import { t } from "./i18n";
import React from "react";
import { Box, ChevronLeft, ChevronRight } from "lucide-react";
import NumberField from "./NumberField";
import {
  caseDimensions,
  dimensionOffsets,
  setCaseDimension,
  updateDimensionParameter,
} from "./caseDimensions";
import LevelEditor from "./LevelEditor";
import CutoutEditor from "./CutoutEditor";
import DividerLayout from "./DividerLayout";
import { levelsAvailable } from "./levelSupports";
import { metricScrews } from "./threads";
import { inserts, selectedInsert, screwDiameter } from "./inserts";
import { cornerDimensions } from "./corner";
import { compartmentCount, dividerSegments } from "./geometry";
export const workflowSteps = [
  ["method", "Manufacturing", "Choose how you will make the case."],
  ["dimensions", "Dimensions", "Set the outer size, wall thickness and lid."],
  ["assembly", "Assembly & fit", "Choose fasteners and adjust the joints."],
  ["interior", "Interior", "Arrange dividers and optional horizontal levels."],
  ["components", "Components", "Place mounting patterns, holders and openings."],
  ["export", "Review & export", "Check the model and download your fabrication files."],
];
export default function SettingsPanel({
  p,
  setP,
  tab,
  setTab,
  setView,
  projectRevision,
  dimensionMode = "outer",
  setDimensionMode,
}) {
  const index = Math.max(
    0,
    workflowSteps.findIndex((s) => s[0] === tab),
  );
  const update = (key, value) =>
    setP((s) =>
      ["thickness", "printedWallThickness", "lid"].includes(key)
        ? updateDimensionParameter(s, dimensionMode, key, value)
        : { ...s, [key]: value },
    );
  const dimensions = caseDimensions(p)[dimensionMode],
    offsets = dimensionOffsets(p);
  const dimensionField = (axis, label, min, max) => {
    const offset =
      axis === "height"
        ? dimensionMode === "outer"
          ? offsets.height
          : 0
        : dimensionMode === "inner"
          ? -offsets[axis]
          : 0;
    return (
      <label className="field" key={dimensionMode + axis}>
        <span>{t(label)}</span>
        <div>
          <NumberField
            min={Math.max(0.1, min + offset)}
            max={max + offset}
            step={0.1}
            value={Number(dimensions[axis].toFixed(6))}
            onValueChange={(value) =>
              setP((current) => setCaseDimension(current, dimensionMode, axis, value))
            }
          />
          <span>mm</span>
        </div>
      </label>
    );
  };
  const field = (key, label, min = 0, max = 1000, step = 0.1) => (
    <label className="field" key={key}>
      <span>{t(label)}</span>
      <div>
        <NumberField
          min={min}
          max={max}
          step={step}
          value={p[key]}
          onValueChange={(value) => update(key, value)}
        />
        <span>{t("mm")}</span>
      </div>
    </label>
  );
  return (
    <aside className="settings-panel">
      <div className="sidebar-top">
        <h2>{t("Create your case")}</h2>
        <span>
          {t(index + 1)}
          {t(" / ")}
          {workflowSteps.length}
        </span>
      </div>
      <nav className="workflow-nav" aria-label={t("Case creation steps")}>
        {workflowSteps.map(([id, label], i) => (
          <button
            type="button"
            key={id}
            aria-current={tab === id ? "step" : undefined}
            className={tab === id ? "active" : ""}
            onClick={() => setTab(id)}
          >
            <span>{t(i + 1)}</span>
            {t(label)}
          </button>
        ))}
      </nav>
      <div className="controls" key={tab}>
        <h2>{t(workflowSteps[index][1])}</h2>
        <p className="step-description">{t(workflowSteps[index][2])}</p>
        {tab === "method" && (
          <>
            <label className="select-label fabrication-mode">
              {t("Fabrication method")}
              <select
                value={
                  p.laserOnly
                    ? "laser"
                    : p.mixedWalls
                      ? "mixed"
                      : p.fullPrint
                        ? "printed"
                        : p.printedPanels
                          ? "panels"
                          : "hybrid"
                }
                onChange={(e) => {
                  setP((s) => ({
                    ...s,
                    laserOnly: e.target.value === "laser",
                    fullPrint: ["printed", "mixed"].includes(e.target.value),
                    mixedWalls: e.target.value === "mixed",
                    printedPanels: e.target.value === "panels",
                    ...(["panels", "mixed"].includes(e.target.value) && s.cornerClearance === 0
                      ? { cornerClearance: 0.2 }
                      : {}),
                  }));
                  setView("assembly");
                }}
              >
                <option value="laser">{t("Laser-cut only — finger joints")}</option>
                <option value="hybrid">{t("Laser-cut panels + printed corners")}</option>
                <option value="panels">{t("3D printed panels + slide-in corners")}</option>
                <option value="mixed">{t("Fused body + slide-in walls with cutouts")}</option>
                <option value="printed">{t("Fully 3D printed body + separate lid")}</option>
              </select>
            </label>
            <p className="hint">
              {t(
                "You can change the manufacturing method at any time. Your dimensions and component placements are kept.",
              )}
            </p>
          </>
        )}
        {tab === "dimensions" && (
          <>
            <div className="section-label">{t("01 / ENVELOPE")}</div>
            <label className="select-label">
              {t("Dimension reference")}
              <select value={dimensionMode} onChange={(e) => setDimensionMode(e.target.value)}>
                <option value="outer">{t("Outer dimensions")}</option>
                <option value="inner">{t("Inner dimensions")}</option>
              </select>
            </label>
            {dimensionField(
              "width",
              dimensionMode === "outer" ? "Overall width" : "Inner width",
              40,
              800,
            )}
            {dimensionField(
              "depth",
              dimensionMode === "outer" ? "Overall depth" : "Inner depth",
              40,
              600,
            )}
            {dimensionField(
              "height",
              dimensionMode === "outer" ? "Case height (total)" : "Inner height",
              16,
              500,
            )}
            <p className="hint">
              {t(
                dimensionMode === "outer"
                  ? "Total height includes the base and, when enabled, the lid."
                  : "Inner height is measured above the base, up to the lid or the open rim.",
              )}
            </p>
            <div className="section-label">{t("02 / PANELS")}</div>
            {t(
              field(
                "thickness",
                p.fullPrint || p.printedPanels ? "Base / lid thickness" : "Sheet thickness",
                1,
                12,
              ),
            )}
            {(p.fullPrint || p.printedPanels) && (
              <>
                {t(field("printedWallThickness", "Printed wall thickness", 0.6, 12, 0.1))}
                <p className="hint">
                  {t(
                    "Straight walls use this exact thickness. Fused walls align with the base edges; thinner walls create more interior space. Slide-in walls retain their corner-groove inset. Corner posts remain thicker to support the inserts.",
                  )}
                </p>
              </>
            )}
            <details className="settings-details">
              <summary>{t("Advanced dimensions")}</summary>
              {t(field("chamfer", "Base / lid chamfer", 0, 30))}
              {selectedInsert(p) ? (
                <p className="hint">
                  {t("Screw holes: Ø ")}
                  {t(screwDiameter(p).toFixed(2))}
                  {t(" mm, matched to ")}
                  {t(selectedInsert(p).name)}
                  {t(". Change the insert in Assembly & fit.")}
                </p>
              ) : (
                <>
                  {t(field("hole", "Corner screw hole Ø", 1, 10))}
                  {t(field("inset", "Reference screw inset", 2, 20))}
                </>
              )}
              <p className="hint">
                {t("Actual screw inset: ")}
                {t(cornerDimensions(p).screwInset.toFixed(2))}
                {t(" mm; follows corner thickness.")}
              </p>
            </details>
            <label className="toggle">
              <input
                type="checkbox"
                checked={p.lid}
                onChange={(e) => update("lid", e.target.checked)}
              />
              {t(" Include lid")}
            </label>
          </>
        )}
        {tab === "assembly" && p.laserOnly && (
          <>
            {p.laserOnly && (
              <>
                <div className="section-label">{t("FINGER JOINTS")}</div>
                {t(field("fingerWidth", "Target finger width", p.thickness * 2, 100, 1))}
                <p className="hint">
                  {t(
                    "All parts are laser cut. Interlocking wall fingers and base/lid slots share the same joint spacing. Glue the body joints; leave the slotted lid unglued to lift it off. Test the kerf and fit on scrap material first.",
                  )}
                </p>
              </>
            )}
          </>
        )}
        {tab === "assembly" && !p.laserOnly && (
          <>
            <div className="section-label">{t("01 / PRINTED CORNER")}</div>
            <label className="select-label">
              {t("Corner fastening")}
              <select value={p.insert} onChange={(e) => update("insert", e.target.value)}>
                <option value="none">{t("None / original screw bores")}</option>
                {inserts.map((insert) => (
                  <option key={insert.id} value={insert.id}>
                    {t(insert.name)}
                    {t(" · Ø ")}
                    {t(insert.d3)}
                    {t(" × ")}
                    {insert.length}
                    {t(" mm")}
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
            {selectedInsert(p)?.printed && (
              <>
                {t(field("cornerScrewLength", "Corner screw length", 4, 40, 1))}
                {t(field("threadTolerance", "Thread radial allowance", 0, 0.4, 0.05))}
                <p className="hint">
                  {t(
                    "Screw length is measured under the head. The plate thickness is subtracted to set printed thread engagement. Fine threads need a test print.",
                  )}
                </p>
              </>
            )}
            {selectedInsert(p) && (
              <>
                <p className="hint">
                  {t("Receiving bore: Ø ")}
                  {t(cornerDimensions(p).bore.toFixed(2))}
                  {t(" mm. Pocket depth: ")}
                  {t(cornerDimensions(p).endDepth.toFixed(1))}
                  {t(" mm at each end (insert length + 1 mm). Minimum wall allowance: ")}
                  {t(selectedInsert(p).wall)}
                  {t(" mm.")}
                </p>
                {t(field("screwClearance", "Screw diametral clearance", 0, 1, 0.05))}
                <p className="hint">
                  {t("Base and lid screw holes: Ø ")}
                  {t(screwDiameter(p).toFixed(2))}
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
              {t(field("cornerHoleOffset", "Hole inward offset", 0, 10, 0.1))}
              <p className="hint">
                {t(
                  "Moves all corner insert pockets and matching base/lid screw holes inward along both axes. Centre distance from the outer edges: ",
                )}
                {t(cornerDimensions(p).screwInset.toFixed(2))}
                {t(" mm. Set to 0 for the original position.")}
              </p>
              {t(field("cornerSize", "Reference body size", 6, 30))}
              {t(field("cornerClearance", "Panel groove clearance", 0, 1, 0.05))}
              <p className="hint">
                {t("Actual footprint: ")}
                {t(cornerDimensions(p).footprint.toFixed(2))}
                {t(" × ")}
                {t(cornerDimensions(p).footprint.toFixed(2))}
                {t(" mm. Groove width: ")}
                {t(cornerDimensions(p).slot.toFixed(2))}
                {t(" mm.")}
              </p>
              {t(field("overlap", "Reference end setback", 1, 29))}
              <p className="hint">
                {t("Actual panel setback: ")}
                {t(cornerDimensions(p).setback.toFixed(2))}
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
              <a className="text-link" href="/reference/corner.stl" download>
                {t("Download original STL")}
              </a>
            </details>
          </>
        )}
        {tab === "interior" && (
          <details className="settings-details" open>
            <summary>{t("Vertical dividers")}</summary>
            <div className="section-label">{t("01 / INTERNAL GRID")}</div>
            <p className="hint">
              {t(
                "Position dividers and choose full length or stop at a perpendicular divider to create differently sized compartments. Add tabs to locate and secure both ends in matching wall slots.",
              )}
            </p>
            <DividerLayout p={p} setP={setP} />
            {t(field("divThickness", "Divider thickness", 1, 10))}
            {t(field("divHeight", "Divider height", 5, 500))}
            {!p.fullPrint && (
              <>
                {t(field("clearance", "Joint / end clearance", 0, 2))}
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={p.wallTabs}
                    onChange={(e) => update("wallTabs", e.target.checked)}
                  />
                  {t(" Attach to walls with laser-cut tabs")}
                </label>
                {(p.wallTabs || dividerSegments(p).some((s) => s.span)) && (
                  <>
                    {t(field("tabHeight", "Tab height", 1, 30))}
                    {t(field("tabInset", "Tab end margin", 1, 30))}
                    <div className="callout">
                      {t(
                        "Two tabs per connected end slide into matching slots. Wall tabs follow wall thickness; partial-divider tabs follow divider thickness. Assemble the divider grid, fit the walls over the tabs, then secure the case corners. Use adhesive if you need permanent retention.",
                      )}
                    </div>
                  </>
                )}
              </>
            )}
            <div className="compartments">
              <strong>{t(compartmentCount(p))}</strong>
              <span>{t("compartments")}</span>
            </div>
            <p className="hint">
              {t(
                "Partial dividers connect to their supporting divider with two tabs and matching slots, even when wall tabs are disabled. All dividers use the same thickness. X dividers slot down from the top; Y dividers slot up from the bottom. Wall slots are included in the SVG when wall attachment is enabled.",
              )}
            </p>
          </details>
        )}
        {tab === "interior" && levelsAvailable(p) && (
          <details className="settings-details">
            <summary>{t("Horizontal levels")}</summary>
            <LevelEditor p={p} setP={setP} />
          </details>
        )}{" "}
        {tab === "components" && <CutoutEditor key={projectRevision} p={p} setP={setP} />}{" "}
        {tab === "export" &&
          ((!p.fullPrint && !p.printedPanels) ||
            p.levels?.some((l) => l.fabrication === "laser")) && (
            <>
              <div className="section-label">{t("01 / LASER SETUP")}</div>
              {t(field("kerf", "Laser kerf", 0, 1, 0.01))}
              {t(field("gap", "Layout gap", 2, 30, 1))}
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
        {tab === "interior" && !levelsAvailable(p) && !!p.levels?.length && (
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
        )}
        {tab === "export" && (
          <>
            <p className="hint">
              {t(
                "Review any dimension warnings, then download all printed parts and the editable project together.",
              )}
            </p>
          </>
        )}
      </div>
      <div className="workflow-actions">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setTab(workflowSteps[index - 1][0])}
        >
          <ChevronLeft size={16} />
          {t("Previous step")}
        </button>
        <button
          type="button"
          disabled={index === workflowSteps.length - 1}
          onClick={() => setTab(workflowSteps[index + 1][0])}
        >
          {t("Next")}
          <ChevronRight size={16} />
        </button>
      </div>
    </aside>
  );
}
