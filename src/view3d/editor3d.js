import * as THREE from "three";
import { outlineBounds } from "../model/polygons.js";
import { cutoutSize } from "../cutouts/cutouts.js";

// Panel objects carry their outline in local coordinates: X to the right, Y up
// (SVG Y negated) and Z through the sheet. These helpers turn pointer rays
// into panel coordinates for picking, dragging and dropping in the 3D view.

const PICK_MARGIN = 1.5;

/** Where `ray` meets the mid-plane of a panel object, in panel (SVG) coordinates. */
export function panelPoint(ray, object) {
  const { thickness } = object.userData.panel;
  const local = ray.clone().applyMatrix4(object.matrixWorld.clone().invert());
  const hit = local.intersectPlane(
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -thickness / 2),
    new THREE.Vector3(),
  );
  if (!hit) return null;
  const world = hit.clone().applyMatrix4(object.matrixWorld);
  return { x: hit.x, y: -hit.y, distance: world.distanceTo(ray.origin) };
}

/**
 * The nearest pickable panel under `ray`. Panels listed in `skip` (hidden or
 * ghosted parts) are ignored so you can reach panels behind them.
 */
export function pickPanel(ray, model, skip = () => false) {
  let best = null;
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    const data = object.userData.panel;
    if (!data || skip(data.q.id)) return;
    for (let o = object; o && o !== model; o = o.parent) if (!o.visible) return;
    const point = panelPoint(ray, object);
    if (!point) return;
    const b = outlineBounds(data.q);
    if (
      point.x < b.x - PICK_MARGIN ||
      point.x > b.x + b.w + PICK_MARGIN ||
      point.y < b.y - PICK_MARGIN ||
      point.y > b.y + b.h + PICK_MARGIN
    )
      return;
    if (!best || point.distance < best.distance) best = { ...point, q: data.q, object };
  });
  return best;
}

/** Corners of a component's footprint on its panel, in panel coordinates. */
export function footprint(c, grow = 0) {
  const size = cutoutSize(c),
    w = size.w + 2 * grow,
    h = size.h + 2 * grow,
    a = ((c.rotation || 0) * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => [c.x + cos * x - sin * y, c.y + sin * x + cos * y]);
}

/** The smallest component on `panelId` whose footprint contains `point`. */
export function featureAt(cutouts, panelId, point) {
  let best = null,
    bestArea = Infinity;
  for (const c of cutouts) {
    if (c.panel !== panelId) continue;
    const { w, h } = cutoutSize(c),
      a = (-(c.rotation || 0) * Math.PI) / 180,
      dx = point.x - c.x,
      dy = point.y - c.y,
      lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (
      Math.abs(lx) <= w / 2 + PICK_MARGIN &&
      Math.abs(ly) <= h / 2 + PICK_MARGIN &&
      w * h < bestArea
    ) {
      best = c;
      bestArea = w * h;
    }
  }
  return best;
}

/** Snap a dragged coordinate: 1 mm steps, 0.1 mm while Alt is held. */
export const snap = (value, fine = false) => (fine ? +value.toFixed(1) : Math.round(value));

/**
 * Highlight overlay for components on panel objects of `model`, drawn on both
 * faces and on top of everything so it stays visible inside the case.
 * `styles(c)` returns null or {color, opacity, fill, border}: `fill` adds a
 * translucent footprint (its material is tagged for the selection flash) and
 * `border` a thick frame of that many millimetres.
 */
