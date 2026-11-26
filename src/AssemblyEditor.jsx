import React, { useState } from "react";
import { PenTool, Plus, X } from "lucide-react";
import { t } from "./i18n";
import ComponentLibrary from "./ComponentLibrary";
import FeatureInspector, { panelLabel } from "./FeatureInspector";
import { PanelCutoutDialog } from "./CutoutEditor";
import { useComponentEditing } from "./useComponentEditing";
import { validateCutouts } from "./cutouts";
import { cornerDimensions } from "./corner";
import { panels } from "./geometry";

/**
 * Editing state for the 3D view: which components are selected, which panel is
 * active, and the callbacks the 3D canvas calls for picks, drags and drops.
 */
export function useAssemblyEditor(p, setP) {
  const edit = useComponentEditing(p, setP),
    [activePanel, setActivePanel] = useState(null);
  const all = panels({ ...p, kerf: 0 }),
    cutouts = p.cutouts || [],
    selectedItems = cutouts.filter((c) => edit.selected.includes(c.id)),
    panelId = selectedItems[0]?.panel ?? activePanel,
    q = all.find((x) => x.id === panelId) || null;
  const canvas = {
    selected: edit.selected,
    activePanel: q?.id ?? null,
    onSelect(id, extend = false) {
      const c = cutouts.find((x) => x.id === id);
      // A selection stays on one panel so its settings and alignment make sense.
      if (c && selectedItems.some((s) => s.panel !== c.panel)) extend = false;
      edit.select(id, extend);
    },
    onPanel: setActivePanel,
    onMove(positions) {
      setP((s) => ({
        ...s,
        cutouts: (s.cutouts || []).map((c) => (positions[c.id] ? { ...c, ...positions[c.id] } : c)),
      }));
    },
    onDrop(id, type, at) {
      const target = all.find((x) => x.id === id);
      if (target && edit.add(target, type, at)) setActivePanel(id);
    },
    onKeyDown: (e) =>
      edit.handleKey(
        e,
        cutouts.filter((c) => c.panel === q?.id),
      ),
  };
  return { edit, all, q, selectedItems, setActivePanel, canvas };
}

/** Floating component drawer and inspector card shown over the 3D view. */
export default function AssemblyEditor({ p, setP, editor }) {
  const { edit, all, q, selectedItems, setActivePanel } = editor;
  const [libraryOpen, setLibraryOpen] = useState(false),
    [importError, setImportError] = useState(""),
    [dialogPanel, setDialogPanel] = useState(null);
  const target = q || all.find((x) => x.id === "front") || all[0],
    items = q ? (p.cutouts || []).filter((c) => c.panel === q.id) : [],
    selectedIds = selectedItems.map((c) => c.id);
  const close = () => {
    edit.setSelected([]);
    setActivePanel(null);
  };
  return (
    <>
      <div className="edit-toolbar">
        <button
          type="button"
          className={libraryOpen ? "selected" : ""}
          aria-pressed={libraryOpen}
          aria-controls="assembly-library"
          onClick={() => setLibraryOpen((v) => !v)}
        >
          <Plus size={16} />
          {t("Add component")}
        </button>
      </div>
      {libraryOpen && (
        <aside className="assembly-library" id="assembly-library" aria-label={t("Add component")}>
          <header>
            <label>
              {t("Add to")}
              <select
                value={target.id}
                onChange={(e) => {
                  edit.setSelected([]);
                  setActivePanel(e.target.value);
                }}
              >
                {all.map((x) => (
                  <option key={x.id} value={x.id}>
                    {panelLabel(x)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="icon-button"
              aria-label={t("Close")}
              title={t("Close")}
              onClick={() => setLibraryOpen(false)}
            >
              <X size={16} />
            </button>
          </header>
          <ComponentLibrary
            panel={target}
            onAdd={(type) => {
              if (edit.add(target, type)) setActivePanel(target.id);
            }}
            onDraw={() => setDialogPanel(target.id)}
            onImport={async (file) => {
              setImportError("");
              try {
                await edit.importFile(target, file);
                setActivePanel(target.id);
              } catch (error) {
                setImportError(error.message || "Could not import SVG.");
              }
            }}
            importError={importError}
          />
        </aside>
      )}
      {q && (
        <aside className="assembly-inspector" aria-label={t("Component settings")}>
          <button
            type="button"
            className="icon-button close-inspector"
            aria-label={t("Close")}
            title={t("Close")}
            onClick={close}
          >
            <X size={16} />
          </button>
          <FeatureInspector
            p={p}
            setP={setP}
            q={q}
            items={items}
            selectedItems={selectedItems}
            warnings={validateCutouts(q, p, cornerDimensions(p))}
            onSelect={(id, extend) => edit.select(id, extend)}
            update={edit.update}
            duplicate={edit.duplicate}
            remove={edit.remove}
            align={(axis) => edit.align(selectedIds, axis)}
            center={(axis) => edit.center(q, selectedIds, axis)}
            onEditShapes={() => setDialogPanel(q.id)}
          />
          <button type="button" className="open-2d" onClick={() => setDialogPanel(q.id)}>
            <PenTool size={15} />
            {t("Open in 2D editor")}
          </button>
        </aside>
      )}
      {dialogPanel && (
        <PanelCutoutDialog
          p={p}
          setP={setP}
          initialPanel={dialogPanel}
          onClose={() => setDialogPanel(null)}
        />
      )}
    </>
  );
}
