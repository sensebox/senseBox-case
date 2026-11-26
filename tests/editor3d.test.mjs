import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createModel } from "../src/model3d.js";
import { defaults } from "../src/geometry.js";
import { cornerDimensions } from "../src/corner.js";
import { featureAt, footprint, pickPanel, snap } from "../src/editor3d.js";

const ray = (origin, direction) =>
  new THREE.Ray(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize());

test("a ray through the front maps to front panel coordinates", () => {
  const model = createModel(defaults, []),
    setback = cornerDimensions(defaults).setback;
  const hit = pickPanel(ray([40, defaults.height - 12, 200], [0, 0, -1]), model);
  assert.equal(hit.q.id, "front");
  assert.ok(Math.abs(hit.x - (40 - setback)) < 1e-6);
  assert.ok(Math.abs(hit.y - 12) < 1e-6);
});

test("skipped (ghosted) panels let the ray reach the panel behind", () => {
  const model = createModel(defaults, []);
  const hit = pickPanel(ray([40, 20, 200], [0, 0, -1]), model, (id) => id === "front");
  assert.equal(hit.q.id, "back");
  assert.equal(pickPanel(ray([40, 20, 200], [0, 0, 1]), model), null);
});

test("features are picked by their rotated footprint, smallest first", () => {
  const big = {
      id: "big",
      type: "ventilation",
      panel: "front",
      x: 50,
      y: 25,
      rotation: 0,
      width: 40,
      height: 2,
      count: 5,
      spacing: 4,
      clearance: 0,
    },
    small = {
      id: "small",
      type: "jst-ph4",
      panel: "front",
      x: 50,
      y: 25,
      rotation: 90,
      width: 9.8,
      height: 4.5,
      clearance: 0.3,
    },
    other = { ...small, id: "other", panel: "back" };
  const cutouts = [big, small, other];
  assert.equal(featureAt(cutouts, "front", { x: 50, y: 25 }).id, "small");
  assert.equal(featureAt(cutouts, "front", { x: 65, y: 25 }).id, "big");
  // Rotated 90°: the outlet is tall, not wide.
  assert.equal(featureAt([small], "front", { x: 50, y: 29 }).id, "small");
  assert.equal(featureAt([small], "front", { x: 56, y: 25 }), null);
  assert.equal(featureAt(cutouts, "left", { x: 50, y: 25 }), null);
  const corners = footprint(small);
  assert.equal(corners.length, 4);
  assert.ok(corners.every(([x]) => Math.abs(x - 50) <= 2.6));
});

test("drags snap to whole millimetres, or 0.1 mm when fine", () => {
  assert.equal(snap(12.46), 12);
  assert.equal(snap(12.46, true), 12.5);
});