export function outlineOverlay(model, cutouts, styles) {
  const group = new THREE.Group();
  group.name = "Editor overlay";
  model.updateMatrixWorld(true);
  const objects = {};
  model.traverse((o) => {
    if (o.userData.panel) objects[o.userData.panel.q.id] = o;
  });
  const flat = (corners) => corners.map(([x, y]) => new THREE.Vector2(x, -y));
  for (const c of cutouts) {
    const style = styles(c),
      object = objects[c.panel];
    if (!style || !object) continue;
    const { thickness } = object.userData.panel,
      corners = footprint(c),
      parts = [];
    const material = (opacity) =>
      new THREE.MeshBasicMaterial({
        color: style.color,
        transparent: true,
        opacity,
        depthTest: false,
        side: THREE.DoubleSide,
      });
    if (style.fill) {
      const fill = new THREE.Mesh(
        new THREE.ShapeGeometry(new THREE.Shape(flat(corners))),
        material(0.35),
      );
      fill.material.userData.flash = true;
      parts.push(fill);
    }
    if (style.border) {
      const frame = new THREE.Shape(flat(footprint(c, style.border)));
      frame.holes.push(new THREE.Path(flat(corners)));
      parts.push(new THREE.Mesh(new THREE.ShapeGeometry(frame), material(style.opacity ?? 1)));
    } else {
      parts.push(
        new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(
            corners.map(([x, y]) => new THREE.Vector3(x, -y, 0)),
          ),
          new THREE.LineBasicMaterial({
            color: style.color,
            transparent: true,
            opacity: style.opacity ?? 1,
            depthTest: false,
          }),
        ),
      );
    }
    for (const z of [-0.3, thickness + 0.3])
      for (const part of parts) {
        const placed = part.clone();
        placed.position.z = z;
        placed.renderOrder = 10;
        placed.applyMatrix4(object.matrixWorld);
        group.add(placed);
      }
  }
  return group;
}

/** Rotation snapped to `step` degrees and normalised to 0–359. */
export function snapAngle(degrees, step = 15) {
  const snapped = step >= 1 ? Math.round(degrees / step) * step : +degrees.toFixed(1);
  return +(((snapped % 360) + 360) % 360).toFixed(1);
}

/** Angle (degrees, SVG orientation) of `point` around a component centre. */
export const angleAround = (c, point) => (Math.atan2(point.y - c.y, point.x - c.x) * 180) / Math.PI;

/**
 * Parameter along the line `origin + s * direction` closest to `ray`, used to
 * drag size handles along one world axis.
 */
export function axisParameter(ray, origin, direction) {
  const w0 = origin.clone().sub(ray.origin),
    b = direction.dot(ray.direction),
    d = direction.dot(w0),
    e = ray.direction.dot(w0),
    denominator = 1 - b * b;
  if (Math.abs(denominator) < 1e-6) return null;
  return (b * e - d) / denominator;
}

const handleMaterial = (color, opacity = 0.9) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthTest: false,
    side: THREE.DoubleSide,
  });

/** Rotation ring with a knob around component `c` on its panel object. */
export function rotationHandle(object, c, color) {
  const { w, h } = cutoutSize(c),
    radius = Math.max(w, h) / 2 + 5,
    width = Math.max(1.2, radius * 0.06),
    { thickness } = object.userData.panel,
    group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + width, 72),
    handleMaterial(color, 0.55),
  );
  const a = ((c.rotation || 0) * Math.PI) / 180;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(width * 1.6, 20, 12),
    handleMaterial(color, 1),
  );
  // Panel-local Y points up while panel coordinates point down.
  knob.position.set(Math.cos(a) * (radius + width / 2), -Math.sin(a) * (radius + width / 2), 0);
  for (const mesh of [ring, knob]) {
    mesh.renderOrder = 11;
    mesh.userData.handle = { kind: "rotate", id: c.id };
    group.add(mesh);
  }
  group.position.set(c.x, -c.y, thickness / 2);
  group.applyMatrix4(object.matrixWorld);
  return group;
}

/** World-space size handles for the case: width (right), depth (front), height (top). */
export function sizeHandles(p, color) {
  const top = p.height + (p.lid ? p.thickness : 0),
    size = Math.max(2.5, Math.max(p.width, p.depth, p.height) * 0.025),
    gap = size * 3,
    group = new THREE.Group();
  const handles = [
    ["width", [p.width + gap, p.height / 2, -p.depth / 2], [1, 0, 0]],
    ["depth", [p.width / 2, p.height / 2, gap], [0, 0, 1]],
    ["height", [p.width / 2, top + gap, -p.depth / 2], [0, 1, 0]],
  ];
  for (const [axis, at, direction] of handles) {
    const position = new THREE.Vector3(...at),
      dir = new THREE.Vector3(...direction);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(size, size * 2.2, 24),
      handleMaterial(color, 1),
    );
    cone.position.copy(position);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const stem = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        position.clone().addScaledVector(dir, -gap),
        position,
      ]),
      new THREE.LineBasicMaterial({ color, depthTest: false }),
    );
    for (const o of [cone, stem]) {
      o.renderOrder = 11;
      o.userData.handle = { kind: "size", axis, origin: position, direction: dir };
      group.add(o);
    }
  }
  return group;
}

