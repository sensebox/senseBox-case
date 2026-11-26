import React, { useEffect, useId, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  Copy,
  Hand,
  Maximize,
  MousePointer2,
  Redo2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cutoutSize } from "./cutouts";
import { isHolder } from "./mcuHolder";
import PlateDimensions from "./PlateDimensions";
import PanelBackdrop from "./PanelBackdrop";
import { panels } from "./geometry";
import { panelView, shapesOnPanel, panelCutoutPlacement } from "./panelCutoutEditing";
import { MeasureField } from "./NumberField";
import FreeformHandles from "./FreeformHandles";
import {
  cornerNode,
  pathShape,
  pathData,
  localNodes,
  editPathPoint,
  setPointMode,
  insertPathPoint,
  roundedNodes,
  primitiveNodes,
} from "./freeform";
import CutoutDimensions from "./CutoutDimensions";
import { t } from "./i18n";
import { shapeTypes, shapePoints, shapeBounds, generateCustomCutout } from "./customCutout";
import {
  fitCutoutView,
  moveShapes,
  resizeShape,
  alignShapes,
  editSelectionDimension,
} from "./cutoutEditing";
import { COMPONENT_MIME } from "./ComponentLibrary";

const SHAPE_MIME = "application/x-cutout-shape";
const MAX_SHAPES = 50;
const labels = {
  rectangle: "Rectangle",
  square: "Square",
  circle: "Circle",
  ellipse: "Ellipse",
  triangle: "Triangle",
  freeform: "Freeform path",
};
let ready;
async function geometryModule() {
  if (!ready)
    ready = Promise.all([import("manifold-3d"), import("manifold-3d/manifold.wasm?url")])
      .then(async ([module, url]) => {
        const wasm = await module.default({ locateFile: () => url.default });
        wasm.setup();
        return wasm;
      })
      .catch((error) => {
        ready = null;
        throw error;
      });
  return ready;
}

/**
 * Panel canvas of the component editor.
 *
 * Place mode (`drawing` false): shows the panel with its placed components,
 * which can be selected and dragged; the left and right columns are supplied
 * by the parent (`library`, `inspector`).
 *
 * Draw mode (`drawing` true): edits the shapes of one custom cutout. Placed
 * components are shown for reference only; the left column holds the shape
 * tools and the right column the shape settings.
 */
