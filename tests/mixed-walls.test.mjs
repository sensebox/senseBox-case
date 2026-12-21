import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import { defaults, validate } from "../src/model/geometry.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { cornerDimensions } from "../src/model/dimensions.js";
import { removableWalls } from "../src/model/fabrication.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { serializeProject, parseProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
const wasm = await Module();
wasm.setup();
const p0 = {
  ...defaults,
  width: 200,
  depth: 160,
  nx: 0,
  fullPrint: true,
  mixedWalls: true,
  cornerClearance: 0.2,
};
const opening = (panel) => ({
  id: panel,
  type: "qwiic",
  panel,
  x: 45,
  y: 25,
  width: 7,
  height: 3,
  clearance: 0,
  rotation: 0,
});
function solid(mesh) {
  return new wasm.Manifold(
    new wasm.Mesh({ numProp: 3, vertProperties: mesh.positions, triVerts: mesh.indices }),
  );
}
function connected(mesh) {
  const s = solid(mesh),
    parts = s.decompose();
  assert.equal(s.status(), "NoError");
  assert.equal(parts.length, 1);
  parts.forEach((v) => v.delete());
  s.delete();
}

test("only side walls with physical cutouts detach; the selection follows edits", () => {
  const p = {
    ...p0,
    cutouts: [
      opening("front"),
      opening("base"),
      {
        id: "label",
        type: "engrave-text",
        panel: "back",
        x: 40,
        y: 20,
        width: 10,
        height: 5,
        text: "Hi",
        rotation: 0,
      },
    ],
  };
  assert.deepEqual(removableWalls(p), ["front"]);
  assert.deepEqual(
    removableWalls({ ...p, cutouts: [{ ...opening("right"), mountInsert: "m3" }] }),
    ["right"],
  );
  assert.deepEqual(removableWalls({ ...p, cutouts: [] }), []);
  assert.deepEqual(removableWalls({ ...p, mixedWalls: false }), []);
});

test("mixed cases generate connected bodies and fitting removable walls for every combination", () => {
  for (const ids of [
    [],
    ["front"],
    ["back"],
    ["left"],
    ["right"],
    ["front", "back"],
    ["front", "left"],
    ["front", "back", "left", "right"],
  ]) {
    const p = { ...p0, cutouts: ids.map(opening) },
      cd = cornerDimensions(p),
      result = createPrintedCase(p, wasm);
    assert.deepEqual(validate(p), []);
    assert.deepEqual(Object.keys(result.panels).sort(), ids.slice().sort());
    connected(result.body);
    connected(result.lid);
    const body = solid(result.body);
    for (const id of ids) {
      connected(result.panels[id]);
      const panel = solid(result.panels[id]);
      const m =
        id === "front"
          ? [
              1,
              0,
              0,
              0,
              0,
              0,
              -1,
              0,
              0,
              1,
              0,
              0,
              cd.setback,
              cd.wallOffset,
              p.thickness + p.height,
              1,
            ]
          : id === "back"
            ? [
                1,
                0,
                0,
                0,
                0,
                0,
                -1,
                0,
                0,
                -1,
                0,
                0,
                cd.setback,
                p.depth - cd.wallOffset,
                p.thickness + p.height,
                1,
              ]
            : id === "left"
              ? [
                  0,
                  1,
                  0,
                  0,
                  0,
                  0,
                  -1,
                  0,
                  1,
                  0,
                  0,
                  0,
                  cd.wallOffset,
                  cd.setback,
                  p.thickness + p.height,
                  1,
                ]
              : [
                  0,
                  1,
                  0,
                  0,
                  0,
                  0,
                  -1,
                  0,
                  -1,
                  0,
                  0,
                  0,
                  p.width - cd.wallOffset,
                  cd.setback,
                  p.thickness + p.height,
                  1,
                ];
      const placed = panel.transform(m),
        overlap = body.intersect(placed);
      assert.ok(overlap.volume() < 1e-7, `${id} must not intersect its rails`);
      // A panel can slide vertically through the open top without hitting the body.
      const raised = placed.translate([0, 0, p.height / 2]),
        blocked = body.intersect(raised);
      assert.ok(blocked.volume() < 1e-7);
      blocked.delete();
      raised.delete();
      overlap.delete();
      placed.delete();
      panel.delete();
    }
    body.delete();
  }
});

test("insert walls have bosses, dividers remain fused, and mixed preview/project state persist", () => {
  const p = {
    ...p0,
    nx: 1,
    ny: 1,
    xSpans: [{ side: "start", target: 0 }],
    cutouts: [
      {
        id: "sensor",
        type: "senseBox_25x25-holes",
        panel: "front",
        x: 45,
        y: 25,
        rotation: 0,
        mountInsert: "m3",
        bossHeight: 9,
      },
    ],
  };
  const result = createPrintedCase(p, wasm);
  connected(result.body);
  connected(result.panels.front);
  const z = Array.from(result.panels.front.positions).filter((_, i) => i % 3 === 2);
  assert.equal(Math.max(...z), 12);
  const scene = createModel(p, [], { printed: result, showLid: true });
  assert.ok(scene.getObjectByName("Printed body"));
  assert.ok(scene.getObjectByName("Printed Front"));
  assert.ok(!scene.getObjectByName("Corner 1"));
  disposeModel(scene);
  assert.equal(parseProject(serializeProject("Mixed", p, defaultMaterial)).design.mixedWalls, true);
  const open = createPrintedCase({ ...p, lid: false }, wasm);
  assert.equal(open.lid, null);
  connected(open.body);
});
