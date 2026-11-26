import React, { Suspense, lazy, useMemo, useState } from "react";
import { AlertTriangle, Box, Check, Layers, Loader2, Move3d } from "lucide-react";
import { t } from "./i18n";
import CaseDimensionSummary from "./CaseDimensionSummary";
import { outlineBounds } from "./baseplate";
import { engravingMarkup } from "./cutouts";
import { panelMarkup } from "./geometry";
import { partSummary } from "./fabrication";
import AssemblyEditor, { useAssemblyEditor } from "./AssemblyEditor";

// three.js is large; load the 3D view in its own chunk so settings render first.
const Assembly = lazy(() => import("./Assembly3D"));

/** 3D assembly and flat cut-layout preview with status and part counts. */
export default function Viewer({
  p,
  setP,
  editable = false,
  parts,
  mesh,
  printed,
  busy,
  errors,
  view,
  setView,
  dimensionMode,
  onShowSettings,
}) {
  const [explode, setExplode] = useState(false),
    [showLid, setShowLid] = useState(false),
    [angle, setAngle] = useState(35);
  const counts = partSummary(p, parts);
  const editor = useAssemblyEditor(p, setP),
    editing = editable && !!setP;
  const assembly = view === "assembly" || p.fullPrint;
  return (
    <section className="viewer" aria-label={t("Preview")}>
      <div className="viewer-bar">
        <div className="view-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={assembly}
            className={assembly ? "selected" : ""}
            onClick={() => setView("assembly")}
          >
            <Box size={16} />
            {t("Assembly")}
          </button>
          {!p.fullPrint && (
            <button
              role="tab"
              aria-selected={!assembly}
              className={!assembly ? "selected" : ""}
              onClick={() => setView("panels")}
            >
              <Layers size={16} />
              {t("Cut layout")}
            </button>
          )}
        </div>
        <CaseDimensionSummary p={p} mode={dimensionMode} />
        <ModelStatus errors={errors} busy={busy} />
      </div>
      {assembly ? (
        <Suspense
          fallback={
            <div className="three-view three-loading" role="status">
              <Loader2 size={20} className="spin" />
              {t("Loading 3D view…")}
            </div>
          }
        >
          <Assembly
            printed={printed}
            p={p}
            mesh={mesh}
            angle={angle}
            explode={explode}
            showLid={showLid}
            editor={editing ? editor.canvas : null}
          >
            {editing && <AssemblyEditor p={p} setP={setP} editor={editor} />}
          </Assembly>
        </Suspense>
      ) : (
        <CutLayout p={p} parts={parts} />
      )}
      <div className="viewer-bottom">
        <div className="legend">
          <span>
            <i className="legend-panel" />
            {t("Panels")}
          </span>
          <span>
            <i className="legend-corner" />
            {t("Printed corners")}
          </span>
          <span>
            <i className="legend-divider" />
            {t("Dividers")}
          </span>
          <span className="part-counts">
            {counts.sheet !== null && (
              <>
                <strong>{counts.sheet}</strong> {t("sheet parts")}
                {" · "}
              </>
            )}
            <strong>{counts.printed}</strong> {t("printed parts")}
          </span>
        </div>
        {assembly && (
          <div className="viewer-options">
            {p.lid && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showLid}
                  onChange={(e) => setShowLid(e.target.checked)}
                />
                {t("Lid")}
              </label>
            )}
            <label className="toggle">
              <input
                type="checkbox"
                checked={explode}
                onChange={(e) => setExplode(e.target.checked)}
              />
              {t(p.fullPrint ? "Lift lid" : "Explode")}
            </label>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Reset 3D view")}
              title={t("Reset 3D view")}
              onClick={() => setAngle((a) => a + 45)}
            >
              <Move3d size={17} />
            </button>
          </div>
        )}
        {onShowSettings && (
          <button type="button" className="primary-button show-settings" onClick={onShowSettings}>
            {t("Back to settings")}
          </button>
        )}
      </div>
    </section>
  );
}

function ModelStatus({ errors, busy }) {
  if (errors.length)
    return (
      <span className="model-status is-error" role="status">
        <AlertTriangle size={14} />
        {t(errors.length === 1 ? "1 problem to fix" : `${errors.length} problems to fix`)}
      </span>
    );
  if (busy)
    return (
      <span className="model-status is-busy" role="status">
        <Loader2 size={14} className="spin" />
        {t("Generating…")}
      </span>
    );
  return (
    <span className="model-status is-ok" role="status">
      <Check size={14} />
      {t("Ready to export")}
    </span>
  );
}

function CutLayout({ p, parts }) {
  const previews = useMemo(
    () =>
      parts.map((q) => ({
        q,
        b: outlineBounds(q),
        cut: panelMarkup(q, { ...p, kerf: 0 }),
        engrave: engravingMarkup(q, p),
      })),
    [p, parts],
  );
  return (
    <div className="layout-view">
      {previews.map(({ q, b, cut, engrave }) => (
        <figure className="panel-preview" key={q.id}>
          <svg viewBox={`${b.x - 2} ${b.y - 2} ${b.w + 4} ${b.h + 4}`}>
            <g
              fill="var(--panel-fill)"
              stroke="var(--panel-stroke)"
              strokeWidth=".3"
              dangerouslySetInnerHTML={{ __html: cut }}
            />
            <g
              fill="none"
              stroke="#0000ff"
              strokeWidth=".3"
              dangerouslySetInnerHTML={{ __html: engrave }}
            />
          </svg>
          <figcaption>
            {q.level ? q.name : t(q.name)}
            <b>
              {b.w.toFixed(1)} × {b.h.toFixed(1)} mm
            </b>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
