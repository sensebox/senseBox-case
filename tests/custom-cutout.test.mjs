import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import {
  generateCustomCutout,
  shapePoints,
  shapeBounds,
  validateCustomShapes,
} from "../src/cutouts/customCutout.js";
import { placedCuts } from "../src/cutouts/cutouts.js";
import { defaults, svg } from "../src/model/geometry.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
const wasm = await Module();
wasm.setup();
const shape = (patch = {}) => ({
  id: "a",
  kind: "rectangle",
  x: 0,
  y: 0,
  width: 20,
  height: 10,
  rotation: 0,
  ...patch,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} ≈ ${b}`);

test("basic shapes preserve precise dimensions and rotate around their centres", () => {
  for (const kind of ["rectangle", "square", "circle", "ellipse", "triangle"]) {
    const s = shape({
      kind,
      width: 12.34,
      height: ["square", "circle"].includes(kind) ? 12.34 : 7.8,
      x: 4,
      y: -3,
    });
    const cut = generateCustomCutout([s], wasm);
    near(cut.width, s.width);
    near(cut.height, s.height);
  }
  const b = shapeBounds([shapePoints(shape({ rotation: 90 }))]);
  near(b.width, 10);
  near(b.height, 20);
  near(b.x, -5);
});

test("overlapping and contained shapes merge; separated shapes retain spacing", () => {
  const merged = generateCustomCutout([shape(), shape({ id: "b", x: 10 })], wasm);
  assert.equal(merged.contours.length, 1);
  near(merged.width, 30);
  near(merged.height, 10);
  const contained = generateCustomCutout(
    [shape(), shape({ id: "b", kind: "circle", width: 5, height: 5 })],
    wasm,
  );
  assert.equal(contained.contours.length, 1);
  near(contained.width, 20);
  const separate = generateCustomCutout([shape(), shape({ id: "b", x: 30 })], wasm);
  assert.equal(separate.contours.length, 2);
  near(separate.width, 50);
  const touching = generateCustomCutout([shape(), shape({ id: "b", x: 20 })], wasm);
  assert.equal(touching.contours.length, 1);
  near(touching.width, 40);
});

test("empty, invalid and island designs fail with useful errors", () => {
  assert.throws(() => generateCustomCutout([], wasm), /1–50/);
  for (const patch of [
    { width: 0 },
    { x: Infinity },
    { kind: "unknown" },
    { kind: "square" },
    { height: NaN },
  ])
    assert.throws(() => validateCustomShapes([shape(patch)]));
  assert.throws(
    () =>
      generateCustomCutout(
        [
          shape({ width: 20, height: 2, y: -9 }),
          shape({ id: "b", width: 20, height: 2, y: 9 }),
          shape({ id: "c", width: 2, height: 20, x: -9 }),
          shape({ id: "d", width: 2, height: 20, x: 9 }),
        ],
        wasm,
      ),
    /island/,
  );
});

test("generated cutouts survive project files and feed kerf, SVG and printed exports", () => {
  const c = {
    ...generateCustomCutout([shape({ width: 12.34, height: 7.8 })], wasm),
    id: "custom",
    name: "My opening",
    panel: "lid",
    x: 60,
    y: 40,
    rotation: 0,
  };
  const p = { ...defaults, nx: 0, ny: 0, cutouts: [c], printedPanels: true };
  const restored = parseProject(serializeProject("Custom", p, defaultMaterial));
  assert.deepEqual(restored.design.cutouts, [c]);
  const b = shapeBounds(placedCuts(c, 0.2).map((c) => c.points));
  near(b.width, 12.14);
  near(b.height, 7.6);
  assert.ok(svg(p, "lid").includes("translate(60 40)"));
  const plain = createPrintedPanels({ ...p, cutouts: [] }, wasm, ["lid"]).panels.lid;
  const cut = createPrintedPanels(p, wasm, ["lid"]).panels.lid;
  near(plain.volume - cut.volume, c.width * c.height * p.thickness);
  const invalid = JSON.parse(serializeProject("Bad", p, defaultMaterial));
  invalid.design.cutouts[0].customShapes[0].width = -1;
  assert.throws(() => parseProject(JSON.stringify(invalid)), /Invalid project/);
});
