import { t, getLanguage } from "./i18n";
import { viewParts, applyPartVisibility, hitPart } from "./partVisibility";
import { boardModels, boardModel, prepareBoardGeometry } from "./electronics";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createModel, disposeModel } from "./model3d.js";
import {
  angleAround,
  axisParameter,
  featureAt,
  outlineOverlay,
  panelPoint,
  pickPanel,
  rotationHandle,
  selectionPin,
  sizeHandles,
  snap,
  snapAngle,
} from "./editor3d.js";
import { DIMENSION_LIMITS, caseDimensions } from "./caseDimensions.js";
import { enclosureTypes, prepareEnclosureGeometry } from "./enclosures.js";
import { COMPONENT_MIME, MODEL_MIME, activeDrag } from "./ComponentLibrary";
import { AssemblyContext } from "./assemblyContext";
import { renderThumbnails } from "./boardThumbnails";
import { fitsPanel, newComponent } from "./useComponentEditing";
import { outlineBounds } from "./baseplate.js";

const SELECTED = 0x00b4e4,
  RESIZE = 0xe07a1f,
  OUTLINE = 0x36572b;

// Moves the dragged components to their preview positions without touching the design.
// A component being dragged in from the toolbox is shown in place before it is dropped.
const DROP_ID = "drop-preview";
// `preview` holds {size: {width|depth|height}, cutouts: {id: patch}} during a gesture.
const withPreview = (p, preview, dropping) => {
  if (!preview && !dropping) return p;
  const patches = preview?.cutouts || {},
    cutouts = (p.cutouts || []).map((c) => (patches[c.id] ? { ...c, ...patches[c.id] } : c));
  return { ...p, ...preview?.size, cutouts: dropping ? [...cutouts, dropping] : cutouts };
};
const SIZE_LABELS = { width: "Width", depth: "Depth", height: "Height" };
const panelName = (q) => (q.level ? q.name : t(q.name));

/**
 * Interactive 3D assembly. With an `editor`, components on the panels can be
 * selected, dragged along their panel and dropped in from the library.
 */
