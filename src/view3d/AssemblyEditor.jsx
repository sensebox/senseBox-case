import { useContext, useState, createContext } from "react";
import { Blocks, Cpu, PenTool, Scaling, X } from "lucide-react";
import { t } from "../i18n.js";
import ComponentLibrary, { dragSource } from "../ui/ComponentLibrary.jsx";
import FeatureInspector from "../ui/FeatureInspector.jsx";
import { boardModels } from "../cutouts/electronics.js";
import { holderDefinition } from "../cutouts/mcuHolder.js";
import { enclosureTypes, magnetLabel } from "../cutouts/enclosures.js";
import { PanelCutoutDialog } from "../ui/CutoutEditor.jsx";
import { useComponentEditing } from "../ui/useComponentEditing.js";
import { catalog } from "../cutouts/cutouts.js";
import { panels } from "../model/geometry.js";
import { Button, IconButton } from "../ui/controls.jsx";

/** Shared between the lazily loaded 3D view and the editing overlay inside it. */
export const AssemblyContext = createContext({ thumbnails: {}, placeAtCentre: null });

/**
 * Editing state for the 3D view: which components are selected, which panel is
 * active, and the callbacks the 3D canvas calls for picks, drags and drops.
 */
export function useAssemblyEditor(p, setP) {
  const edit = useComponentEditing(p, setP),
    [activePanel, setActivePanel] = useState(null),
    [resizing, setResizing] = useState(false),
    [hovered, setHovered] = useState(null);
  const all = panels({ ...p, kerf: 0 }),
    cutouts = p.cutouts || [],
    selectedItems = cutouts.filter((c) => edit.selected.includes(c.id)),
    panelId = selectedItems[0]?.panel ?? activePanel,
    q = all.find((x) => x.id === panelId) || null;
  const canvas = {
    selected: edit.selected,
    resizing,
    hovered,
    onResize(size) {
      setP((s) => ({ ...s, ...size }));
    },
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
    onDrop(id, type, at, model) {
      const target = all.find((x) => x.id === id);
      if (target && edit.add(target, type, at, model)) setActivePanel(id);
    },
    onKeyDown: (e) =>
      edit.handleKey(
        e,
        cutouts.filter((c) => c.panel === q?.id),
      ),
  };
  return {
    edit,
    all,
    q,
    selectedItems,
    setActivePanel,
    canvas,
    resizing,
    setResizing,
    setHovered,
  };
}

// Mounting patterns without a 3D model still appear in the toolbox, as plain tiles.
const modelPatterns = new Set(boardModels.map((m) => m.pattern));
const plainPatterns = catalog.patterns.filter((d) => !modelPatterns.has(d.id));

/** Floating toolbox and inspector card shown over the 3D view. */
export function AssemblyEditor({ p, setP, editor }) {
  const { edit, q, selectedItems, canvas } = editor;
  const { thumbnails, placeAtCentre } = useContext(AssemblyContext);
  const [toolboxOpen, setToolboxOpen] = useState(false),
    [notice, setNotice] = useState(""),
    [dialogPanel, setDialogPanel] = useState(null);
  const items = q ? (p.cutouts || []).filter((c) => c.panel === q.id) : [];
  const close = () => {
    edit.setSelected([]);
    editor.setActivePanel(null);
  };
  // Clicking a tool places it on the panel in the middle of the view; the
  // holder only fits the base, so it always goes there.
  function place(type, model) {
    setNotice("");
    if (type === holderDefinition.id) canvas.onDrop("base", type);
    else if (!placeAtCentre?.(type, model))
      setNotice(
        "Turn the case so a panel is in the middle of the view, or drag the part onto a panel.",
      );
  }
  const tile = (type, label, detail, model) => (
    <Button
      key={model || type}
      className="toolbox-tile"
      data-preset={type}
      data-model={model}
      {...dragSource(type, model)}
      onClick={() => place(type, model)}
    >
      <span className="toolbox-picture" aria-hidden="true">
        {thumbnails[model] ? (
          <img src={thumbnails[model]} alt="" draggable={false} />
        ) : (
          <Cpu size={26} />
        )}
      </span>
      <span>{t(label)}</span>
      {detail && <small>{t(detail)}</small>}
    </Button>
  );
  return (
    <>
      <div className="edit-toolbar">
        <Button
          icon={Blocks}
          iconSize={16}
          className={toolboxOpen ? "selected" : ""}
          aria-pressed={toolboxOpen}
          aria-controls="assembly-toolbox"
          onClick={() => setToolboxOpen((v) => !v)}
        >
          {t("Toolbox")}
        </Button>
        <Button
          icon={Scaling}
          iconSize={16}
          className={editor.resizing ? "selected" : ""}
          aria-pressed={editor.resizing}
          title={t("Drag the orange arrows to change width, depth and height.")}
          onClick={() => editor.setResizing((v) => !v)}
        >
          {t("Resize case")}
        </Button>
      </div>
      {editor.resizing && (
        <p className="resize-hint" role="status">
          {t("Drag the orange arrows to change width, depth and height. Hold Alt for 0.1 mm.")}
        </p>
      )}
      {toolboxOpen && (
        <aside className="assembly-library" id="assembly-toolbox" aria-label={t("Toolbox")}>
          <header>
            <h2>{t("Toolbox")}</h2>
            <IconButton icon={X} label={t("Close")} onClick={() => setToolboxOpen(false)} />
          </header>
          <p className="library-intro">
            {t(
              "Drag a part onto any panel of the case. Click to place it on the panel in the middle of the view.",
            )}
          </p>
          {notice && (
            <p className="callout" role="status">
              {t(notice)}
            </p>
          )}
          <section>
            <h3>{t("senseBox boards")}</h3>
            <div className="toolbox-grid">
              {boardModels.map((m) => tile(m.pattern, m.name, null, m.id))}
              {plainPatterns.map((d) => tile(d.id, d.name, "Holes only"))}
            </div>
          </section>
          <section>
            <h3>{t("Enclosures")}</h3>
            <div className="toolbox-grid">
              {enclosureTypes.map((e) => tile(e.id, e.name, magnetLabel(e), e.model))}
            </div>
          </section>
          <ComponentLibrary
            skip={["Boards & sensors", "Enclosures"]}
            intro={null}
            onAdd={(type) => place(type)}
          />
        </aside>
      )}
      {q && (
        <aside className="assembly-inspector" aria-label={t("Component settings")}>
          <IconButton icon={X} label={t("Close")} className="close-inspector" onClick={close} />
          <FeatureInspector
            p={p}
            setP={setP}
            q={q}
            items={items}
            selectedItems={selectedItems}
            edit={edit}
            onHover={editor.setHovered}
            onEditShapes={() => setDialogPanel(q.id)}
          />
          <Button icon={PenTool} className="open-2d" onClick={() => setDialogPanel(q.id)}>
            {t("Open in 2D editor")}
          </Button>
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