/**
 * A pin standing out of both faces of the panel at a selected component's
 * centre, so even small parts are easy to find. It is depth-tested, so only the
 * pin on the side facing the camera shows.
 */
export function selectionPin(object, c, color) {
  const { w, h } = cutoutSize(c),
    { thickness } = object.userData.panel,
    length = 10 + Math.min(20, Math.max(w, h) * 0.2),
    head = 2.2,
    group = new THREE.Group(),
    material = new THREE.MeshBasicMaterial({ color });
  for (const side of [-1, 1]) {
    const base = side < 0 ? 0 : thickness,
      stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, length, 12), material);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(c.x, -c.y, base + (side * length) / 2);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(head, 20, 12), material);
    ball.position.set(c.x, -c.y, base + side * (length + head * 0.6));
    group.add(stem, ball);
  }
  group.applyMatrix4(object.matrixWorld);
  return group;
}

// ---- Showing, ghosting and picking named parts ----

export function viewParts(model) {
  const parts = [];
  model.traverse((o) => {
    if (o.userData.partId) {
      const ownMesh = (child) =>
        child.isMesh || child.children.some((c) => !c.userData.partId && ownMesh(c));
      if (ownMesh(o)) parts.push({ id: o.userData.partId, name: o.name });
    }
  });
  return parts;
}
export function applyPartVisibility(model, states, ghost = false) {
  model.traverse((o) => {
    if (o.userData.partId) o.visible = states[o.userData.partId] !== "hidden";
    let part = o,
      ghosted = ghost;
    while (part && part !== model) {
      if (part.userData.partId && states[part.userData.partId] === "ghost") ghosted = true;
      part = part.parent;
    }
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      const original = (m.userData.visibilityOriginal ??= {
        opacity: m.opacity,
        transparent: m.transparent,
        depthWrite: m.depthWrite,
      });
      m.opacity = ghosted ? Math.min(original.opacity, 0.2) : original.opacity;
      m.transparent = ghosted || original.transparent;
      m.depthWrite = ghosted ? false : original.depthWrite;
      m.needsUpdate = true;
    }
  });
}
export function hitPart(intersections, model) {
  for (const hit of intersections) {
    if (!hit.object.isMesh) continue;
    let o = hit.object,
      part = null,
      visible = true;
    while (o && o !== model) {
      if (!o.visible) visible = false;
      if (!part && o.userData.partId) part = o.userData.partId;
      o = o.parent;
    }
    if (visible && part) return part;
  }
  return null;
}

// ---- Toolbox pictures of the board models ----

/**
 * Render a small isometric picture of each loaded board model, for the
 * toolbox. Returns {modelId: dataURL}; an empty object without WebGL.
 */
export function renderThumbnails(geometries, size = 160) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return {};
  }
  renderer.setPixelRatio(1);
  renderer.setSize(size, size);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x687565, 2.6));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(1, 2, 3);
  scene.add(light);
  const material = new THREE.MeshStandardMaterial({
    color: 0x23766b,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const result = {};
  for (const [id, geometry] of Object.entries(geometries)) {
    // Board geometry lies in the XY plane (PCB face up along +Z).
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.x = geometry.userData.handedness ?? 1;
    scene.add(mesh);
    const box = new THREE.Box3().setFromObject(mesh),
      centre = box.getCenter(new THREE.Vector3()),
      radius = box.getSize(new THREE.Vector3()).length() / 2;
    camera.left = camera.bottom = -radius * 1.05;
    camera.right = camera.top = radius * 1.05;
    camera.position.copy(centre).add(new THREE.Vector3(0.9, -1.1, 1.6).setLength(radius * 4));
    camera.up.set(0, 0, 1);
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    result[id] = renderer.domElement.toDataURL("image/png");
    scene.remove(mesh);
  }
  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}
