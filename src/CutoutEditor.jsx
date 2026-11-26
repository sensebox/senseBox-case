import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { t } from "./i18n";
import PanelEditor from "./PanelEditor";
import ComponentLibrary from "./ComponentLibrary";
import FeatureInspector, { panelLabel } from "./FeatureInspector";
import { alignShapes } from "./cutoutEditing";
import { holderDefinition } from "./mcuHolder";
import { cornerDimensions } from "./corner";
import { printedThread } from "./threads";
import { bossSettings } from "./mountingBosses";
import { definition, extras, validateCutouts } from "./cutouts";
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

function PanelCutoutDialog({ p, setP, initialPanel, onClose }) {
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
    [selected, setSelected] = useState([]),
    // null in place mode; {} for a new custom cutout; the cutout itself when editing one.
    [draft, setDraft] = useState(null),
    [draftRevision, setDraftRevision] = useState(0),
    [importError, setImportError] = useState("");
  const all = panels({ ...p, kerf: 0 }),
    q = all.find((x) => x.id === panel) || all[0],
    items = (p.cutouts || []).filter((c) => c.panel === q.id),
    selectedItems = items.filter((c) => selected.includes(c.id));
  const drawing = draft !== null;
  useEffect(() => {
    onDrawingChange?.(drawing);
  }, [drawing]);

  const setCutouts = (fn) => setP((s) => ({ ...s, cutouts: fn(s.cutouts || []) }));
  function update(id, patch) {
    setCutouts((cutouts) =>
      cutouts.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        // Keep automatically sized bosses in step with printed-thread engagement.
        const thread = printedThread(
          next.mountInsert,
          next.screwLength ?? 8,
          next.clampedThickness ?? 2,
          next.threadTolerance ?? 0.15,
        );
        if (thread && ["screwLength", "clampedThickness", "mountInsert"].some((k) => k in patch)) {
          const previous = bossSettings(c),
            automatic =
              !c.bossHeight || (previous && Math.abs(c.bossHeight - (previous.depth + 1)) < 1e-6);
          next.bossHeight = automatic
            ? thread.depth + 1
            : Math.max(next.bossHeight || 0, thread.depth + 1);
        }
        return next;
      }),
    );
  }
  // New components go to the panel centre, stepping aside from anything already there.
  function freeSpot(at = { x: q.w / 2, y: q.h / 2 }) {
    let { x, y } = at;
    for (let i = 0; i < 10 && items.some((c) => Math.hypot(c.x - x, c.y - y) < 1); i++) {
      x += 10;
      y += 10;
    }
    return { x: +x.toFixed(2), y: +y.toFixed(2) };
  }
  function insert(item) {
    setCutouts((cutouts) => [...cutouts, item]);
    setSelected([item.id]);
  }
  function add(type, at) {
    if (type === holderDefinition.id && q.id !== "base") return;
    const d = definition(type);
    if (!d) return;
    const item = { id: crypto.randomUUID(), type, panel: q.id, ...freeSpot(at), rotation: 0 };
    if (!d.paths)
      Object.assign(item, {
        width: d.width,
        height: d.height,
        clearance: extras.includes(d) || d.attachment ? 0 : 0.3,
        ...(type === "keyhole-mount" ? { slotWidth: 3 } : {}),
        ...(d.count ? { count: d.count, spacing: d.spacing } : {}),
        ...(d.engrave ? { text: "senseBox" } : {}),
      });
    insert(item);
  }
  async function importFile(file) {
    setImportError("");
    try {
      if (file.size > 500000) throw new Error("SVG is too large (maximum 500 KB).");
      const { importSVG } = await import("./svgImport");
      const imported = importSVG(await file.text());
      insert({
        ...imported,
        id: crypto.randomUUID(),
        name: file.name.slice(0, 200),
        panel: q.id,
        ...freeSpot(),
        rotation: 0,
      });
    } catch (error) {
      setImportError(error.message || "Could not import SVG.");
    }
  }
  function duplicate(c) {
    insert({ ...c, id: crypto.randomUUID(), x: c.x + 5, y: c.y + 5 });
  }
  function remove(c) {
    setCutouts((cutouts) => cutouts.filter((item) => item.id !== c.id));
    setSelected((ids) => ids.filter((id) => id !== c.id));
  }
  function select(id, extend = false) {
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
  function featureKeyDown(e) {
    const cmd = e.metaKey || e.ctrlKey,
      key = e.key.toLowerCase();
    if (cmd && key === "a") {
      e.preventDefault();
      setSelected(items.map((c) => c.id));
      return;
    }
    if (!selectedItems.length) return;
    if (e.key === "Escape") {
      // Clear the selection first; a second Escape closes the dialog.
      e.preventDefault();
      e.stopPropagation();
      setSelected([]);
    } else if (["Delete", "Backspace"].includes(e.key)) {
      e.preventDefault();
      selectedItems.forEach(remove);
    } else if (cmd && key === "d") {
      e.preventDefault();
      selectedItems.forEach(duplicate);
    } else {
      const direction = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[e.key];
      if (!direction) return;
      e.preventDefault();
      const distance = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      for (const c of selectedItems)
        update(c.id, {
          x: +(c.x + direction[0] * distance).toFixed(2),
          y: +(c.y + direction[1] * distance).toFixed(2),
        });
    }
  }
  function startDrawing(existing = {}) {
    setSelected([]);
    setDraft(existing);
    setDraftRevision((v) => v + 1);
  }
  function saveDrawing(result) {
    const id = draft.id || crypto.randomUUID();
    setCutouts((cutouts) =>
      draft.id
        ? cutouts.map((c) => (c.id === id ? { ...c, ...result, panel: q.id } : c))
        : [...cutouts, { ...result, id, panel: q.id }],
    );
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
        onSelectFeature={select}
        onMoveFeature={update}
        onFeatureKeyDown={featureKeyDown}
        onDropComponent={add}
        library={
          <ComponentLibrary
            panel={q}
            onAdd={add}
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
            onSelect={select}
            update={update}
            duplicate={duplicate}
            remove={remove}
            align={(axis) =>
              setCutouts((cutouts) =>
                alignShapes(
                  cutouts,
                  selectedItems.map((c) => c.id),
                  axis,
                ),
              )
            }
            onEditShapes={startDrawing}
          />
        }
      />
    </div>
  );
}
