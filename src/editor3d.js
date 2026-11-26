import * as THREE from "three";
import { outlineBounds } from "./baseplate.js";
import { cutoutSize } from "./cutouts.js";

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
export function footprint(c) {
  const { w, h } = cutoutSize(c),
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
 * Outline overlay for components on panel objects of `model`: drawn on both
 * faces and on top of everything so it stays visible inside the case.
 */
export function outlineOverlay(model, cutouts, styles) {
  const group = new THREE.Group();
  group.name = "Editor overlay";
  model.updateMatrixWorld(true);
  const objects = {};
  model.traverse((o) => {
    if (o.userData.panel) objects[o.userData.panel.q.id] = o;
  });
  for (const c of cutouts) {
    const style = styles(c),
      object = objects[c.panel];
    if (!style || !object) continue;
    const { thickness } = object.userData.panel,
      corners = footprint(c);
    for (const z of [-0.3, thickness + 0.3]) {
      const geometry = new THREE.BufferGeometry().setFromPoints(
        corners.map(([x, y]) => new THREE.Vector3(x, -y, z)),
      );
      const line = new THREE.LineLoop(
        geometry,
        new THREE.LineBasicMaterial({
          color: style.color,
          transparent: true,
          opacity: style.opacity ?? 1,
          depthTest: false,
        }),
      );
      line.renderOrder = 10;
      line.applyMatrix4(object.matrixWorld);
      group.add(line);
    }
  }
  return group;
}
