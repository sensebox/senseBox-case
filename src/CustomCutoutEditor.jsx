import React, { useEffect, useId, useRef, useState } from "react";
import { cutoutSize } from "./cutouts";
import { isHolder } from "./mcuHolder";
import PlateDimensions from "./PlateDimensions";
import PanelBackdrop from "./PanelBackdrop";
import { panels } from "./geometry";
import { panelView, shapesOnPanel, panelCutoutPlacement } from "./panelCutoutEditing";
import NumberField from "./NumberField";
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
export default function CustomCutoutEditor({
  initial,
  onSave,
  onCancel,
  embedded = false,
  p,
  panel,
  inspectorTop,
  inspectorContent,
  panelFeatures = [],
  selectedFeatures = [],
  onSelectFeature,
  onMoveFeature,
}) {
  const [shapes, setShapes] = useState(() =>
    panel ? shapesOnPanel(initial) : initial?.customShapes?.map((s) => ({ ...s })) || [],
  );
  const [selected, setSelected] = useState(() => (shapes[0] ? [shapes[0].id] : [])),
    [name, setName] = useState(initial?.name || t("Custom cutout"));
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [view, setView] = useState(() => (panel ? panelView(panel) : fitCutoutView(shapes)));
  const [pen, setPen] = useState(null),
    [nodeShape, setNodeShape] = useState(null),
    [pointIndex, setPointIndex] = useState(0),
    [rounding, setRounding] = useState(2);
  const [measureReference, setMeasureReference] = useState("centres");
  const [snap, setSnap] = useState(false),
    [pan, setPan] = useState(false),
    [, setHistoryVersion] = useState(0);
  const ref = useRef(null),
    dialog = useRef(null),
    drag = useRef(null),
    history = useRef({ past: [], future: [] }),
    shapesRef = useRef(shapes),
    mounted = useRef(false);
  const titleId = useId(),
    gridId = useId().replace(/:/g, ""),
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
    const previous = document.activeElement,
      overflow = document.body.style.overflow;
    if (!embedded) {
      dialog.current.showModal();
      document.body.style.overflow = "hidden";
    }
    return () => {
      mounted.current = false;
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  useEffect(() => {
    if (selectedFeatures.length) setSelected([]);
  }, [selectedFeatures.join("|")]);
  useEffect(() => {
    if (panel) setView(panelView(panel));
  }, [panel?.id]);
  const contextP = panel
    ? { ...p, cutouts: (p.cutouts || []).filter((c) => c.id !== initial?.id) }
    : null;
  const contextPanel = panel
    ? panels({ ...contextP, kerf: 0 }).find((q) => q.id === panel.id)
    : null;
  const Root = embedded ? "div" : "dialog";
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
  function undo() {
    const h = history.current;
    if (!h.past.length) return;
    h.future.push(shapes);
    setShapes(h.past.pop());
    setSelected([]);
    setNodeShape(null);
    setError("");
    setHistoryVersion((v) => v + 1);
  }
  function redo() {
    const h = history.current;
    if (!h.future.length) return;
    h.past.push(shapes);
    setShapes(h.future.pop());
    setSelected([]);
    setNodeShape(null);
    setError("");
    setHistoryVersion((v) => v + 1);
  }
  function point(e) {
    const p = ref.current.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(ref.current.getScreenCTM().inverse());
  }
  function add(kind, p = { x: view.x + view.width / 2, y: view.y + view.height / 2 }) {
    if (busy || shapes.length >= 50 || kind === "freeform" || !shapeTypes.includes(kind)) return;
    setPen(null);
    onSelectFeature?.(null);
    const id = crypto.randomUUID(),
      round = (v) => Math.max(-10000, Math.min(10000, snap ? Math.round(v) : +v.toFixed(2)));
    change([
      ...shapes,
      { id, kind, x: round(p.x), y: round(p.y), width: 10, height: 10, rotation: 0 },
    ]);
    setSelected([id]);
    setPan(false);
  }
  function beginPen() {
    onSelectFeature?.(null);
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
    const p = point(e),
      x = snap ? Math.round(p.x) : p.x,
      y = snap ? Math.round(p.y) : p.y,
      nodes = [...pen, cornerNode(x, y)];
    setPen(nodes);
    drag.current = { mode: "pen", nodes, draftBefore: pen, p: { x, y } };
    ref.current.setPointerCapture(e.pointerId);
  }
  function closePen() {
    if (shapes.length >= 50) return;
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
    if (!copies.length || shapes.length + copies.length > 50) return;
    change([...shapes, ...copies]);
    setSelected(copies.map((s) => s.id));
  }
  function remove() {
    if (!selected.length) return;
    change(shapes.filter((s) => !selected.includes(s.id)));
    setSelected([]);
  }
  function select(id, extend) {
    onSelectFeature?.(null);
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
    const p = point(e);
    if (mode === "move" && e.shiftKey) {
      select(id, true);
      return;
    }
    const ids = mode === "move" ? (selected.includes(id) ? selected : [id]) : selected;
    if (mode === "move") {
      setSelected(ids);
      onSelectFeature?.(null);
    }
    drag.current = {
      mode,
      id,
      ids,
      p,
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
    if (pen !== null) {
      penDown(e);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    ref.current.focus();
    setSelected([]);
    onSelectFeature?.(item.id, e.shiftKey);
    if (e.shiftKey) return;
    drag.current = {
      mode: "feature",
      id: item.id,
      p: point(e),
      x: item.x,
      y: item.y,
      before: shapes,
      view,
    };
    ref.current.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d || busy) return;
    if (d.mode === "feature") {
      const p = point(e),
        round = (v) => (snap ? Math.round(v) : +v.toFixed(2));
      onMoveFeature?.(d.id, { x: round(d.x + p.x - d.p.x), y: round(d.y + p.y - d.p.y) });
      return;
    }
    if (d.mode === "pen") {
      const p = point(e),
        nodes = d.nodes.map((n) => ({ ...n })),
        n = nodes.at(-1),
        dx = p.x - d.p.x,
        dy = p.y - d.p.y;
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
    const p = point(e);
    let next;
    setError("");
    if (d.mode === "move") {
      let dx = p.x - d.p.x,
        dy = p.y - d.p.y;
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
            return editPathPoint(s, d.index, d.part, p, snap);
          } catch (error) {
            setError(error.message);
            return s;
          }
        }
        if (d.mode === "resize") return resizeShape(s, p, snap);
        const angle = (Math.atan2(p.y - s.y, p.x - s.x) * 180) / Math.PI + 90;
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
    if (embedded && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!busy) onCancel();
      return;
    }
    if (busy || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const cmd = e.metaKey || e.ctrlKey,
      key = e.key.toLowerCase();
    if (pen !== null) {
      if (e.key === "Enter" && pen.length >= 3) {
        e.preventDefault();
        closePen();
      }
      if ((cmd && key === "z") || e.key === "Backspace") {
        e.preventDefault();
        setPen((p) => p.slice(0, -1));
      }
      return;
    }
    if (cmd && ["a", "d", "z", "y"].includes(key)) {
      e.preventDefault();
      if (key === "a") {
        onSelectFeature?.(null);
        setSelected(shapes.map((s) => s.id));
      }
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
      const step = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      if (editingNodes && selectedNode) {
        const a = (active.rotation * Math.PI) / 180,
          x = active.x + selectedNode.x * Math.cos(a) - selectedNode.y * Math.sin(a),
          y = active.y + selectedNode.x * Math.sin(a) + selectedNode.y * Math.cos(a);
        pathAction(() =>
          editPathPoint(active, pointIndex, "anchor", {
            x: x + direction[0] * step,
            y: y + direction[1] * step,
          }),
        );
      } else change(moveShapes(shapes, selected, direction[0] * step, direction[1] * step));
    }
  }
  function field(key, label, min, max, unit = "mm") {
    return (
      <label className="field">
        <span>{t(label)}</span>
        <div>
          <NumberField
            key={active.id + key}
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
          <span>{unit}</span>
        </div>
      </label>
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
          ...(panel ? panelCutoutPlacement(shapes) : {}),
        });
    } catch (e) {
      if (mounted.current) setError(e.message || "Could not generate custom cutout.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <Root
      className={embedded ? "custom-cutout-embedded" : "custom-cutout-dialog"}
      ref={dialog}
      aria-labelledby={embedded ? undefined : titleId}
      aria-label={embedded ? t("Custom cutout generator") : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (drag.current) finish(true);
        else if (pen !== null) {
          setPen(null);
          setError("");
        } else if (editingNodes) setNodeShape(null);
        else if (!busy) onCancel();
      }}
      onKeyDown={keydown}
    >
      {!embedded && (
        <header className="custom-cutout-header">
          <div>
            <h2 id={titleId}>{t("Custom cutout generator")}</h2>
            <p>{t("Combine shapes into one cutout. All measurements are in mm.")}</p>
          </div>
          <button type="button" disabled={busy} aria-label={t("Close editor")} onClick={onCancel}>
            ×
          </button>
        </header>
      )}
      <fieldset disabled={busy} className="custom-cutout-workspace">
        <div className="custom-cutout-tools">
          <div className="shape-toolbar" aria-label={t("Add shapes")}>
            {shapeTypes
              .filter((kind) => kind !== "freeform")
              .map((kind) => (
                <button
                  key={kind}
                  type="button"
                  draggable={!busy && shapes.length < 50 && pen === null}
                  disabled={shapes.length >= 50 || pen !== null}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-cutout-shape", kind);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => {
                    setPen(null);
                    add(kind);
                  }}
                >
                  + {t(labels[kind])}
                </button>
              ))}
            <button
              type="button"
              disabled={shapes.length >= 50 || pen !== null}
              aria-pressed={pen !== null}
              onClick={beginPen}
            >
              {t("Draw freeform")}
            </button>
          </div>
          <div className="custom-cutout-toolgroup">
            <button
              type="button"
              disabled={pen !== null || !history.current.past.length}
              onClick={undo}
            >
              {t("Undo")}
            </button>
            <button
              type="button"
              disabled={pen !== null || !history.current.future.length}
              onClick={redo}
            >
              {t("Redo")}
            </button>
            <button
              type="button"
              disabled={pen !== null || !selected.length || shapes.length + selected.length > 50}
              onClick={duplicate}
            >
              {t("Duplicate")}
            </button>
            <button type="button" disabled={pen !== null || !selected.length} onClick={remove}>
              {t("Remove")}
            </button>
          </div>
        </div>
        <div className="custom-cutout-main">
          <div className="custom-cutout-stage">
            <div className="custom-cutout-viewtools">
              <button type="button" aria-pressed={!pan} onClick={() => setPan(false)}>
                {t("Select / move")}
              </button>
              <button type="button" aria-pressed={pan} onClick={() => setPan(true)}>
                {t("Pan")}
              </button>
              <button type="button" onClick={() => zoom(0.8)} aria-label={t("Zoom in")}>
                +
              </button>
              <button type="button" onClick={() => zoom(1.25)} aria-label={t("Zoom out")}>
                −
              </button>
              {panel && (
                <button type="button" onClick={() => setView(panelView(panel))}>
                  {t("Fit panel")}
                </button>
              )}
              <button type="button" onClick={() => setView(fitCutoutView(shapes))}>
                {t("Fit cutout")}
              </button>
              <label>
                <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
                {t("Snap to 1 mm")}
              </label>
            </div>
            {panel && (
              <p className="panel-clearance-legend">
                {t(
                  "Transparent green: panel. Orange: reserved areas plus clearance — 1 mm at edges, walls and corners; 0.5 mm around holes and slots.",
                )}
              </p>
            )}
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
                  onClick={() => setPen((p) => p.slice(0, -1))}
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
              aria-label={t("Shape editing canvas")}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
              }}
              onDrop={(e) => {
                e.preventDefault();
                add(e.dataTransfer.getData("application/x-cutout-shape"), point(e));
              }}
              onPointerDown={(e) => {
                if (pan) start(e, "pan");
                else if (pen !== null) penDown(e);
                else {
                  setSelected([]);
                  onSelectFeature?.(null);
                  ref.current.focus();
                }
              }}
              onPointerMove={move}
              onPointerUp={() => finish()}
              onPointerCancel={() => finish(true)}
              onLostPointerCapture={() => finish()}
            >
              <defs>
                <pattern
                  id={gridId}
                  width={gridStep}
                  height={gridStep}
                  patternUnits="userSpaceOnUse"
                >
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
              {contextPanel && <PanelBackdrop p={contextP} q={contextPanel} />}
              {contextPanel && <PlateDimensions q={contextPanel} />}
              {panelFeatures.map((item) => {
                const size = cutoutSize(item);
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
                      fill="transparent"
                      stroke={selectedFeatures.includes(item.id) ? "#a18200" : "#007a9c"}
                      strokeWidth=".4"
                      strokeDasharray="1.5 1"
                    />
                    <circle r="1" fill="#007a9c" />
                  </g>
                );
              })}
              {shapes.map((s, i) => (
                <polygon
                  key={s.id}
                  points={rings[i].map((p) => p.join(",")).join(" ")}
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
              <span>
                {t("Overall size")}:{" "}
                {shapes.length
                  ? `${bounds.width.toFixed(2)} × ${bounds.height.toFixed(2)} mm`
                  : "—"}
              </span>
              <span>
                {t("Grid")}: {gridStep} mm
              </span>
            </div>
            <p className="hint">
              {t(
                "Drag shapes onto the canvas or click to add. Shift-click selects multiple shapes. Arrow keys move 1 mm; Shift moves 10 mm; Alt moves 0.1 mm.",
              )}
            </p>
          </div>
          <div className="custom-cutout-inspector">
            {inspectorTop}
            {inspectorContent && (
              <details className="settings-details" open={!selected.length}>
                <summary>{t("Components & placed cutouts")}</summary>
                {inspectorContent}
              </details>
            )}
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
                  points={ring.map((p) => p.join(",")).join(" ")}
                  fill="#365c24"
                />
              ))}
            </svg>
            <p className="hint">
              {t("Filled areas become openings. Overlapping shapes merge when saved.")}
            </p>
            <h3>{t("Shapes")}</h3>
            {!shapes.length && <p className="hint">{t("Add a shape to start designing.")}</p>}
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
                {!["circle", "square"].includes(active.kind) &&
                  field("height", "Height", 0.1, 1000)}
                {field("x", "Shape centre X", -10000, 10000)}
                {field("y", "Shape centre Y", -10000, 10000)}
                {field("rotation", "Shape rotation", -360, 360, "°")}
              </>
            )}
            {active && pen === null && (
              <div className="freeform-controls">
                {["rectangle", "square", "triangle"].includes(active.kind) &&
                  field(
                    "cornerRadius",
                    "Corner radius",
                    0,
                    Math.min(active.width, active.height) / 2,
                  )}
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
                  <>
                    <p className="hint">
                      {t(
                        "Drag square anchors and round Bézier handles. Smooth points keep handles linked; independent handles allow asymmetric curves.",
                      )}
                    </p>
                    <label className="select-label">
                      {t("Path point")}
                      <select
                        value={pointIndex}
                        onChange={(e) => setPointIndex(Number(e.target.value))}
                      >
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
                      ["x", "y"].map((axis) => {
                        const a = (active.rotation * Math.PI) / 180,
                          v =
                            axis === "x"
                              ? active.x +
                                selectedNode.x * Math.cos(a) -
                                selectedNode.y * Math.sin(a)
                              : active.y +
                                selectedNode.x * Math.sin(a) +
                                selectedNode.y * Math.cos(a);
                        return (
                          <label className="field" key={axis}>
                            <span>{t(axis === "x" ? "Point X" : "Point Y")}</span>
                            <div>
                              <NumberField
                                value={v}
                                min={-10000}
                                max={10000}
                                step={0.01}
                                onValueChange={(value) => {
                                  const x =
                                      active.x +
                                      selectedNode.x * Math.cos(a) -
                                      selectedNode.y * Math.sin(a),
                                    y =
                                      active.y +
                                      selectedNode.x * Math.sin(a) +
                                      selectedNode.y * Math.cos(a);
                                  pathAction(() =>
                                    editPathPoint(active, pointIndex, "anchor", {
                                      x,
                                      y,
                                      [axis]: value,
                                    }),
                                  );
                                }}
                              />
                              <span>mm</span>
                            </div>
                          </label>
                        );
                      })}
                    <div className="freeform-tools">
                      <button
                        type="button"
                        disabled={active.nodes.length >= 64}
                        onClick={() => {
                          if (pathAction(() => insertPathPoint(active, pointIndex)))
                            setPointIndex((i) => i + 1);
                        }}
                      >
                        {t("Split next segment")}
                      </button>
                      <button
                        type="button"
                        disabled={active.nodes.length <= 3}
                        onClick={removePoint}
                      >
                        {t("Remove point")}
                      </button>
                    </div>
                    <label className="field">
                      <span>{t("Corner radius")}</span>
                      <div>
                        <NumberField
                          value={rounding}
                          min={0.01}
                          max={500}
                          step={0.1}
                          onValueChange={setRounding}
                        />
                        <span>mm</span>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        pathAction(() => {
                          const nodes = localNodes(active),
                            rounded = roundedNodes(nodes, rounding, pointIndex);
                          if (rounded.length === nodes.length)
                            throw new Error(
                              "Rounding needs a sharp corner between two straight segments.",
                            );
                          return pathShape(active, rounded);
                        });
                      }}
                    >
                      {t("Round selected corner")}
                    </button>
                    <p className="hint">
                      {t(
                        "Rounding trims adjacent straight segments and limits the radius to the available space.",
                      )}
                    </p>
                  </>
                )}
              </div>
            )}
            {selected.length > 1 && (
              <div className="custom-cutout-alignment">
                <p>
                  {selected.length} {t("shapes selected")}
                </p>
                <button type="button" onClick={() => change(alignShapes(shapes, selected, "x"))}>
                  {t("Align centres horizontally")}
                </button>
                <button type="button" onClick={() => change(alignShapes(shapes, selected, "y"))}>
                  {t("Align centres vertically")}
                </button>
              </div>
            )}
          </div>
        </div>
      </fieldset>
      <footer className="custom-cutout-footer">
        <div>
          {busy ? (
            <p role="status">{t("Generating cutout…")}</p>
          ) : (
            <p className="hint">
              {t(
                "X points right; Y points down. Curves are approximated within 0.005 mm. Enclosed islands are not supported.",
              )}
            </p>
          )}
          {error && (
            <p className="callout" role="alert">
              {t(error)}
            </p>
          )}
        </div>
        <div>
          <button type="button" disabled={busy} onClick={onCancel}>
            {t(inspectorContent ? "Clear draft" : "Cancel")}
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={busy || !shapes.length || pen !== null}
            onClick={save}
          >
            {t(initial ? "Update cutout" : "Add cutout to panel")}
          </button>
        </div>
      </footer>
    </Root>
  );
}
