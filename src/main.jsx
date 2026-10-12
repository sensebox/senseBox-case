import { t, useLanguage } from "./i18n";
import CaseDimensionSummary from "./CaseDimensionSummary";
import BundleExport from "./BundleExport";
import SettingsPanel from "./SettingsPanel";
import { holders, holderMesh } from "./mcuHolder";
import { cornerPrintOrientation, levelsAvailable } from "./levelSupports";
import { printedSTL } from "./printedCase";
import {
  restoreProject,
  saveProject,
  deleteProject,
  newProjectId,
  latestProject,
  hasDraftChanges,
} from "./projectStorage";
import { outlineBounds } from "./baseplate";
import { removableWalls } from "./mixedWalls";
import PrintedExport from "./PrintedExport";
import ProjectControls from "./ProjectControls";
import { defaultMaterial } from "./material";
import { selectedInsert } from "./inserts";
import { engravingMarkup } from "./cutouts";
import MaterialExport from "./MaterialExport";
import Assembly from "./Assembly3D";
import React, { useMemo, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Box, Download, Layers, RotateCcw, Move3d, Check } from "lucide-react";
import {
  defaults,
  panels,
  svg,
  validate,
  cornerSTL,
  download,
  panelMarkup,
} from "./geometry";
import "./style.css";
function App() {
  const [screen, setScreen] = useState("design");
  const [dimensionMode, setDimensionMode] = useState("outer");
  const [language, setLanguage] = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const [restored] = useState(() => {
      try {
        return restoreProject(window.localStorage);
      } catch {
        return {
          project: null,
          error:
            "Browser storage is unavailable. Download your project to keep a copy.",
        };
      }
    }),
    [storageError, setStorageError] = useState(restored.error);
  const [library, setLibrary] = useState(
      restored.library || { projects: [], activeId: null },
    ),
    [projectId, setProjectId] = useState(
      () => restored.library?.activeId || newProjectId(),
    );
  const [name, setName] = useState(restored.project?.name || "Untitled case"),
    [material, setMaterial] = useState(
      restored.project?.material || defaultMaterial,
    ),
    [projectRevision, setProjectRevision] = useState(0),
    [printedState, setPrintedState] = useState(null);
  const [p, setP] = useState(restored.project?.design || defaults),
    [tab, setTab] = useState("method"),
    [view, setView] = useState("assembly"),
    [explode, setExplode] = useState(false),
    [showLid, setShowLid] = useState(false),
    [angle, setAngle] = useState(35),
    [notice, setNotice] = useState(""),
    [mesh, setMesh] = useState([]);
  let parts = useMemo(() => panels(p), [p]),
    errors = validate(p);
  useEffect(() => {
    fetch("/reference/corner.stl")
      .then((r) => r.arrayBuffer())
      .then((b) => {
        let d = new DataView(b),
          a = [];
        for (let i = 0; i < d.getUint32(80, true); i++)
          a.push(
            Array.from({ length: 3 }, (_, j) =>
              Array.from({ length: 3 }, (_, k) =>
                d.getFloat32(84 + i * 50 + 12 + j * 12 + k * 4, true),
              ),
            ),
          );
        setMesh(a);
      })
      .catch(() =>
        setNotice("Could not load the reference corner. Reload to try again."),
      );
  }, []);
  useEffect(() => {
    // Do not autosave the fallback design when browser projects could not be restored.
    if (
      restored.error &&
      p === defaults &&
      material === defaultMaterial &&
      name === "Untitled case" &&
      projectRevision === 0
    )
      return;
    try {
      setLibrary(
        saveProject(window.localStorage, projectId, name, p, material),
      );
      setStorageError("");
    } catch {
      setStorageError(
        "Autosave failed: browser storage may be unavailable or full, or project settings are invalid. Download your project to keep a copy.",
      );
    }
  }, [name, p, material, projectRevision, projectId]);
  function keepCurrentProject() {
    try {
      setLibrary(
        saveProject(window.localStorage, projectId, name, p, material),
      );
      setStorageError("");
      return true;
    } catch {
      setStorageError(
        "Could not save the current project. Download it before switching projects, then free browser storage or correct invalid settings.",
      );
      return false;
    }
  }
  function newProject(skipSave = false) {
    if (!skipSave && !keepCurrentProject()) return;
    setScreen("design");
    setProjectId(newProjectId());
    setName("Untitled case");
    setP({ ...defaults });
    setMaterial({ ...defaultMaterial });
    setPrintedState(null);
    setView("assembly");
    setTab("method");
    setExplode(false);
    setShowLid(false);
    setProjectRevision((v) => v + 1);
    setAngle((a) => a + 45);
    setNotice("New project started.");
  }
  function openProject(project, id = newProjectId(), skipSave = false) {
    if (!skipSave && !keepCurrentProject()) return;
    setScreen("design");
    setProjectId(id);
    setP(project.design);
    setMaterial(project.material);
    setName(project.name);
    setView("assembly");
    setTab("method");
    setPrintedState(null);
    setProjectRevision((v) => v + 1);
    setNotice(`Opened ${project.name}.`);
  }
  function removeProject(id) {
    try {
      const next = deleteProject(window.localStorage, id);
      setLibrary(next);
      setStorageError("");
      if (id === projectId) {
        const entry = next.projects.find((p) => p.id === next.activeId);
        if (entry) openProject(latestProject(entry), entry.id, true);
        else newProject(true);
      }
    } catch {
      setStorageError(
        "Could not delete the project. Browser storage is unavailable.",
      );
    }
  }
  function saveVersion() {
    try {
      const next = saveProject(
        window.localStorage,
        projectId,
        name,
        p,
        material,
        { createVersion: true },
      );
      setLibrary(next);
      setStorageError("");
      setNotice(
        `Saved version ${next.projects.find((entry) => entry.id === projectId).versions.length}.`,
      );
    } catch {
      setStorageError(
        "Could not save this version. Check project settings and browser storage. Download your project to keep a copy.",
      );
    }
  }
  function restoreVersion(entry, version) {
    if (!keepCurrentProject()) return;
    if (
      hasDraftChanges(entry) &&
      !window.confirm(
        t(
          "Replace the working draft with this version? Save a version first if you want to keep these draft changes.",
        ),
      )
    )
      return;
    try {
      const project = version.project;
      const next = saveProject(
        window.localStorage,
        entry.id,
        project.name,
        project.design,
        project.material,
      );
      setLibrary(next);
      setStorageError("");
      openProject(project, entry.id, true);
      setNotice(
        `Restored version ${version.number} to the working draft. Use Save version to create a new version.`,
      );
    } catch {
      setStorageError(
        "Could not restore this version. Browser storage is unavailable or full.",
      );
    }
  }
  const printed = printedState?.design === p ? printedState.result : null;
  const printError = printedState?.design === p ? printedState.error : null;
  useEffect(() => {
    if (
      (!p.fullPrint &&
        !p.printedPanels &&
        !p.levels?.length &&
        !selectedInsert(p)?.printed) ||
      errors.length ||
      p.laserOnly
    )
      return;
    let worker;
    const timer = setTimeout(() => {
      worker = new Worker(new URL("./printedCase.worker.js", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => setPrintedState({ design: p, ...data });
      worker.onerror = () =>
        setPrintedState({
          design: p,
          error: "Could not generate the printed case. Reload and try again.",
        });
      worker.postMessage(p);
    }, 150);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [p]);
  async function exportCorner() {
    try {
      download(
        (levelsAvailable(p) && p.levels?.length) || selectedInsert(p)?.printed
          ? printedSTL(cornerPrintOrientation(printed.levelCorner))
          : await cornerSTL(p),
        "corner-" + p.height + "mm.stl",
        "model/stl",
      );
      setNotice(
        "Corner STL downloaded. Print four copies; rotate each into position.",
      );
    } catch {
      setNotice("Download failed. Please try again.");
    }
  }
  return (
    <>
      <header>
        <a
          className="brand"
          href="https://sensebox.de"
          target="_blank"
          rel="noreferrer"
          aria-label={t("senseBox website")}
        >
          <img src="/brand/sensebox-logo.svg" alt="senseBox" />
          <span className="product-name">{t(":case")}</span>
        </a>
        <div className="header-tools">
          <span className="header-caption">{t("Case configurator")}</span>
          <label className="language-picker">
            <span>{t("Language")}</span>
            <select
              aria-label={t("Language")}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="en">English</option>
              <option value="de">Deutsch</option>
            </select>
          </label>
        </div>
      </header>
      <div className="app-toolbar">
        <ProjectControls
          onSaveVersion={saveVersion}
          onNew={newProject}
          storageError={storageError}
          name={name}
          setName={setName}
          p={p}
          material={material}
          onOpen={openProject}
          projects={library.projects}
          activeId={projectId}
          onSelect={(entry) => openProject(latestProject(entry), entry.id)}
          onDelete={removeProject}
          onRestore={restoreVersion}
        />
        <button
          className="reset"
          title={t("Reset design")}
          aria-label={t("Reset design")}
          onClick={() => {
            setP(defaults);
            setNotice("Default dimensions restored.");
          }}
        >
          <RotateCcw size={15} />
          <span>{t("Reset design")}</span>
        </button>
      </div>
      <main
        className={
          "app-main screen-" + screen + (tab === "export" ? " is-review" : "")
        }
      >
        <SettingsPanel
          dimensionMode={dimensionMode}
          setDimensionMode={setDimensionMode}
          p={p}
          setP={setP}
          tab={tab}
          setTab={(value) => {
            setTab(value);
            setScreen(value === "export" ? "preview" : "design");
            if (value === "export") setView("assembly");
          }}
          setView={setView}
          projectRevision={projectRevision}
        />
        <section className="workspace">
          <div className="preview-screen">
            <div className="viewer">
              <div className="viewer-bar">
                <div className="view-tabs">
                  <button
                    className={view === "assembly" ? "selected" : ""}
                    onClick={() => setView("assembly")}
                  >
                    <Box size={16} />
                    {t("Assembly")}
                  </button>
                  {!p.fullPrint && (
                    <button
                      className={view === "panels" ? "selected" : ""}
                      onClick={() => setView("panels")}
                    >
                      <Layers size={16} />
                      {t("Cut layout")}
                    </button>
                  )}
                </div>
                <span className="unit-tag">{t("MILLIMETRES")}</span>
              </div>
              <CaseDimensionSummary p={p} mode={dimensionMode} />
              {view === "assembly" ? (
                <Assembly
                  printed={printed}
                  p={p}
                  mesh={mesh}
                  angle={angle}
                  explode={explode}
                  showLid={showLid}
                />
              ) : (
                <div className="layout-view">
                  {parts.map((q) => (
                    <div className="panel-preview" key={q.id}>
                      <svg
                        viewBox={`${outlineBounds(q).x - 2} ${outlineBounds(q).y - 2} ${outlineBounds(q).w + 4} ${outlineBounds(q).h + 4}`}
                      >
                        <g
                          fill="#f4f4f4"
                          stroke="#46752f"
                          strokeWidth=".3"
                          dangerouslySetInnerHTML={{
                            __html: panelMarkup(q, { ...p, kerf: 0 }),
                          }}
                        />
                        <g
                          fill="none"
                          stroke="#0000ff"
                          strokeWidth=".3"
                          dangerouslySetInnerHTML={{
                            __html: engravingMarkup(q, p),
                          }}
                        />
                      </svg>
                      <span>
                        {q.level ? q.name : t(q.name)}{" "}
                        <b>
                          {t(outlineBounds(q).w.toFixed(1))}
                          {t(" × ")}
                          {t(outlineBounds(q).h.toFixed(1))}
                        </b>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="viewer-bottom">
                <span>
                  <i className="legend-panel" />
                  {t("Panels")}
                  <i className="legend-corner" />
                  {t("Printed corners")}
                  <i className="legend-divider" />
                  {t("Dividers")}
                </span>
                {view === "assembly" && (
                  <div>
                    {p.lid && (
                      <label className="explode">
                        <input
                          type="checkbox"
                          checked={showLid}
                          onChange={(e) => setShowLid(e.target.checked)}
                        />
                        {t(" Lid")}
                      </label>
                    )}
                    <label className="explode">
                      <input
                        type="checkbox"
                        checked={explode}
                        onChange={(e) => setExplode(e.target.checked)}
                      />{" "}
                      {t(p.fullPrint ? "Lift lid" : "Explode")}
                    </label>
                    <button
                      aria-label={t("Reset 3D view")}
                      title={t("Reset 3D view")}
                      onClick={() => setAngle((a) => a + 45)}
                    >
                      <Move3d size={17} />
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="stats">
              <div>
                <span>
                  {t(
                    p.fullPrint
                      ? "CASE BODY"
                      : p.printedPanels
                        ? "PRINTED PANELS"
                        : "LASER PARTS",
                  )}
                </span>
                <strong>
                  {t(
                    p.fullPrint
                      ? 1
                      : parts.filter((q) =>
                          p.printedPanels
                            ? !q.level || q.printedLevel
                            : !q.printedLevel,
                        ).length,
                  )}
                  <small>{t(p.fullPrint ? " fused part" : " panels")}</small>
                </strong>
              </div>
              <div>
                <span>{t("PRINTED PARTS")}</span>
                <strong>
                  {t(
                    (!p.fullPrint && !p.printedPanels
                      ? holders(p).length * 2
                      : 0) +
                      (p.laserOnly
                        ? 0
                        : p.fullPrint
                          ? (p.lid ? 2 : 1) + removableWalls(p).length
                          : p.printedPanels
                            ? parts.filter((q) => !q.level || q.printedLevel)
                                .length + 4
                            : 4 + parts.filter((q) => q.printedLevel).length),
                  )}
                  <small>
                    {t(
                      p.fullPrint || p.printedPanels || holders(p).length
                        ? " parts"
                        : " corners",
                    )}
                  </small>
                </strong>
              </div>
            </div>
          </div>
          <section
            className="exports-screen"
            hidden={tab !== "export"}
            aria-label={t("Downloads")}
          >
            <div className="export-heading" id="exports">
              <div>
                <h2>{t("Ready for the workshop")}</h2>
                <p>
                  {t(
                    p.printedPanels
                      ? "Print separate panels, install their inserts, then assemble the corners."
                      : p.fullPrint
                        ? "Download the fused body and separate lid as STL files."
                        : "Choose a material size and download each cutting sheet at 1:1 scale.",
                  )}
                </p>
              </div>
              <span className="pill">
                {t(errors.length ? "CHECK DIMENSIONS" : "LIVE GEOMETRY")}
              </span>
            </div>
            {errors.length > 0 && (
              <div className="errors" role="alert">
                {errors.map((e) => (
                  <p key={e}>{t(e)}</p>
                ))}
              </div>
            )}
            <BundleExport
              p={p}
              name={name}
              material={material}
              printed={printed}
              disabled={
                !!errors.length ||
                !!printError ||
                !!(
                  (p.fullPrint ||
                    p.printedPanels ||
                    (levelsAvailable(p) && p.levels?.length) ||
                    selectedInsert(p)?.printed) &&
                  !printed
                )
              }
            />
            {p.fullPrint || p.printedPanels ? (
              <PrintedExport
                p={p}
                name={name}
                printed={errors.length ? null : printed}
                error={printError}
                busy={!errors.length && !printed && !printError}
              />
            ) : (
              <MaterialExport
                material={material}
                setMaterial={setMaterial}
                p={p}
                disabled={!!errors.length}
              />
            )}{" "}
            {holders(p).length > 0 && !p.fullPrint && !p.printedPanels && (
              <section className="material-export">
                <h2>{t("MCU-S2 acrylic plate holder")}</h2>
                <p>
                  {t(
                    "Print one pair of rails per holder placement and attach them to the baseplate. The reference has no fixing holes. Preserve the rail spacing shown in the assembly and leave room to slide in the acrylic plate.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    download(
                      printedSTL(holderMesh()),
                      "MCUs2_Acryl_holder.stl",
                      "model/stl",
                    )
                  }
                >
                  {t("Download holder rails · STL")}
                </button>
              </section>
            )}{" "}
            {!p.printedPanels &&
              levelsAvailable(p) &&
              p.levels?.some((l) => l.fabrication === "printed") && (
                <section className="material-export">
                  <h2>{t("Printed level plates")}</h2>
                  <p>
                    {t("Print each plate flat, with insert bosses facing up.")}
                  </p>
                  <div className="downloads">
                    {p.levels
                      .filter((l) => l.fabrication === "printed")
                      .map((l) => (
                        <button
                          type="button"
                          key={l.id}
                          disabled={
                            !!errors.length ||
                            !printed?.panels?.["level-" + l.id]
                          }
                          onClick={() =>
                            download(
                              printedSTL(printed.panels["level-" + l.id]),
                              (l.name || "level").replace(
                                /[^a-zA-Z0-9_-]/g,
                                "_",
                              ) + ".stl",
                              "model/stl",
                            )
                          }
                        >
                          <span className="export-icon dark">
                            <Box />
                          </span>
                          <div>
                            <strong>
                              {l.name || t("Printed level plate")}
                            </strong>
                            <span>
                              {t("STL · print flat · bosses facing up")}
                            </span>
                          </div>
                          <Download size={18} />
                        </button>
                      ))}
                  </div>
                  {printError && <p role="alert">{t(printError)}</p>}
                </section>
              )}{" "}
            {levelsAvailable(p) && !!p.levels?.length && (
              <p className="hint">
                {t(
                  "Levels rest on integrated corner ledges. Shelf screw holes and ledge pockets follow the selected shelf insert. Without inserts, use M3 plastic-compatible screws, plate thickness + 2 mm long. Updated corner STLs are oriented lengthwise with the outer corner on the bed. Ledge slopes account for this orientation; no separate brackets are needed.",
                )}
              </p>
            )}{" "}
            {!p.fullPrint && !p.laserOnly && (
              <div className="downloads">
                <button
                  disabled={
                    !!errors.length ||
                    !mesh.length ||
                    !!(
                      ((levelsAvailable(p) && p.levels?.length) ||
                        selectedInsert(p)?.printed) &&
                      !printed?.levelCorner
                    )
                  }
                  onClick={exportCorner}
                >
                  <span className="export-icon dark">
                    <Box />
                  </span>
                  <div>
                    <strong>{t("Printed corner")}</strong>
                    <span>{t("STL · print 4 copies")}</span>
                  </div>
                  <Download size={18} />
                </button>
              </div>
            )}
            {!p.fullPrint && !p.printedPanels && (
              <details className="part-list">
                <summary>
                  {t("Individual panel downloads ")}
                  <span>
                    {parts.length}
                    {t(" parts")}
                  </span>
                </summary>
                {parts
                  .filter((q) => !q.printedLevel)
                  .map((q) => (
                    <div key={q.id}>
                      <span>{q.level ? q.name : t(q.name)}</span>
                      <span>
                        {t(outlineBounds(q).w.toFixed(1))}
                        {t(" × ")}
                        {t(outlineBounds(q).h.toFixed(1))}
                        {t(" × ")}
                        {t(q.axis ? p.divThickness : p.thickness)}
                        {t(" mm")}
                      </span>
                      <button
                        disabled={!!errors.length}
                        onClick={() =>
                          download(svg(p, q.id), q.id + ".svg", "image/svg+xml")
                        }
                        aria-label={t("Download " + q.name)}
                      >
                        <Download size={16} />
                      </button>
                    </div>
                  ))}
              </details>
            )}
            <p className="note">
              {t(
                "3D shows nominal dimensions, including the cutouts and divider joints. Test one corner with a small panel offcut before fabricating the full set.",
              )}
            </p>
          </section>
        </section>
      </main>
      {notice && (
        <div className="notice" role="status">
          <Check size={16} />
          {t(notice)}
          <button onClick={() => setNotice("")} aria-label={t("Dismiss")}>
            {t("×")}
          </button>
        </div>
      )}
      <footer className="app-footer">
        <span>{t("senseBox:case / digital fabrication")}</span>
        <span>{t("All geometry is generated in your browser.")}</span>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
