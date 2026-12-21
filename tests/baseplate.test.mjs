import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import { defaults, panels, validate, svg } from "../src/model/geometry.js";
import { outlineBounds } from "../src/model/polygons.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { defaultMaterial, materialLayout } from "../src/model/material.js";
import { serializeProject, parseProject } from "../src/project/project.js";
const p = { ...defaults, nx: 0, ny: 0, baseFront: 20, baseRight: 15, baseBack: 10, baseLeft: 25 };
test("base extensions preserve the core, wall panels and hole positions", () => {
  const before = panels(defaults),
    after = panels(p),
    base = after[0],
    b = outlineBounds(base);
  assert.equal(b.x, -25);
  assert.equal(b.y, -20);
  assert.equal(b.w, p.width + 40);
  assert.equal(b.h, p.depth + 30);
  assert.deepEqual(base.coreOutline, before[0].outline);
  assert.deepEqual(base.holes, before[0].holes);
  assert.deepEqual(
    after.find((q) => q.id === "lid").outline,
    before.find((q) => q.id === "lid").outline,
  );
  const c = {
    id: "mount",
    type: "skadis-mount",
    panel: "base",
    x: p.width / 2,
    y: -10,
    rotation: 0,
    width: 40,
    height: 4.5,
    clearance: 0,
  };
  assert.deepEqual(validate({ ...p, cutouts: [c] }), []);
  const packed = materialLayout(p, defaultMaterial);
  assert.deepEqual(packed.errors, []);
  assert(svg(p, "base").includes("translate(30 25)"));
});
test("extension profiles persist and cannot import vertices inside the case", () => {
  const design = { ...p, baseProfiles: { front: [0, 0.5, 1, 0.5, 0] } };
  const reopened = parseProject(serializeProject("test", design, defaultMaterial));
  assert.deepEqual(reopened.design.baseProfiles, design.baseProfiles);
  assert.deepEqual(panels(reopened.design)[0].outline, panels(design)[0].outline);
  assert.throws(() =>
    parseProject(
      serializeProject(
        "test",
        { ...design, baseProfiles: { front: [0, 0, -1, 0, 0] } },
        defaultMaterial,
      ),
    ),
  );
});
test("printed extensions add only base thickness, not full-height walls", async () => {
  const wasm = await Module();
  wasm.setup();
  const plain = { ...defaults, nx: 0, ny: 0, fullPrint: true };
  const a = createPrintedCase(plain, wasm),
    b = createPrintedCase({ ...p, fullPrint: true }, wasm);
  const area = (points) =>
    Math.abs(
      points.reduce((s, v, i) => {
        const w = points[(i + 1) % points.length];
        return s + v[0] * w[1] - v[1] * w[0];
      }, 0),
    ) / 2;
  const added = (area(panels(p)[0].outline) - area(panels(plain)[0].outline)) * p.thickness;
  assert(Math.abs(b.body.volume - a.body.volume - added) < 0.01);
});
