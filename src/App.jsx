import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { t, useLanguage } from "./i18n.js";
import SettingsPanel from "./ui/SettingsPanel.jsx";
import ProjectControls from "./ui/ProjectControls.jsx";
import Viewer from "./ui/Viewer.jsx";
import { ExportPanel } from "./ui/ExportPanel.jsx";
import { defaults, panels, validate } from "./model/geometry.js";
import { loadReferenceCorner, readTriangles } from "./print/meshes.js";
import { needsPrintedGeometry } from "./model/fabrication.js";
import { useProjectLibrary } from "./project/useProjectLibrary.js";
import { usePrintedGeometry } from "./print/usePrintedGeometry.js";
import { IconButton } from "./ui/controls.jsx";
import { asset } from "./assets.js";

const NOTICE_MS = 5000;

// Inside a text field the browser's own undo applies to what is being typed.
const editsText = (el) =>
  el?.isContentEditable ||
  el?.tagName === "TEXTAREA" ||
  (el?.tagName === "INPUT" && !["checkbox", "radio", "range", "button"].includes(el.type));

export default function App() {
  const [language, setLanguage] = useLanguage();
  const [tab, setTab] = useState("method"),
    [view, setView] = useState("assembly"),
    [dimensionMode, setDimensionMode] = useState("outer"),
    // On narrow screens only one pane is visible at a time.
    [pane, setPane] = useState("settings"),
    [notice, setNotice] = useState(""),
    [mesh, setMesh] = useState([]);

  const project = useProjectLibrary({
    notify: setNotice,
    onSwitch: () => {
      setTab("method");
      setView("assembly");
      setPane("settings");
    },
  });
  const p = project.design,
    setP = project.setDesign;
  const parts = useMemo(() => panels(p), [p]);
  const errors = useMemo(() => validate(p), [p]);
  const geometry = usePrintedGeometry(p, needsPrintedGeometry(p) && !errors.length);

  // Ctrl+Z / ⌘Z undoes design changes; Ctrl+Shift+Z, ⌘⇧Z or Ctrl+Y redoes them.
  const { undo, redo } = project;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || editsText(e.target)) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && !(key === "y" && !e.shiftKey)) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    loadReferenceCorner()
      .then((bytes) => setMesh(readTriangles(bytes)))
      .catch(() => setNotice("Could not load the reference corner. Reload to try again."));
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  function goToStep(step) {
    setTab(step);
    if (step === "export") {
      setView("assembly");
      setPane("preview");
    }
  }

  const reviewing = tab === "export";
  return (
    <>
      <header className="app-header">
        <a
          className="brand"
          href="https://sensebox.de"
          target="_blank"
          rel="noreferrer"
          aria-label={t("senseBox website")}
        >
          <img src={asset("brand/sensebox-logo.svg")} alt="senseBox" />
          <span className="product-name">{t(":case")}</span>
        </a>
        <ProjectControls
          name={project.name}
          setName={project.setName}
          p={p}
          material={project.material}
          storageError={project.storageError}
          projects={project.projects}
          activeId={project.projectId}
          onSaveVersion={project.saveVersion}
          onUndo={project.canUndo ? undo : null}
          onRedo={project.canRedo ? redo : null}
          onNew={() => project.newProject()}
          onOpen={(opened) => project.openProject(opened)}
          onSelect={project.selectProject}
          onDelete={project.removeProject}
          onRestore={project.restoreVersion}
          onReset={() => {
            setP(defaults);
            setNotice("Default dimensions restored.");
          }}
        />
        <label className="language-picker">
          <span className="visually-hidden">{t("Language")}</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="en">English</option>
            <option value="de">Deutsch</option>
          </select>
        </label>
      </header>
      <main className={`app-main pane-${pane}` + (reviewing ? " is-review" : "")}>
        <SettingsPanel
          p={p}
          setP={setP}
          tab={tab}
          setTab={goToStep}
          setView={setView}
          projectRevision={project.revision}
          dimensionMode={dimensionMode}
          setDimensionMode={setDimensionMode}
          errors={errors}
          onShowPreview={() => setPane("preview")}
        />
        <section className="workspace">
          <Viewer
            key={project.revision}
            p={p}
            setP={setP}
            editable={!reviewing}
            parts={parts}
            mesh={mesh}
            printed={geometry.printed}
            busy={geometry.busy}
            errors={errors}
            view={view}
            setView={setView}
            dimensionMode={dimensionMode}
            onShowSettings={() => setPane("settings")}
          />
          {reviewing && (
            <ExportPanel
              p={p}
              name={project.name}
              material={project.material}
              setMaterial={project.setMaterial}
              parts={parts}
              errors={errors}
              mesh={mesh}
              printed={geometry.printed}
              printError={geometry.error}
              busy={geometry.busy}
              notify={setNotice}
            />
          )}
        </section>
      </main>
      {notice && (
        <div className="notice" role="status">
          <Check size={16} />
          {t(notice)}
          <IconButton icon={X} label={t("Dismiss")} onClick={() => setNotice("")} />
        </div>
      )}
    </>
  );
}