export default function PanelEditor({
  p,
  panel,
  drawing = false,
  initial,
  onSave,
  onCancel,
  library,
  inspector,
  panelFeatures = [],
  selectedFeatures = [],
  onSelectFeature,
  onMoveFeature,
  onFeatureKeyDown,
  onDropComponent,
}) {
  const [shapes, setShapes] = useState(() => (drawing ? shapesOnPanel(initial) : []));
  const [selected, setSelected] = useState(() => (shapes[0] ? [shapes[0].id] : [])),
    [name, setName] = useState(initial?.name || t("Custom cutout"));
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [view, setView] = useState(() => panelView(panel));
  const [pen, setPen] = useState(null),
    [nodeShape, setNodeShape] = useState(null),
    [pointIndex, setPointIndex] = useState(0),
    [rounding, setRounding] = useState(2);
  const [measureReference, setMeasureReference] = useState("centres");
  const [snap, setSnap] = useState(false),
    [pan, setPan] = useState(false),
    [, setHistoryVersion] = useState(0);
  const ref = useRef(null),
    drag = useRef(null),
    history = useRef({ past: [], future: [] }),
    shapesRef = useRef(shapes),
    mounted = useRef(false);
  const gridId = useId().replace(/:/g, ""),
    active = selected.length === 1 ? shapes.find((s) => s.id === selected[0]) : null;
  const rings = shapes.map(shapePoints),
    bounds = rings.length ? shapeBounds(rings) : { x: -20, y: -20, width: 40, height: 40 };
  const preview = fitCutoutView(shapes),
    gridStep = view.width > 400 ? 10 : view.width > 150 ? 5 : 1;
  const handleSize = view.width / 100,
    editingNodes = active?.kind === "freeform" && active.id === nodeShape && pen === null && !pan;
  const selectedNode = editingNodes ? localNodes(active)[pointIndex] : null;
  shapesRef.current = shapes;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setView(panelView(panel));
  }, [panel.id]);
  // While editing an existing cutout, show the panel without its old version.
  const contextP = { ...p, cutouts: (p.cutouts || []).filter((c) => c.id !== initial?.id) };
  const contextPanel = panels({ ...contextP, kerf: 0 }).find((q) => q.id === panel.id) || panel;
  function remember(before) {
    history.current.past = [...history.current.past.slice(-99), before];
    history.current.future = [];
    setHistoryVersion((v) => v + 1);
  }
  function change(next) {
    remember(shapes);
    setShapes(next);
    setError("");
  }
  function update(id, patch) {
    change(shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }
  function step(from, to) {
    const h = history.current;
    if (!h[from].length) return;
    h[to].push(shapes);
    setShapes(h[from].pop());
    setSelected([]);
    setNodeShape(null);
    setError("");
    setHistoryVersion((v) => v + 1);
  }
  // Leaving draw mode asks first once the shapes have been edited.
  function cancel() {
    if (history.current.past.length && !window.confirm(t("Discard changes to this custom cutout?")))
      return;
    onCancel?.();
  }
  const undo = () => step("past", "future"),
    redo = () => step("future", "past");
  function point(e) {
    const pt = ref.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(ref.current.getScreenCTM().inverse());
  }
  const round = (v) => (snap ? Math.round(v) : +v.toFixed(2));
  function add(kind, at = { x: view.x + view.width / 2, y: view.y + view.height / 2 }) {
    if (busy || shapes.length >= MAX_SHAPES || kind === "freeform" || !shapeTypes.includes(kind))
      return;
    setPen(null);
    const id = crypto.randomUUID(),
      clamp = (v) => Math.max(-10000, Math.min(10000, round(v)));
    change([
      ...shapes,
      { id, kind, x: clamp(at.x), y: clamp(at.y), width: 10, height: 10, rotation: 0 },
    ]);
    setSelected([id]);
    setPan(false);
  }
  function beginPen() {
    setPen([]);
    setSelected([]);
    setPan(false);
    setNodeShape(null);
    setError("");
    ref.current?.focus();
  }
  function penDown(e) {
    if (busy || e.button !== 0 || pen === null) return;
    e.preventDefault();
    e.stopPropagation();
    ref.current.focus();
    if (pen.length >= 64) return;
    const at = point(e),
      x = snap ? Math.round(at.x) : at.x,
      y = snap ? Math.round(at.y) : at.y,
      nodes = [...pen, cornerNode(x, y)];
    setPen(nodes);
    drag.current = { mode: "pen", nodes, draftBefore: pen, p: { x, y } };
    ref.current.setPointerCapture(e.pointerId);
  }
  function closePen() {
    if (shapes.length >= MAX_SHAPES) return;
    try {
      const id = crypto.randomUUID(),
        shape = pathShape({ id, x: 0, y: 0, rotation: 0 }, pen);
      change([...shapes, shape]);
      setSelected([id]);
      setNodeShape(id);
      setPointIndex(0);
      setPen(null);
    } catch (e) {
      setError(e.message);
    }
  }
  function pathAction(action) {
    try {
      const next = action();
      change(shapes.map((s) => (s.id === active.id ? next : s)));
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }
  function removePoint() {
    if (!editingNodes || active.nodes.length <= 3) return;
    if (
      pathAction(() =>
        pathShape(
          active,
          localNodes(active).filter((_, i) => i !== pointIndex),
        ),
      )
    )
      setPointIndex((i) => Math.max(0, i - 1));
  }
  function pointStart(e, index, part) {
    start(e, "node", active.id);
    if (drag.current) {
      drag.current.index = index;
      drag.current.part = part;
      setPointIndex(index);
    }
  }
  function duplicate() {
    const copies = shapes
      .filter((s) => selected.includes(s.id))
      .map((s) => ({
        ...s,
        id: crypto.randomUUID(),
        x: Math.min(10000, s.x + 5),
        y: Math.min(10000, s.y + 5),
      }));
    if (!copies.length || shapes.length + copies.length > MAX_SHAPES) return;
    change([...shapes, ...copies]);
    setSelected(copies.map((s) => s.id));
  }
  function remove() {
    if (!selected.length) return;
    change(shapes.filter((s) => !selected.includes(s.id)));
    setSelected([]);
  }
  function select(id, extend) {
    if (!extend && id !== selected[0]) setPointIndex(0);
    setSelected((list) =>
      extend ? (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]) : [id],
    );
  }
  function start(e, mode, id) {
    if (busy || e.button !== 0) return;
    if (pen !== null && mode !== "pan") {
      penDown(e);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    ref.current.focus();
    const at = point(e);
    if (mode === "move" && e.shiftKey) {
      select(id, true);
      return;
    }
    const ids = mode === "move" ? (selected.includes(id) ? selected : [id]) : selected;
    if (mode === "move") setSelected(ids);
    drag.current = {
      mode,
      id,
      ids,
      p: at,
      before: shapes,
      view,
      clientX: e.clientX,
      clientY: e.clientY,
    };
    ref.current.setPointerCapture(e.pointerId);
  }
  function startFeature(e, item) {
    if (busy || e.button !== 0) return;
    if (pan) {
      start(e, "pan");
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    ref.current.focus();
    onSelectFeature?.(item.id, e.shiftKey);
    if (e.shiftKey) return;
    drag.current = { mode: "feature", id: item.id, p: point(e), x: item.x, y: item.y };
    ref.current.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d || busy) return;
    if (d.mode === "feature") {
      const at = point(e);
      onMoveFeature?.(d.id, { x: round(d.x + at.x - d.p.x), y: round(d.y + at.y - d.p.y) });
      return;
    }
    if (d.mode === "pen") {
      const at = point(e),
        nodes = d.nodes.map((n) => ({ ...n })),
        n = nodes.at(-1),
        dx = at.x - d.p.x,
        dy = at.y - d.p.y;
      n.out = [n.x + dx, n.y + dy];
      n.in = [n.x - dx, n.y - dy];
      n.smooth = Math.hypot(dx, dy) > 0.01;
      setPen(nodes);
      return;
    }
    if (d.mode === "pan") {
      const matrix = ref.current.getScreenCTM();
      setView({
        ...d.view,
        x: d.view.x - (e.clientX - d.clientX) / matrix.a,
        y: d.view.y - (e.clientY - d.clientY) / matrix.d,
      });
      return;
    }
    const at = point(e);
    let next;
    setError("");
    if (d.mode === "move") {
      let dx = at.x - d.p.x,
        dy = at.y - d.p.y;
      if (snap) {
        const anchor = d.before.find((s) => s.id === d.id);
        dx = Math.round(anchor.x + dx) - anchor.x;
        dy = Math.round(anchor.y + dy) - anchor.y;
      }
      next = moveShapes(d.before, d.ids, dx, dy);
    } else {
      next = d.before.map((s) => {
        if (s.id !== d.id) return s;
        if (d.mode === "node") {
          try {
            return editPathPoint(s, d.index, d.part, at, snap);
          } catch (error) {
            setError(error.message);
            return s;
          }
        }
        if (d.mode === "resize") return resizeShape(s, at, snap);
        const angle = (Math.atan2(at.y - s.y, at.x - s.x) * 180) / Math.PI + 90;
        return {
          ...s,
          rotation: snap || e.shiftKey ? Math.round(angle / 15) * 15 : +angle.toFixed(2),
        };
      });
    }
    setShapes(next);
  }
  function finish(cancel = false) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.mode === "feature") {
      if (cancel) onMoveFeature?.(d.id, { x: d.x, y: d.y });
      return;
    }
    if (d.mode === "pen") {
      if (cancel) setPen(d.draftBefore);
      return;
    }
    if (cancel) {
      setShapes(d.before);
      setView(d.view);
    } else if (d.mode !== "pan" && JSON.stringify(d.before) !== JSON.stringify(shapesRef.current))
      remember(d.before);
  }
  function zoom(factor) {
    setView((v) => {
      const width = Math.max(2, Math.min(30000, v.width * factor)),
        height = (width * v.height) / v.width;
      return { x: v.x + (v.width - width) / 2, y: v.y + (v.height - height) / 2, width, height };
    });
  }
  function keydown(e) {
    if (busy || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (!drawing) {
      onFeatureKeyDown?.(e);
      return;
    }
    const cmd = e.metaKey || e.ctrlKey,
      key = e.key.toLowerCase();
    if (e.key === "Escape") {
      // Leave the innermost state first; the dialog itself stays open.
      e.preventDefault();
      e.stopPropagation();
      if (drag.current) finish(true);
      else if (pen !== null) {
        setPen(null);
        setError("");
      } else if (editingNodes) setNodeShape(null);
      else cancel();
      return;
    }
    if (pen !== null) {
      if (e.key === "Enter" && pen.length >= 3) {
        e.preventDefault();
        closePen();
      }
      if ((cmd && key === "z") || e.key === "Backspace") {
        e.preventDefault();
        setPen((nodes) => nodes.slice(0, -1));
      }
      return;
    }
    if (cmd && ["a", "d", "z", "y"].includes(key)) {
      e.preventDefault();
      if (key === "a") setSelected(shapes.map((s) => s.id));
      if (key === "d") duplicate();
      if (key === "z") e.shiftKey ? redo() : undo();
      if (key === "y") redo();
      return;
    }
    if (["Delete", "Backspace"].includes(e.key)) {
      e.preventDefault();
      editingNodes ? removePoint() : remove();
    }
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (direction && selected.length) {
      e.preventDefault();
      const distance = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      if (editingNodes && selectedNode) {
        const [x, y] = nodePosition(active, selectedNode);
        pathAction(() =>
          editPathPoint(active, pointIndex, "anchor", {
            x: x + direction[0] * distance,
            y: y + direction[1] * distance,
          }),
        );
      } else change(moveShapes(shapes, selected, direction[0] * distance, direction[1] * distance));
    }
  }
  function field(key, label, min, max, unit = "mm") {
    return (
      <MeasureField
        key={active.id + key}
        label={label}
        unit={unit}
        aria-label={t(label)}
        value={active[key] ?? 0}
        min={min}
        max={max}
        step={0.01}
        onValueChange={(value) =>
          update(active.id, {
            [key]: value,
            ...(key === "width" && ["square", "circle"].includes(active.kind)
              ? { height: value }
              : {}),
          })
        }
      />
    );
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const result = generateCustomCutout(shapes, await geometryModule());
      if (mounted.current)
        onSave({
          ...result,
          name: name.trim() || t("Custom cutout"),
          ...panelCutoutPlacement(shapes),
        });
    } catch (e) {
      if (mounted.current) setError(e.message || "Could not generate custom cutout.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  const shapePalette = (
    <div className="shape-palette">
      <h3>{t("Add shape")}</h3>
      <div className="shape-toolbar" aria-label={t("Add shapes")}>
        {shapeTypes
          .filter((kind) => kind !== "freeform")
          .map((kind) => (
            <button
              key={kind}
              type="button"
              draggable={!busy && shapes.length < MAX_SHAPES && pen === null}
              disabled={shapes.length >= MAX_SHAPES || pen !== null}
              onDragStart={(e) => {
                e.dataTransfer.setData(SHAPE_MIME, kind);
                e.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => add(kind)}
            >
              {t(labels[kind])}
            </button>
          ))}
        <button
          type="button"
          disabled={shapes.length >= MAX_SHAPES || pen !== null}
          aria-pressed={pen !== null}
          onClick={beginPen}
        >
          {t("Draw freeform")}
        </button>
      </div>
      <h3>{t("Edit")}</h3>
      <div className="shape-edit-tools">
        <button
          type="button"
          disabled={pen !== null || !history.current.past.length}
          onClick={undo}
        >
          <Undo2 size={15} />
          {t("Undo")}
        </button>
        <button
          type="button"
          disabled={pen !== null || !history.current.future.length}
          onClick={redo}
        >
          <Redo2 size={15} />
          {t("Redo")}
        </button>
        <button
          type="button"
          disabled={
            pen !== null || !selected.length || shapes.length + selected.length > MAX_SHAPES
          }
          onClick={duplicate}
        >
          <Copy size={15} />
          {t("Duplicate")}
        </button>
        <button
          type="button"
          className="danger"
          disabled={pen !== null || !selected.length}
          onClick={remove}
        >
          <Trash2 size={15} />
          {t("Remove")}
        </button>
        {selected.length > 1 && (
          <>
            <button type="button" onClick={() => change(alignShapes(shapes, selected, "x"))}>
              <AlignCenterHorizontal size={15} />
              {t("Align centres horizontally")}
            </button>
            <button type="button" onClick={() => change(alignShapes(shapes, selected, "y"))}>
              <AlignCenterVertical size={15} />
              {t("Align centres vertically")}
            </button>
          </>
        )}
      </div>
      <p className="hint">
        {t(
          "Drag shapes onto the canvas or click to add. Shift-click selects multiple shapes. Arrow keys move 1 mm; Shift moves 10 mm; Alt moves 0.1 mm.",
        )}
      </p>
    </div>
  );

  const shapeInspector = (
    <div className="shape-inspector">
      <label className="select-label">
        {t("Cutout name")}
        <input maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <h3>{t("Complete cutout")}</h3>
      <svg
        className="custom-cutout-preview"
        viewBox={`${preview.x} ${preview.y} ${preview.width} ${preview.height}`}
        aria-label={t("Complete cutout preview")}
      >
        {rings.map((ring, i) => (
          <polygon
            key={shapes[i].id}
            points={ring.map((pt) => pt.join(",")).join(" ")}
            fill="#365c24"
          />
        ))}
      </svg>
      <p className="hint">
        {t("Filled areas become openings. Overlapping shapes merge when saved.")}{" "}
        {shapes.length > 0 && (
          <>
            {t("Overall size")}: {bounds.width.toFixed(2)} × {bounds.height.toFixed(2)} mm
          </>
        )}
      </p>
      <h3>{t("Shapes")}</h3>
      {!shapes.length && (
        <p className="hint">{t("Add a shape from the left, or draw a freeform path.")}</p>
      )}
      <div className="cutout-list">
        {shapes.map((s, i) => (
          <button
            type="button"
            key={s.id}
            disabled={pen !== null}
            className={selected.includes(s.id) ? "chosen" : ""}
            aria-pressed={selected.includes(s.id)}
            onClick={(e) => select(s.id, e.shiftKey)}
          >
            {i + 1}. {t(labels[s.kind])}
            <span>
              {s.width.toFixed(2)} × {s.height.toFixed(2)}
            </span>
          </button>
        ))}
      </div>
      {active && (
        <>
          <h3>{t("Shape measurements")}</h3>
          {field(
            "width",
            active.kind === "circle"
              ? "Diameter"
              : active.kind === "square"
                ? "Side length"
                : "Width",
            0.1,
            1000,
          )}
          {!["circle", "square"].includes(active.kind) && field("height", "Height", 0.1, 1000)}
          {field("x", "Shape centre X", -10000, 10000)}
          {field("y", "Shape centre Y", -10000, 10000)}
          {field("rotation", "Shape rotation", -360, 360, "°")}
          {["rectangle", "square", "triangle"].includes(active.kind) &&
            field("cornerRadius", "Corner radius", 0, Math.min(active.width, active.height) / 2)}
        </>
      )}
      {active && pen === null && (
        <div className="freeform-controls">
          {active.kind !== "freeform" ? (
            <button
              type="button"
              onClick={() => {
                pathAction(() => pathShape(active, primitiveNodes(active)));
                setNodeShape(active.id);
                setPointIndex(0);
              }}
            >
              {t("Convert to editable path")}
            </button>
          ) : (
            <button
              type="button"
              aria-pressed={editingNodes}
              onClick={() => {
                setNodeShape(editingNodes ? null : active.id);
                setPointIndex(0);
                setPan(false);
              }}
            >
              {t(editingNodes ? "Finish editing points" : "Edit points")}
            </button>
          )}
          {editingNodes && (
            <PointEditor
              active={active}
              pointIndex={pointIndex}
              setPointIndex={setPointIndex}
              selectedNode={selectedNode}
              pathAction={pathAction}
              removePoint={removePoint}
              rounding={rounding}
              setRounding={setRounding}
            />
          )}
        </div>
      )}
      <p className="hint">
        {t(
          "X points right; Y points down. Curves are approximated within 0.005 mm. Enclosed islands are not supported.",
        )}
      </p>
    </div>
  );

  return (
    <div
      className={"panel-editor" + (drawing ? " is-drawing" : "")}
      aria-label={t(drawing ? "Custom cutout generator" : "Panel editor")}
      onKeyDown={keydown}
    >
      <fieldset disabled={busy} className="panel-editor-grid">
        <div className="panel-editor-side">{drawing ? shapePalette : library}</div>
        <div className="custom-cutout-stage">
          {drawing && (
            <div className="draw-banner">
              <div>
                <strong>{t(initial?.id ? "Editing custom cutout" : "New custom cutout")}</strong>
                <span>
                  {busy
                    ? t("Generating cutout…")
                    : t("Shapes merge into one opening on this panel.")}
                </span>
              </div>
              <div className="draw-banner-actions">
                <button type="button" onClick={cancel}>
                  {t("Cancel")}
                </button>
                <button
                  className="primary-button"
                  type="button"
                  disabled={busy || !shapes.length || pen !== null}
                  onClick={save}
                >
                  {t(initial?.id ? "Update cutout" : "Add cutout to panel")}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p className="callout" role="alert">
              {t(error)}
            </p>
          )}
          <div className="custom-cutout-viewtools">
            <div className="segmented" role="radiogroup" aria-label={t("Canvas tool")}>
              <button type="button" role="radio" aria-checked={!pan} onClick={() => setPan(false)}>
                <MousePointer2 size={15} />
                {t("Select / move")}
              </button>
              <button type="button" role="radio" aria-checked={pan} onClick={() => setPan(true)}>
                <Hand size={15} />
                {t("Pan")}
              </button>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={() => zoom(0.8)}
              aria-label={t("Zoom in")}
              title={t("Zoom in")}
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => zoom(1.25)}
              aria-label={t("Zoom out")}
              title={t("Zoom out")}
            >
              <ZoomOut size={16} />
            </button>
            <button type="button" onClick={() => setView(panelView(panel))}>
              <Maximize size={15} />
              {t("Fit panel")}
            </button>
            {drawing && shapes.length > 0 && (
              <button type="button" onClick={() => setView(fitCutoutView(shapes))}>
                {t("Fit cutout")}
              </button>
            )}
            <label className="toggle">
              <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
              {t("Snap to 1 mm")}
            </label>
          </div>
          {pen !== null && (
            <div className="freeform-tools">
              <span>
                {t(
                  "Click to add points; drag to create curves. Click the first point or Close path to finish.",
                )}
              </span>
              <button type="button" disabled={pen.length < 3} onClick={closePen}>
                {t("Close path")}
              </button>
              <button
                type="button"
                disabled={!pen.length}
                onClick={() => setPen((nodes) => nodes.slice(0, -1))}
              >
                {t("Undo point")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPen(null);
                  setError("");
                }}
              >
                {t("Cancel path")}
              </button>
            </div>
          )}
          {selected.length === 2 && (
            <label className="cutout-measure-reference">
              {t("Measure spacing")}
              <select
                value={measureReference}
                onChange={(e) => setMeasureReference(e.target.value)}
              >
                <option value="centres">{t("Centre to centre")}</option>
                <option value="edges">{t("Bounding edges")}</option>
              </select>
              <span>{t("First selected shape stays fixed when editing spacing.")}</span>
            </label>
          )}
          <svg
            className={"custom-cutout-canvas" + (pan ? " is-panning" : "")}
            ref={ref}
            viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
            tabIndex={0}
            role="group"
            aria-label={t(drawing ? "Shape editing canvas" : "Panel canvas")}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drawing) add(e.dataTransfer.getData(SHAPE_MIME), point(e));
              else {
                const type = e.dataTransfer.getData(COMPONENT_MIME);
                if (type) onDropComponent?.(type, point(e));
              }
            }}
            onPointerDown={(e) => {
              if (pan) start(e, "pan");
              else if (pen !== null) penDown(e);
              else {
                if (drawing) setSelected([]);
                else onSelectFeature?.(null);
                ref.current.focus();
              }
            }}
            onPointerMove={move}
            onPointerUp={() => finish()}
            onPointerCancel={() => finish(true)}
            onLostPointerCapture={() => finish()}
          >
            <defs>
              <pattern id={gridId} width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
                <path
                  d={`M${gridStep},0H0V${gridStep}`}
                  fill="none"
                  stroke="#dce5d7"
                  strokeWidth=".6"
                  vectorEffect="non-scaling-stroke"
                />
              </pattern>
            </defs>
            <rect
              x={view.x}
              y={view.y}
              width={view.width}
              height={view.height}
              fill={`url(#${gridId})`}
            />
            <path
              d={`M${view.x},0H${view.x + view.width}M0,${view.y}V${view.y + view.height}`}
              stroke="#9bad91"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
            <PanelBackdrop p={contextP} q={contextPanel} />
            <PlateDimensions q={contextPanel} />
            <g
              className="panel-features"
              opacity={drawing ? 0.45 : 1}
              pointerEvents={drawing ? "none" : undefined}
            >
              {panelFeatures.map((item, i) => {
                const size = cutoutSize(item),
                  chosen = selectedFeatures.includes(item.id);
                return (
                  <g
                    key={item.id}
                    transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`}
                    onPointerDown={(e) => startFeature(e, item)}
                    style={{ cursor: "move" }}
                  >
                    {isHolder(item) && (
                      <g fill="#00b4e4" fillOpacity=".35" stroke="#007a9c" strokeWidth=".3">
                        <rect x="-38" y="-41.75" width="76" height="7.7" />
                        <rect x="-38" y="34.05" width="76" height="7.7" />
                      </g>
                    )}
                    <rect
                      x={-size.w / 2 - 1}
                      y={-size.h / 2 - 1}
                      width={size.w + 2}
                      height={size.h + 2}
                      fill={chosen ? "#ffdd3533" : "transparent"}
                      stroke={chosen ? "#a18200" : "#007a9c"}
                      strokeWidth={chosen ? 2 : 1}
                      strokeDasharray={chosen ? undefined : "4 3"}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle r={handleSize * 0.6} fill={chosen ? "#a18200" : "#007a9c"} />
                    <text
                      y={-size.h / 2 - 1 - handleSize * 0.8}
                      textAnchor="middle"
                      fontSize={handleSize * 2.2}
                      fill={chosen ? "#6b5600" : "#12576b"}
                      pointerEvents="none"
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
            </g>
            {shapes.map((s, i) => (
              <polygon
                key={s.id}
                points={rings[i].map((pt) => pt.join(",")).join(" ")}
                fill="#b8d5a6"
                stroke={selected.includes(s.id) ? "#365c24" : "#789365"}
                strokeWidth={selected.includes(s.id) ? 2 : 1}
                vectorEffect="non-scaling-stroke"
                onPointerDown={(e) => start(e, pan ? "pan" : "move", s.id)}
              >
                <title>{`${i + 1}. ${t(labels[s.kind])}`}</title>
              </polygon>
            ))}
            {active && !pan && !editingNodes && pen === null && (
              <ShapeHandles active={active} handleSize={handleSize} start={start} />
            )}
            {editingNodes && (
              <FreeformHandles
                shape={active}
                index={pointIndex}
                size={handleSize}
                onStart={pointStart}
              />
            )}
            {pen !== null && (
              <g className="freeform-draft">
                <path
                  d={pathData(pen, false)}
                  fill="none"
                  stroke="#187891"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                {pen.map((n, i) => (
                  <g key={i}>
                    <path
                      d={`M${n.in}L${n.x},${n.y}L${n.out}`}
                      fill="none"
                      stroke="#a0529d"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={handleSize * 0.7}
                      fill={i === 0 ? "#187891" : "white"}
                      stroke="#187891"
                      vectorEffect="non-scaling-stroke"
                      onPointerDown={(e) => {
                        if (pan) start(e, "pan");
                        else if (i === 0 && pen.length >= 3) {
                          e.stopPropagation();
                          closePen();
                        } else penDown(e);
                      }}
                    >
                      <title>{t(i === 0 ? "Close path" : "Path point")}</title>
                    </circle>
                  </g>
                ))}
              </g>
            )}
            <CutoutDimensions
              shapes={shapes}
              selected={selected}
              view={view}
              canvas={ref}
              reference={measureReference}
              disabled={busy || pan || pen !== null}
              onCommit={(axis, value) => {
                const next = editSelectionDimension(
                  shapes,
                  selected,
                  axis,
                  value,
                  measureReference,
                );
                if (JSON.stringify(next) !== JSON.stringify(shapes)) change(next);
              }}
            />
          </svg>
          <div className="custom-cutout-status">
            <span className="panel-clearance-legend">
              {t(
                "Transparent green: panel. Orange: reserved areas plus clearance — 1 mm at edges, walls and corners; 0.5 mm around holes and slots.",
              )}
            </span>
            <span>
              {t("Grid")}: {gridStep} mm
            </span>
          </div>
          {!drawing && (
            <p className="hint">
              {t(
                "Drag components to move them. Shift-click selects several. Arrow keys nudge by 1 mm (Shift 10 mm, Alt 0.1 mm); Delete removes; Ctrl/⌘ + D duplicates.",
              )}
            </p>
          )}
        </div>
        <div className="custom-cutout-inspector">{drawing ? shapeInspector : inspector}</div>
      </fieldset>
    </div>
  );
}

const nodePosition = (shape, node) => {
  const a = (shape.rotation * Math.PI) / 180;
  return [
    shape.x + node.x * Math.cos(a) - node.y * Math.sin(a),
    shape.y + node.x * Math.sin(a) + node.y * Math.cos(a),
  ];
};

function ShapeHandles({ active, handleSize, start }) {
  return (
    <g
      transform={`translate(${active.x} ${active.y}) rotate(${active.rotation})`}
      className="custom-shape-handles"
    >
      <rect
        x={-active.width / 2}
        y={-active.height / 2}
        width={active.width}
        height={active.height}
        fill="none"
        stroke="#365c24"
        strokeWidth="1"
        strokeDasharray="4 3"
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <path
        d={`M0,${-active.height / 2}V${-active.height / 2 - handleSize * 4}`}
        stroke="#365c24"
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <circle
        cx="0"
        cy={-active.height / 2 - handleSize * 4}
        r={handleSize}
        fill="white"
        stroke="#365c24"
        vectorEffect="non-scaling-stroke"
        style={{ cursor: "grab" }}
        onPointerDown={(e) => start(e, "rotate", active.id)}
      >
        <title>{t("Drag to rotate")}</title>
      </circle>
      <rect
        x={active.width / 2 - handleSize}
        y={active.height / 2 - handleSize}
        width={handleSize * 2}
        height={handleSize * 2}
        fill="white"
        stroke="#365c24"
        vectorEffect="non-scaling-stroke"
        style={{ cursor: "nwse-resize" }}
        onPointerDown={(e) => start(e, "resize", active.id)}
      >
        <title>{t("Drag to resize from centre")}</title>
      </rect>
    </g>
  );
}

function PointEditor({
  active,
  pointIndex,
  setPointIndex,
  selectedNode,
  pathAction,
  removePoint,
  rounding,
  setRounding,
}) {
  const [x, y] = selectedNode ? nodePosition(active, selectedNode) : [0, 0];
  return (
    <>
      <p className="hint">
        {t(
          "Drag square anchors and round Bézier handles. Smooth points keep handles linked; independent handles allow asymmetric curves.",
        )}
      </p>
      <label className="select-label">
        {t("Path point")}
        <select value={pointIndex} onChange={(e) => setPointIndex(Number(e.target.value))}>
          {active.nodes.map((_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <div className="freeform-tools">
        {[
          ["corner", "Sharp corner"],
          ["smooth", "Smooth point"],
          ["independent", "Independent handles"],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => pathAction(() => setPointMode(active, pointIndex, mode))}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {selectedNode &&
        ["x", "y"].map((axis) => (
          <MeasureField
            key={axis}
            label={axis === "x" ? "Point X" : "Point Y"}
            value={axis === "x" ? x : y}
            min={-10000}
            max={10000}
            step={0.01}
            onValueChange={(value) =>
              pathAction(() => editPathPoint(active, pointIndex, "anchor", { x, y, [axis]: value }))
            }
          />
        ))}
      <div className="freeform-tools">
        <button
          type="button"
          disabled={active.nodes.length >= 64}
          onClick={() => {
            if (pathAction(() => insertPathPoint(active, pointIndex))) setPointIndex((i) => i + 1);
          }}
        >
          {t("Split next segment")}
        </button>
        <button type="button" disabled={active.nodes.length <= 3} onClick={removePoint}>
          {t("Remove point")}
        </button>
      </div>
      <MeasureField
        label="Corner radius"
        value={rounding}
        min={0.01}
        max={500}
        step={0.1}
        onValueChange={setRounding}
      />
      <button
        type="button"
        onClick={() =>
          pathAction(() => {
            const nodes = localNodes(active),
              rounded = roundedNodes(nodes, rounding, pointIndex);
            if (rounded.length === nodes.length)
              throw new Error("Rounding needs a sharp corner between two straight segments.");
            return pathShape(active, rounded);
          })
        }
      >
        {t("Round selected corner")}
      </button>
      <p className="hint">
        {t(
          "Rounding trims adjacent straight segments and limits the radius to the available space.",
        )}
      </p>
    </>
  );
}
