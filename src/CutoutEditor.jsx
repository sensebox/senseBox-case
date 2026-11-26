import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { t } from "./i18n";
import PanelEditor from "./PanelEditor";
import ComponentLibrary from "./ComponentLibrary";
import FeatureInspector, { panelLabel } from "./FeatureInspector";
import { cornerDimensions } from "./corner";
import { validateCutouts } from "./cutouts";
import { useComponentEditing } from "./useComponentEditing";
import { panels } from "./geometry";

const countOn = (p, id) => (p.cutouts || []).filter((c) => c.panel === id).length;

/** Components step: overview per panel and the entry point into the editor. */
export default function CutoutEditor({ p, setP }) {
  const [openAt, setOpenAt] = useState(null);
  const all = panels({ ...p, kerf: 0 });
  const total = (p.cutouts || []).length;
  return (
    <>
      <button
        type="button"
        className="primary-button open-editor"
        onClick={() => setOpenAt("front")}
      >
        <LayoutGrid size={18} />
        {t("Open component editor")}
      </button>
      <p className="hint">
        {t(
          "Place boards, cable openings, ventilation, mounting holes and engravings on any panel, or draw your own cutouts.",
        )}
      </p>
      <div className="section-label">
        {t("Panels")} · {total} {t(total === 1 ? "component" : "components")}
      </div>
      <ul className="panel-summary">
        {all.map((q) => {
          const count = countOn(p, q.id);
          return (
            <li key={q.id}>
              <button type="button" onClick={() => setOpenAt(q.id)}>
                <span>{panelLabel(q)}</span>
                <small className={count ? "has-items" : ""}>
                  {count ? `${count} ${t(count === 1 ? "component" : "components")}` : t("empty")}
                </small>
                <ChevronRight size={16} />
              </button>
            </li>
          );
        })}
      </ul>
      {openAt && (
        <PanelCutoutDialog
          p={p}
          setP={setP}
          initialPanel={openAt}
          onClose={() => setOpenAt(null)}
        />
      )}
    </>
  );
}

export function PanelCutoutDialog({ p, setP, initialPanel, onClose }) {
  const ref = useRef(null),
    drawing = useRef(false),
    titleId = useId();
  useEffect(() => {
    const previous = document.activeElement;
    ref.current.showModal();
    return () => previous?.focus();
  }, []);
  const close = () => {
    if (drawing.current && !window.confirm(t("Discard the unfinished custom cutout?"))) return;
    onClose();
  };
  return (
    <dialog
      className="custom-cutout-dialog panel-cutout-dialog"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header className="custom-cutout-header">
        <h2 id={titleId}>{t("Components & cutouts")}</h2>
        <p>{t("Changes are saved automatically.")}</p>
        <button type="button" className="primary-button" onClick={close}>
          {t("Done")}
        </button>
      </header>
      <PanelCutoutWorkspace
        p={p}
        setP={setP}
        initialPanel={initialPanel}
        onDrawingChange={(value) => (drawing.current = value)}
      />
    </dialog>
  );
}

export function PanelCutoutWorkspace({ p, setP, initialPanel = "front", onDrawingChange }) {
  const [panel, setPanel] = useState(initialPanel),
    // null in place mode; {} for a new custom cutout; the cutout itself when editing one.
    [draft, setDraft] = useState(null),
    [draftRevision, setDraftRevision] = useState(0),
    [importError, setImportError] = useState("");
  const edit = useComponentEditing(p, setP),
    { selected, setSelected } = edit;
  const all = panels({ ...p, kerf: 0 }),
    q = all.find((x) => x.id === panel) || all[0],
    items = (p.cutouts || []).filter((c) => c.panel === q.id),
    selectedItems = items.filter((c) => selected.includes(c.id)),
    selectedIds = selectedItems.map((c) => c.id);
  const drawing = draft !== null;
  useEffect(() => {
    onDrawingChange?.(drawing);
  }, [drawing]);

  async function importFile(file) {
    setImportError("");
    try {
      await edit.importFile(q, file);
    } catch (error) {
      setImportError(error.message || "Could not import SVG.");
    }
  }
  function startDrawing(existing = {}) {
    setSelected([]);
    setDraft(existing);
    setDraftRevision((v) => v + 1);
  }
  function saveDrawing(result) {
    const id = draft.id || crypto.randomUUID();
    setP((s) => ({
      ...s,
      cutouts: draft.id
        ? (s.cutouts || []).map((c) => (c.id === id ? { ...c, ...result, panel: q.id } : c))
        : [...(s.cutouts || []), { ...result, id, panel: q.id }],
    }));
    setDraft(null);
    setSelected([id]);
  }

  return (
    <div className="panel-cutout-workspace">
      <div className="panel-tabs" role="tablist" aria-label={t("Panel / divider")}>
        {all.map((x) => {
          const count = countOn(p, x.id);
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              data-panel={x.id}
              aria-selected={x.id === q.id}
              disabled={drawing && x.id !== q.id}
              title={`${x.w.toFixed(1)} × ${x.h.toFixed(1)} mm`}
              onClick={() => {
                setPanel(x.id);
                setSelected([]);
                setImportError("");
              }}
            >
              {panelLabel(x)}
              {count > 0 && <span className="count">{count}</span>}
            </button>
          );
        })}
      </div>
      <PanelEditor
        key={drawing ? `draw-${draftRevision}` : "place"}
        p={p}
        panel={q}
        drawing={drawing}
        initial={draft?.id ? draft : undefined}
        onSave={saveDrawing}
        onCancel={() => setDraft(null)}
        panelFeatures={items.filter((item) => item.id !== draft?.id)}
        selectedFeatures={selected}
        onSelectFeature={edit.select}
        onMoveFeature={edit.update}
        onFeatureKeyDown={(e) => edit.handleKey(e, items)}
        onDropComponent={(type, at) => edit.add(q, type, at)}
        library={
          <ComponentLibrary
            panel={q}
            onAdd={(type) => edit.add(q, type)}
            onDraw={() => startDrawing()}
            onImport={importFile}
            importError={importError}
          />
        }
        inspector={
          <FeatureInspector
            p={p}
            setP={setP}
            q={q}
            items={items}
            selectedItems={selectedItems}
            warnings={validateCutouts(q, p, cornerDimensions(p))}
            onSelect={edit.select}
            update={edit.update}
            duplicate={edit.duplicate}
            remove={edit.remove}
            align={(axis) => edit.align(selectedIds, axis)}
            rotate={(degrees) => edit.rotate(selectedIds, degrees)}
            onPanelChange={(id) => setPanel(id)}
            center={(axis) => edit.center(q, selectedIds, axis)}
            onEditShapes={startDrawing}
          />
        }
      />
    </div>
  );
}