export default function Assembly3D({
  p,
  mesh,
  explode,
  showLid,
  angle,
  printed,
  editor,
  children,
}) {
  const language = getLanguage();
  const [partStates, setPartStates] = useState({}),
    [ghost, setGhost] = useState(false),
    [parts, setParts] = useState([]),
    visibility = useRef({});
  visibility.current = { partStates, ghost };
  const cube = useRef(null),
    host = useRef(null),
    runtime = useRef(null),
    latest = useRef(p),
    [error, setError] = useState(""),
    [electronics, setElectronics] = useState(null),
    [modelError, setModelError] = useState(""),
    [projection, setProjection] = useState("perspective"),
    [preview, setPreview] = useState(null),
    [hover, setHover] = useState(null),
    [modelRevision, setModelRevision] = useState(0),
    [gizmoLabel, setGizmoLabel] = useState(null),
    editing = useRef(editor);
  latest.current = p;
  editing.current = editor;
  const [dropping, setDropping] = useState(null),
    [thumbnails, setThumbnails] = useState({});
  const shown = useMemo(() => withPreview(p, preview, dropping), [p, preview, dropping]);
  useEffect(() => {
    let cancelled = false;
    const geometries = {};
    const models = [
      ...boardModels.map((model) => ({
        ...model,
        prepare: (g) => prepareBoardGeometry(g, model),
      })),
      ...enclosureTypes.map((e) => ({
        ...e,
        id: e.model,
        prepare: (g) => prepareEnclosureGeometry(g, e),
      })),
    ];
    for (const model of models)
      new STLLoader().load(
        "/reference/sensebox-layouts/" + model.file,
        (loaded) => {
          if (cancelled) {
            loaded.dispose();
            return;
          }
          geometries[model.id] = model.prepare(loaded);
          setElectronics({ ...geometries });
        },
        undefined,
        () => {
          if (!cancelled)
            setModelError(
              (previous) => previous + `Could not load ${model.name}. Reload to try again. `,
            );
        },
      );
    return () => {
      cancelled = true;
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, []);
  // Toolbox pictures of the board models, rendered once each model has loaded.
  useEffect(() => {
    if (!editor || !electronics) return;
    const missing = Object.fromEntries(
      Object.entries(electronics).filter(([id]) => !(id in thumbnails)),
    );
    if (Object.keys(missing).length)
      setThumbnails((current) => ({ ...current, ...renderThumbnails(missing) }));
  }, [electronics, !!editor]);
  useEffect(() => {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setError("3D needs WebGL. Enable hardware acceleration or use the Cut layout view.");
      return;
    }
    const container = host.current,
      scene = new THREE.Scene();
    scene.background = new THREE.Color("#fafafa");
    renderer.setPixelRatio(Math.min(3, Math.max(1.5, window.devicePixelRatio || 1)));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      "aria-label",
      "Interactive 3D case. Drag to orbit, scroll to zoom, right-drag to pan. Arrow keys pan. Home resets the view.",
    );
    let camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
    let controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.listenToKeyEvents(renderer.domElement);
    controls.minDistance = 5;
    controls.maxDistance = 5000;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x687565, 2.4));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(150, 250, 180);
    scene.add(light);
    const fill = new THREE.DirectionalLight(0xe8f1ff, 1);
    fill.position.set(-150, 80, -100);
    scene.add(fill);
    // OrbitControls caches its up-axis basis at construction. Recreate it when
    // changing camera roll so subsequent dragging uses the new screen orientation.
    const refreshControls = () => {
      const target = controls.target.clone();
      controls.dispose();
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.12;
      controls.listenToKeyEvents(renderer.domElement);
      controls.minDistance = 5;
      controls.maxDistance = 5000;
      if (runtime.current) runtime.current.controls = controls;
    };
    const fit = () => {
      const p = latest.current;
      const center = new THREE.Vector3(p.width / 2, p.height / 2, -p.depth / 2),
        size = Math.max(p.width, p.depth, p.height * 1.3);
      controls.target.copy(center);
      camera.position
        .copy(center)
        .add(new THREE.Vector3(1, 0.85, 1.15).normalize().multiplyScalar(size * 2.4));
      camera.up.set(0, 1, 0);
      refreshControls();
      camera.zoom = 1;
      if (camera.isOrthographicCamera) {
        camera.top = size;
        camera.bottom = -size;
        camera.left = -size * (container.clientWidth / container.clientHeight || 1);
        camera.right = -camera.left;
      }
      camera.near = 0.1;
      camera.far = Math.max(10000, size * 30);
      camera.updateProjectionMatrix();
      controls.update();
    };
    const changeProjection = (mode) => {
      const aspect = container.clientWidth / Math.max(1, container.clientHeight),
        offset = camera.position.clone().sub(controls.target);
      const halfHeight = camera.isOrthographicCamera
        ? camera.top / camera.zoom
        : (offset.length() * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / camera.zoom;
      const next =
        mode === "orthographic"
          ? new THREE.OrthographicCamera(
              -halfHeight * aspect,
              halfHeight * aspect,
              halfHeight,
              -halfHeight,
              0.1,
              camera.far,
            )
          : new THREE.PerspectiveCamera(40, aspect, 0.1, camera.far);
      next.position.copy(camera.position);
      next.up.copy(camera.up);
      next.quaternion.copy(camera.quaternion);
      if (mode === "perspective")
        next.position
          .copy(controls.target)
          .add(offset.setLength(halfHeight / Math.tan(THREE.MathUtils.degToRad(20))));
      camera = next;
      controls.object = next;
      runtime.current.camera = next;
      controls.update();
    };
    const viewpoint = (name) => {
      const directions = {
        top: [0, 1, 0],
        bottom: [0, -1, 0],
        front: [0, 0, 1],
        back: [0, 0, -1],
        right: [1, 0, 0],
        left: [-1, 0, 0],
        isometric: [1, 0.85, 1.15],
      };
      const distance = camera.position.distanceTo(controls.target);
      camera.up.set(
        0,
        ["top", "bottom"].includes(name) ? 0 : 1,
        name === "top" ? -1 : name === "bottom" ? 1 : 0,
      );
      refreshControls();
      camera.position
        .copy(controls.target)
        .add(new THREE.Vector3(...directions[name]).normalize().multiplyScalar(distance));
      camera.lookAt(controls.target);
      controls.update();
    };
    const rotateView = (horizontal, vertical) => {
      const align = new THREE.Quaternion().setFromUnitVectors(
        camera.up,
        new THREE.Vector3(0, 1, 0),
      );
      const offset = camera.position.clone().sub(controls.target).applyQuaternion(align);
      const spherical = new THREE.Spherical().setFromVector3(offset),
        step = Math.PI / 12;
      spherical.theta += horizontal * step;
      spherical.phi = Math.max(0.0001, Math.min(Math.PI - 0.0001, spherical.phi - vertical * step));
      offset.setFromSpherical(spherical).applyQuaternion(align.invert());
      camera.position.copy(controls.target).add(offset);
      camera.lookAt(controls.target);
      controls.update();
    };
    const rollView = (direction) => {
      const axis = camera.position.clone().sub(controls.target).normalize();
      // Rotate camera up opposite to the desired on-screen rotation of the model.
      camera.up.applyAxisAngle(axis, (direction * Math.PI) / 12).normalize();
      refreshControls();
      camera.lookAt(controls.target);
      controls.update();
    };
    runtime.current = {
      scene,
      camera,
      controls,
      renderer,
      fit,
      changeProjection,
      viewpoint,
      rotateView,
      rollView,
      model: null,
    };
    const resize = () => {
      const w = container.clientWidth,
        h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      if (camera.isOrthographicCamera) {
        camera.left = (-camera.top * w) / h;
        camera.right = (camera.top * w) / h;
      } else camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    fit();
    const key = (e) => {
      if (e.code === "Home") {
        e.preventDefault();
        fit();
      }
    };
    renderer.domElement.addEventListener("keydown", key);
    const lost = (e) => {
      e.preventDefault();
      setError(
        "The 3D graphics context was lost. Reload to restore it; SVG downloads remain available.",
      );
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    const raycaster = new THREE.Raycaster();
    const doubleClick = (e) => {
      const model = runtime.current?.model;
      if (!model) return;
      const rect = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      if (editing.current && pick(e)?.feature) return;
      model.updateMatrixWorld(true);
      const id = hitPart(raycaster.intersectObject(model, true), model);
      if (id) setPartStates((s) => ({ ...s, [id]: s[id] === "ghost" ? "hidden" : "ghost" }));
    };
    renderer.domElement.addEventListener("dblclick", doubleClick);

    // --- Component editing: pick, drag along the panel, drop from the library ---
    const castFrom = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      return raycaster.ray;
    };
    const panelObject = (model, id) => {
      let found = null;
      model.traverse((o) => {
        if (o.userData.panel?.q.id === id) found = o;
      });
      return found;
    };
    // Hidden or ghosted panels let the pointer through to the panels behind them.
    const skip = (id) => ["hidden", "ghost"].includes(visibility.current.partStates[id]);
    const pick = (e) => {
      const model = runtime.current?.model;
      if (!model) return null;
      const ray = castFrom(e),
        cutouts = latest.current.cutouts || [],
        panel = pickPanel(ray, model, skip);
      // Board models and holders stand off the panel; prefer them when nearer.
      for (const hit of raycaster.intersectObject(model, true)) {
        if (panel && hit.distance > panel.distance + 0.01) break;
        let part = null;
        for (let o = hit.object; o && o !== model && !part; o = o.parent)
          part = o.visible && o.userData.partId;
        const match = part && /^(board|holder)-(.+)$/.exec(part);
        if (!match || skip(part)) continue;
        const feature = cutouts.find((c) => c.id === match[2]);
        const object = feature && panelObject(model, feature.panel);
        if (object)
          return { ...panelPoint(ray, object), q: object.userData.panel.q, object, feature };
      }
      if (!panel) return null;
      return { ...panel, feature: featureAt(cutouts, panel.q.id, panel) };
    };
    let drag = null,
      press = null,
      pending = null,
      queued = 0;
    const flushPreview = () => {
      queued = 0;
      setPreview(pending);
    };
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    // Rotation rings and size handles sit on top of everything and win over panels.
    const pickHandle = (e) => {
      const handles = runtime.current?.handles;
      if (!handles) return null;
      castFrom(e);
      raycaster.params.Line.threshold = 2;
      const hit = raycaster.intersectObject(handles, true).find((h) => h.object.userData.handle);
      return hit?.object.userData.handle ?? null;
    };
    const startGesture = (e, gesture) => {
      e.stopPropagation();
      e.preventDefault();
      renderer.domElement.focus({ preventScroll: true });
      renderer.domElement.setPointerCapture(e.pointerId);
      drag = { pointerId: e.pointerId, moved: false, ...gesture };
    };
    const pointerDown = (e) => {
      const edit = editing.current;
      if (!edit || e.button !== 0 || e.target !== renderer.domElement) return;
      press = { x: e.clientX, y: e.clientY, hit: null };
      const handle = pickHandle(e);
      if (handle?.kind === "size") {
        const p = latest.current;
        startGesture(e, {
          kind: "size",
          axis: handle.axis,
          origin: handle.origin,
          direction: handle.direction,
          start: axisParameter(castFrom(e), handle.origin, handle.direction),
          value: p[handle.axis],
        });
        return;
      }
      if (handle?.kind === "rotate") {
        const c = (latest.current.cutouts || []).find((x) => x.id === handle.id),
          object = c && panelObject(runtime.current.model, c.panel),
          point = object && panelPoint(castFrom(e), object);
        if (point) {
          startGesture(e, {
            kind: "rotate",
            id: c.id,
            object,
            centre: { x: c.x, y: c.y },
            start: angleAround(c, point),
            rotation: c.rotation || 0,
            step: c.type === "skadis-mount" ? 90 : 15,
          });
          return;
        }
      }
      const hit = pick(e);
      press.hit = hit;
      if (!hit?.feature) return;
      // Start moving a component: keep the orbit controls out of this gesture.
      const id = hit.feature.id,
        ids = edit.selected.includes(id) && !e.shiftKey ? edit.selected : [id];
      if (!edit.selected.includes(id) || e.shiftKey) edit.onSelect(id, e.shiftKey);
      edit.onPanel(hit.feature.panel);
      const cutouts = latest.current.cutouts || [];
      startGesture(e, {
        kind: "move",
        id,
        shift: e.shiftKey,
        object: hit.object,
        home: hit.feature.panel,
        type: hit.feature.type,
        start: panelPoint(castFrom(e), hit.object),
        origins: Object.fromEntries(
          cutouts
            .filter((c) => ids.includes(c.id) && c.panel === hit.feature.panel)
            .map((c) => [c.id, { x: c.x, y: c.y }]),
        ),
      });
    };
    const showLabel = (e, text) => {
      const rect = container.getBoundingClientRect();
      setGizmoLabel({ x: e.clientX - rect.left, y: e.clientY - rect.top, text });
    };
    const moveGesture = (e) => {
      const ray = castFrom(e),
        fine = e.altKey;
      if (drag.kind === "size") {
        const s = axisParameter(ray, drag.origin, drag.direction);
        if (s === null || drag.start === null) return;
        const [min, max] = DIMENSION_LIMITS[drag.axis],
          value = clamp(snap(drag.value + s - drag.start, fine), min, max);
        pending = { size: { [drag.axis]: value } };
        const outer = caseDimensions({ ...latest.current, [drag.axis]: value }).outer[drag.axis];
        showLabel(e, `${t(SIZE_LABELS[drag.axis])} ${+outer.toFixed(1)} mm`);
      } else if (drag.kind === "rotate") {
        const point = panelPoint(ray, drag.object);
        if (!point) return;
        const rotation = snapAngle(
          drag.rotation + angleAround(drag.centre, point) - drag.start,
          fine ? 1 : drag.step,
        );
        pending = { cutouts: { [drag.id]: { rotation } } };
        showLabel(e, `${rotation}°`);
      } else {
        const ids = Object.keys(drag.origins);
        // A single component follows the pointer onto whichever panel it is over.
        const target = ids.length === 1 ? pickPanel(ray, runtime.current.model, skip) : null;
        if (target && target.q.id !== drag.home && fitsPanel(drag.type, target.q)) {
          const b = outlineBounds(target.q);
          pending = {
            cutouts: {
              [ids[0]]: {
                panel: target.q.id,
                x: clamp(snap(target.x, fine), b.x, b.x + b.w),
                y: clamp(snap(target.y, fine), b.y, b.y + b.h),
              },
            },
          };
          showLabel(e, panelName(target.q));
        } else {
          const point = panelPoint(ray, drag.object);
          if (!point || !drag.start) return;
          const dx = point.x - drag.start.x,
            dy = point.y - drag.start.y,
            b = outlineBounds(drag.object.userData.panel.q);
          pending = {
            cutouts: Object.fromEntries(
              Object.entries(drag.origins).map(([id, o]) => [
                id,
                {
                  panel: drag.home,
                  x: clamp(snap(o.x + dx, fine), b.x, b.x + b.w),
                  y: clamp(snap(o.y + dy, fine), b.y, b.y + b.h),
                },
              ]),
            ),
          };
          setGizmoLabel(null);
        }
      }
      queued ||= requestAnimationFrame(flushPreview);
    };
    const pointerMove = (e) => {
      if (drag) {
        if (!drag.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 4) return;
        drag.moved = true;
        moveGesture(e);
        return;
      }
      if (!editing.current || e.buttons) return;
      const handle = pickHandle(e),
        hit = handle ? null : pick(e);
      renderer.domElement.style.cursor = handle ? "grab" : hit?.feature ? "move" : "";
      setHover(hit?.feature?.id ?? null);
    };
    const pointerUp = (e) => {
      const edit = editing.current;
      if (drag && e.pointerId === drag.pointerId) {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
        if (queued) cancelAnimationFrame(queued);
        queued = 0;
        if (drag.moved && pending) {
          if (pending.size) edit?.onResize(pending.size);
          if (pending.cutouts) edit?.onMove(pending.cutouts);
        }
        // A plain click on one of several selected components selects just that one.
        else if (drag.kind === "move" && !drag.shift && edit?.selected.length > 1)
          edit.onSelect(drag.id);
        pending = null;
        setPreview(null);
        setGizmoLabel(null);
        drag = null;
        press = null;
        return;
      }
      // A click (not an orbit drag) on a panel or on empty space.
      if (edit && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 4) {
        edit.onSelect(null);
        edit.onPanel(press.hit?.q.id ?? null);
      }
      press = null;
    };
    const leave = () => {
      if (!drag) setHover(null);
    };
    // Capture phase on the host runs before OrbitControls' own canvas listeners.
    container.addEventListener("pointerdown", pointerDown, true);
    container.addEventListener("pointermove", pointerMove);
    container.addEventListener("pointerup", pointerUp);
    container.addEventListener("pointercancel", pointerUp);
    container.addEventListener("pointerleave", leave);
    const keyDown = (e) => {
      if (e.target === renderer.domElement) editing.current?.onKeyDown(e);
    };
    container.addEventListener("keydown", keyDown, true);
    // Where a toolbox item would land: the panel under the pointer decides.
    const landing = (e, type, model) => {
      const hit = pick(e);
      if (!hit || hit.x === undefined) return null;
      const item = newComponent(type, hit.q, { x: snap(hit.x), y: snap(hit.y) }, model);
      return item && { ...item, id: DROP_ID };
    };
    let dropQueued = 0,
      dropPending = null;
    const showDrop = (item) => {
      const current = dropPending;
      if (
        current === item ||
        (current &&
          item &&
          current.panel === item.panel &&
          current.x === item.x &&
          current.y === item.y)
      )
        return;
      dropPending = item;
      dropQueued ||= requestAnimationFrame(() => {
        dropQueued = 0;
        setDropping(dropPending);
      });
    };
    const dragOver = (e) => {
      if (!editing.current || !e.dataTransfer.types.includes(COMPONENT_MIME)) return;
      e.preventDefault();
      const dragged = activeDrag.current,
        item = dragged && landing(e, dragged.type, dragged.model);
      // Without a known item (e.g. from another window) allow the drop and check it then.
      e.dataTransfer.dropEffect = !dragged || item ? "copy" : "none";
      showDrop(item);
    };
    const dragLeave = (e) => {
      if (!container.contains(e.relatedTarget)) showDrop(null);
    };
    const drop = (e) => {
      const type = e.dataTransfer.getData(COMPONENT_MIME);
      showDrop(null);
      activeDrag.current = null;
      if (!editing.current || !type) return;
      e.preventDefault();
      const item = landing(e, type, e.dataTransfer.getData(MODEL_MIME));
      if (item) editing.current.onDrop(item.panel, type, { x: item.x, y: item.y }, item.model);
    };
    container.addEventListener("dragover", dragOver);
    container.addEventListener("dragleave", dragLeave);
    container.addEventListener("drop", drop);
    // Toolbox clicks place the item on the panel in the middle of the free view area.
    const placeAtCentre = (type, model) => {
      const rect = renderer.domElement.getBoundingClientRect(),
        centre = {
          clientX: rect.left + rect.width / 2 - inset,
          clientY: rect.top + rect.height / 2,
        };
      const item = landing(centre, type, model);
      if (!item) return false;
      editing.current?.onDrop(item.panel, type, { x: item.x, y: item.y }, item.model);
      return true;
    };
    let frame;
    // Keep the model centred in the area not covered by the editor's side cards.
    const cardWidth = (selector) => {
      const card = container.parentElement.querySelector(selector),
        w = container.clientWidth;
      return card && card.offsetWidth < w / 2 ? card.offsetWidth + 12 : 0;
    };
    // Glides towards the target, and holds still during a drag so the panel
    // does not slide away under the pointer.
    let inset = 0;
    runtime.current.placeAtCentre = placeAtCentre;
    const applyInset = () => {
      const w = container.clientWidth,
        h = container.clientHeight,
        target = (cardWidth(".assembly-inspector") - cardWidth(".assembly-library")) / 2;
      if (!w || !h || drag || dropPending) return;
      inset = Math.abs(target - inset) < 0.5 ? target : inset + (target - inset) * 0.2;
      const view = camera.view?.enabled ? camera.view : null;
      if ((view?.offsetX ?? 0) === inset && (!view || view.fullWidth === w)) return;
      if (inset) camera.setViewOffset(w, h, inset, 0, w, h);
      else camera.clearViewOffset();
    };
    const flash = () => {
      const materials = runtime.current?.flashing;
      if (!materials?.length) return;
      const t = (performance.now() - (runtime.current.flashStart ?? 0)) / 1000;
      const opacity = 0.35 + (t < 1.6 ? 0.45 * Math.exp(-t * 1.8) * Math.abs(Math.cos(t * 5)) : 0);
      for (const m of materials) m.opacity = opacity;
    };
    const animate = () => {
      frame = requestAnimationFrame(animate);
      applyInset();
      flash();
      controls.update();
      renderer.render(scene, camera);
      if (cube.current) {
        const matrix = new THREE.Matrix4().makeRotationFromQuaternion(
          camera.quaternion.clone().invert(),
        );
        // Convert the world rotation to CSS coordinates, whose Y axis points down.
        const values = matrix.elements.map(
          (v, i) => v * ((i % 4 === 1) !== (Math.floor(i / 4) === 1) ? -1 : 1),
        );
        cube.current.style.transform = "matrix3d(" + values.join(",") + ")";
      }
    };
    animate();
    return () => {
      cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("dblclick", doubleClick);
      container.removeEventListener("pointerdown", pointerDown, true);
      container.removeEventListener("pointermove", pointerMove);
      container.removeEventListener("pointerup", pointerUp);
      container.removeEventListener("pointercancel", pointerUp);
      container.removeEventListener("pointerleave", leave);
      container.removeEventListener("keydown", keyDown, true);
      container.removeEventListener("dragover", dragOver);
      container.removeEventListener("drop", drop);
      container.removeEventListener("dragleave", dragLeave);
      if (dropQueued) cancelAnimationFrame(dropQueued);
      if (queued) cancelAnimationFrame(queued);
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("keydown", key);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      if (runtime.current.model) disposeModel(runtime.current.model);
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current = null;
    };
  }, []);
  useEffect(() => {
    const r = runtime.current;
    if (!r) return;
    try {
      const next = createModel(shown, mesh, { explode, showLid, electronics, printed });
      if (r.model) {
        r.scene.remove(r.model);
        disposeModel(r.model);
      }
      r.model = next;
      r.scene.add(next);
      applyPartVisibility(next, visibility.current.partStates, visibility.current.ghost);
      setParts(viewParts(next));
      setModelRevision((v) => v + 1);
    } catch {
      setError(
        "These dimensions could not be displayed. Check the dimensions below or reset the design.",
      );
    }
  }, [shown, mesh, explode, showLid, electronics, printed]);
  // Outlines: selected components, the hovered one and everything on the active panel.
  const selectedKey = editor?.selected.join() ?? "",
    activePanel = editor?.activePanel,
    hovered = hover ?? editor?.hovered ?? null;
  // A fresh selection flashes briefly so it is easy to spot in the case.
  useEffect(() => {
    if (runtime.current) runtime.current.flashStart = performance.now();
  }, [selectedKey]);
  useEffect(() => {
    const r = runtime.current;
    if (!r?.model || !editor) return;
    const overlay = outlineOverlay(r.model, shown.cutouts || [], (c) =>
      editor.selected.includes(c.id) || c.id === DROP_ID
        ? { color: SELECTED, fill: true, border: 1 }
        : c.id === hovered
          ? { color: SELECTED, opacity: 0.7, border: 0.5 }
          : c.panel === activePanel
            ? { color: OUTLINE, opacity: 0.45 }
            : null,
    );
    const flashing = [];
    overlay.traverse((o) => {
      if (o.material?.userData.flash && !flashing.includes(o.material)) flashing.push(o.material);
    });
    r.flashing = flashing;
    // A pin marks each selected component, from whichever side the panel is seen.
    r.model.traverse((o) => {
      const q = o.userData.panel?.q;
      if (!q) return;
      for (const c of shown.cutouts || [])
        if (c.panel === q.id && editor.selected.includes(c.id))
          overlay.add(selectionPin(o, c, SELECTED));
    });
    // Tint the board models and holders of selected components.
    const tinted = [];
    r.model.traverse((o) => {
      const match = /^(board|holder)-(.+)$/.exec(o.userData.partId || "");
      if (!match || !editor.selected.includes(match[2])) return;
      o.traverse((m) => {
        if (m.material?.emissive) {
          m.material.emissive.setHex(SELECTED);
          m.material.emissiveIntensity = 0.45;
          tinted.push(m.material);
        }
      });
    });
    // Handles: a rotation ring for a single selected component, size handles in resize mode.
    const handles = new THREE.Group();
    const only =
      editor.selected.length === 1 && shown.cutouts?.find((c) => c.id === editor.selected[0]);
    if (only) {
      let object = null;
      r.model.traverse((o) => {
        if (o.userData.panel?.q.id === only.panel) object = o;
      });
      if (object) handles.add(rotationHandle(object, only, SELECTED));
    }
    if (editor.resizing) handles.add(sizeHandles(shown, RESIZE));
    overlay.add(handles);
    r.handles = handles;
    r.scene.add(overlay);
    return () => {
      r.handles = null;
      r.flashing = [];
      for (const m of tinted) m.emissive.setHex(0);
      r.scene.remove(overlay);
      disposeModel(overlay);
    };
  }, [modelRevision, selectedKey, hovered, activePanel, !!editor, !!editor?.resizing]);
  useEffect(() => {
    if (runtime.current?.model) applyPartVisibility(runtime.current.model, partStates, ghost);
  }, [partStates, ghost]);
  useEffect(() => {
    host.current
      ?.querySelector("canvas")
      ?.setAttribute(
        "aria-label",
        t(
          "Interactive 3D case. Drag to orbit, scroll to zoom, right-drag to pan. Arrow keys pan. Home resets the view.",
        ),
      );
  }, [language]);
  useEffect(() => {
    runtime.current?.fit();
  }, [angle]);
  return (
    <div className={"three-view" + (editor ? " is-editable" : "")}>
      <div className="camera-controls camera-projection-controls">
        <label>
          {t("Projection")}
          <select
            aria-label={t("Camera projection")}
            value={projection}
            onChange={(e) => {
              setProjection(e.target.value);
              runtime.current?.changeProjection(e.target.value);
            }}
          >
            <option value="perspective">{t("Perspective")}</option>
            <option value="orthographic">{t("Orthographic")}</option>
          </select>
        </label>
        {[["isometric", "3D"]].map(([name, label]) => (
          <button type="button" key={name} onClick={() => runtime.current?.viewpoint(name)}>
            {t(label)}
          </button>
        ))}
      </div>
      <div className="camera-controls">
        <label>
          <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} />
          {t("Ghost mode")}
        </label>
        <details className="part-visibility">
          <summary>
            {t("Parts (")}
            {parts.length}
            {t(")")}
          </summary>
          <div className="part-visibility-list">
            {parts.map((part) => (
              <label key={part.id}>
                {part.id.startsWith("level-") ? part.name : t(part.name)}
                <select
                  aria-label={t(part.name + " visibility")}
                  value={partStates[part.id] || "shown"}
                  onChange={(e) => setPartStates((s) => ({ ...s, [part.id]: e.target.value }))}
                >
                  <option value="shown">{t("Shown")}</option>
                  <option value="ghost">{t("Ghost")}</option>
                  <option value="hidden">{t("Hidden")}</option>
                </select>
              </label>
            ))}
            <button
              type="button"
              onClick={() => {
                setPartStates({});
                setGhost(false);
              }}
            >
              {t("Show all parts")}
            </button>
            <p>
              {t(
                "Double-click once to ghost a part, then again to hide it. Restore hidden parts here. A fused body is one part.",
              )}
            </p>
          </div>
        </details>
      </div>
      <div ref={host} className="three-canvas" />
      <div className="view-navigator" aria-label={t("3D view navigator")}>
        <div className="view-cube-controls">
          {[
            ["counterclockwise", "↶", -1],
            ["clockwise", "↷", 1],
          ].map(([name, label, direction]) => (
            <button
              type="button"
              key={name}
              className={"cube-arrow cube-roll-" + name}
              aria-label={t("Rotate screen plane " + name)}
              title={t("Rotate screen plane " + name + " by 15°")}
              onClick={() => runtime.current?.rollView(direction)}
            >
              {t(label)}
            </button>
          ))}
          {[
            ["left", "←", -1, 0],
            ["right", "→", 1, 0],
            ["up", "↑", 0, 1],
            ["down", "↓", 0, -1],
          ].map(([name, label, x, y]) => (
            <button
              type="button"
              key={name}
              className={"cube-arrow cube-arrow-" + name}
              aria-label={t("Rotate view " + name)}
              title={t("Rotate view " + name + " by 15°")}
              onClick={() => runtime.current?.rotateView(x, y)}
            >
              {t(label)}
            </button>
          ))}
          <div className="view-cube-space">
            <div ref={cube} className="view-cube">
              {["front", "back", "left", "right", "top", "bottom"].map((name) => (
                <button
                  type="button"
                  key={name}
                  className={"cube-face cube-" + name}
                  aria-label={t("View from " + name)}
                  onClick={() => runtime.current?.viewpoint(name)}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="view-home"
          title={t("Reset camera position and zoom")}
          onClick={() => runtime.current?.fit()}
        >
          {t("⌂ Home")}
        </button>
      </div>
      {modelError && p.cutouts.some((c) => boardModel(c)) && (
        <div className="three-error" role="alert">
          {t(modelError)}
        </div>
      )}
      {error ? (
        <div className="three-error" role="alert">
          {t(error)}
        </div>
      ) : (
        <>
          <span className="three-label">
            {t(explode ? "EXPLODED ASSEMBLY" : showLid && p.lid ? "ASSEMBLED CASE" : "OPEN CASE")}
          </span>
          <div className="three-instructions">
            {editor
              ? t(
                  "Click to edit · Drag onto any panel · Drag the ring to rotate · Drag elsewhere to orbit · Double-click: ghost → hide",
                )
              : t(
                  "Drag to orbit · Scroll / pinch to zoom · Double-click: ghost → hide · Restore via Parts",
                )}
          </div>
        </>
      )}
      {gizmoLabel && (
        <span
          className="gizmo-label"
          style={{ left: gizmoLabel.x + 14, top: gizmoLabel.y + 14 }}
          role="status"
        >
          {gizmoLabel.text}
        </span>
      )}
      <AssemblyContext.Provider
        value={{
          thumbnails,
          placeAtCentre: (type, model) => runtime.current?.placeAtCentre?.(type, model),
        }}
      >
        {children}
      </AssemblyContext.Provider>
    </div>
  );
}
