import { t, getLanguage } from "./i18n";
import { viewParts, applyPartVisibility, hitPart } from "./partVisibility";
import { boardModels, boardModel, prepareBoardGeometry } from "./electronics";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createModel, disposeModel } from "./model3d.js";
export default function Assembly3D({ p, mesh, explode, showLid, angle, printed }) {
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
    [projection, setProjection] = useState("perspective");
  latest.current = p;
  useEffect(() => {
    let cancelled = false;
    const geometries = {};
    for (const model of boardModels)
      new STLLoader().load(
        "/reference/sensebox-layouts/" + model.file,
        (loaded) => {
          if (cancelled) {
            loaded.dispose();
            return;
          }
          geometries[model.id] = prepareBoardGeometry(loaded, model);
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
      model.updateMatrixWorld(true);
      const id = hitPart(raycaster.intersectObject(model, true), model);
      if (id) setPartStates((s) => ({ ...s, [id]: s[id] === "ghost" ? "hidden" : "ghost" }));
    };
    renderer.domElement.addEventListener("dblclick", doubleClick);
    let frame;
    const animate = () => {
      frame = requestAnimationFrame(animate);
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
      const next = createModel(p, mesh, { explode, showLid, electronics, printed });
      if (r.model) {
        r.scene.remove(r.model);
        disposeModel(r.model);
      }
      r.model = next;
      r.scene.add(next);
      applyPartVisibility(next, visibility.current.partStates, visibility.current.ghost);
      setParts(viewParts(next));
    } catch {
      setError(
        "These dimensions could not be displayed. Check the dimensions below or reset the design.",
      );
    }
  }, [p, mesh, explode, showLid, electronics, printed]);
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
    <div className="three-view">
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
            {t(
              "Drag to orbit · Scroll / pinch to zoom · Double-click: ghost → hide · Restore via Parts",
            )}
          </div>
        </>
      )}
    </div>
  );
}
