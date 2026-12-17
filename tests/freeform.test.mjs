import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import {
  cornerNode,
  pathShape,
  localNodes,
  pathBounds,
  samplePath,
  editPathPoint,
  setPointMode,
  insertPathPoint,
  roundedNodes,
  primitiveNodes,
} from "../src/cutouts/freeform.js";
import {
  shapePoints,
  generateCustomCutout,
  validateCustomShapes,
} from "../src/cutouts/customCutout.js";
import { editSelectionDimension } from "../src/cutouts/shapeEditing.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaults } from "../src/model/geometry.js";
import { defaultMaterial } from "../src/model/material.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
const wasm = await Module();
wasm.setup();
const base = { id: "path", x: 0, y: 0, rotation: 0 };
const square = () => [cornerNode(0, 0), cornerNode(20, 0), cornerNode(20, 20), cornerNode(0, 20)];
const near = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) < tol, `${a} ≈ ${b}`);
const worldNodes = (s) =>
  localNodes(s).map((n) => {
    const a = (s.rotation * Math.PI) / 180;
    return [
      s.x + n.x * Math.cos(a) - n.y * Math.sin(a),
      s.y + n.x * Math.sin(a) + n.y * Math.cos(a),
    ];
  });

test("closed paths retain exact curve bounds, anchors and normalized editable measurements", () => {
  const nodes = square();
  nodes[0].out = [0, -10];
  nodes[1].in = [20, -10];
  const bounds = pathBounds(nodes);
  near(bounds.minY, -7.5);
  const s = pathShape(base, nodes);
  near(s.width, 20);
  near(s.height, 27.5);
  assert.deepEqual(worldNodes(s), [
    [0, 0],
    [20, 0],
    [20, 20],
    [0, 20],
  ]);
  validateCustomShapes([s]);
  assert.ok(shapePoints(s).length > 10);
  const resized = editSelectionDimension([s], ["path"], "width", 40)[0];
  near(resized.height, 27.5);
  near(resized.width, 40);
  assert.throws(
    () => pathShape(base, [cornerNode(0, 0), cornerNode(10, 0), cornerNode(20, 0)]),
    /dimensions/,
  );
});

test("anchor dragging translates both handles and preserves every other world point after rotation", () => {
  const s = pathShape({ ...base, rotation: 37 }, square()),
    before = worldNodes(s),
    nodes = localNodes(s),
    n = nodes[0];
  const moved = editPathPoint(s, 0, "anchor", { x: before[0][0] - 3, y: before[0][1] - 4 });
  const after = worldNodes(moved);
  near(after[0][0], before[0][0] - 3);
  near(after[0][1], before[0][1] - 4);
  after.slice(1).forEach((p, i) => p.forEach((v, j) => near(v, before[i + 1][j])));
  assert.deepEqual(n.in, [n.x, n.y]);
  validateCustomShapes([moved]);
});

test("smooth handles mirror, independent handles separate and sharp mode clears the curve", () => {
  let s = setPointMode(pathShape(base, square()), 0, "smooth");
  s = editPathPoint(s, 0, "out", { x: 5, y: -4 });
  let n = localNodes(s)[0];
  near(n.in[0] + n.out[0], 2 * n.x);
  near(n.in[1] + n.out[1], 2 * n.y);
  s = setPointMode(s, 0, "independent");
  const previous = worldNodes(s)[0];
  s = editPathPoint(s, 0, "out", { x: 8, y: -2 });
  n = localNodes(s)[0];
  assert.ok(Math.abs(n.in[0] + n.out[0] - 2 * n.x) > 1);
  s = setPointMode(s, 0, "corner");
  n = localNodes(s)[0];
  assert.deepEqual(n.in, [n.x, n.y]);
  assert.deepEqual(n.out, [n.x, n.y]);
  near(worldNodes(s)[0][0], previous[0]);
});

test("splitting a cubic segment preserves its shape and bounds", () => {
  const s = setPointMode(pathShape(base, square()), 0, "smooth"),
    split = insertPathPoint(s, 0);
  near(split.width, s.width);
  near(split.height, s.height);
  near(split.x, s.x);
  near(split.y, s.y);
  const a = shapePoints(s),
    b = shapePoints(split);
  assert.equal(a.length, b.length);
  a.forEach((p, i) => p.forEach((v, j) => near(v, b[i][j])));
  assert.equal(split.nodes.length, s.nodes.length + 1);
});

test("corner radius produces tangent arcs and respects short edges", () => {
  const rounded = roundedNodes(square(), 3),
    bounds = pathBounds(rounded);
  assert.ok(rounded.length > 4);
  near(bounds.maxX, 20);
  near(bounds.maxY, 20);
  const sampled = samplePath(rounded);
  const area =
    Math.abs(
      sampled.reduce((sum, a, i) => {
        const b = sampled[(i + 1) % sampled.length];
        return sum + a[0] * b[1] - a[1] * b[0];
      }, 0),
    ) / 2;
  near(area, 400 - (4 - Math.PI) * 9, 0.08);
  const huge = pathShape(base, roundedNodes(square(), 100));
  validateCustomShapes([huge]);
  const nodes = primitiveNodes({ kind: "rectangle", width: 20, height: 10, cornerRadius: 5 });
  assert.ok(samplePath(nodes).length > 10);
  const cut = generateCustomCutout(
    [
      {
        id: "rounded",
        kind: "rectangle",
        x: 0,
        y: 0,
        width: 20,
        height: 10,
        rotation: 0,
        cornerRadius: 5,
      },
    ],
    wasm,
  );
  near(cut.width, 20);
  near(cut.height, 10);
});

test("paths and rounded primitives save, restore, and remove material in printed exports", () => {
  const s = pathShape(base, roundedNodes(square(), 3));
  const cut = {
    ...generateCustomCutout([s], wasm),
    id: "custom",
    name: "Curved opening",
    panel: "lid",
    x: 60,
    y: 40,
    rotation: 0,
  };
  const p = { ...defaults, nx: 0, ny: 0, printedPanels: true, cutouts: [cut] };
  assert.deepEqual(parseProject(serializeProject("Curves", p, defaultMaterial)).design.cutouts, [
    cut,
  ]);
  const before = createPrintedPanels({ ...p, cutouts: [] }, wasm, ["lid"]).panels.lid.volume,
    after = createPrintedPanels(p, wasm, ["lid"]).panels.lid.volume;
  near(before - after, (400 - (4 - Math.PI) * 9) * p.thickness, 0.3);
  const invalid = { ...s, nodes: s.nodes.map((n) => ({ ...n, in: [Infinity, 0] })) };
  assert.throws(() => validateCustomShapes([invalid]), /path/);
  const tooMany = { ...s, nodes: Array(65).fill(s.nodes[0]) };
  assert.throws(() => validateCustomShapes([tooMany]), /3–64/);
  const broken = JSON.parse(serializeProject("Invalid", p, defaultMaterial));
  broken.design.cutouts[0].customShapes[0].nodes[0].x = NaN;
  assert.throws(() => parseProject(JSON.stringify(broken)), /Invalid/);
});
