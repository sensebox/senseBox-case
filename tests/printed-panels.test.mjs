import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import { defaults, panels, validate } from "../src/model/geometry.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
const wasm = await Module();
wasm.setup();

test("printed panels retain groove-compatible thickness and connected joints", () => {
  const p = {
    ...defaults,
    printedPanels: true,
    cornerClearance: 0.2,
    width: 200,
    depth: 150,
    nx: 1,
    ny: 1,
    xSpans: [{ side: "start", target: 0 }],
  };
  assert.deepEqual(validate(p), []);
  const result = createPrintedPanels(p, wasm);
  assert.deepEqual(
    Object.keys(result.panels),
    panels(p).map((q) => q.id),
  );
  for (const q of panels(p)) {
    const mesh = result.panels[q.id],
      zs = Array.from(mesh.positions).filter((_, i) => i % 3 === 2);
    assert.equal(Math.min(...zs), 0);
    assert.equal(Math.max(...zs), q.axis ? p.divThickness : p.thickness);
    const edges = new Map();
    for (let i = 0; i < mesh.indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = mesh.indices[i + j],
          b = mesh.indices[i + ((j + 1) % 3)],
          key = [Math.min(a, b), Math.max(a, b)].join(",");
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    assert.ok([...edges.values()].every((n) => n === 2));
  }
  assert.equal(
    parseProject(serializeProject("Panels", p, defaultMaterial)).design.printedPanels,
    true,
  );
});

test("wall inserts print facing up and are previewed on the inside of each wall", () => {
  for (const panel of ["front", "back", "left", "right", "base", "lid"]) {
    const p = {
      ...defaults,
      printedPanels: true,
      width: 200,
      depth: 150,
      nx: 0,
      cutouts: [
        {
          id: "holes",
          type: "senseBox_25x25-holes",
          panel,
          x: 40,
          y: 25,
          rotation: 0,
          mountInsert: "m3",
          bossHeight: 9,
        },
      ],
    };
    assert.deepEqual(validate(p), []);
    const result = createPrintedPanels(p, wasm),
      mesh = result.panels[panel];
    const zs = Array.from(mesh.positions).filter((_, i) => i % 3 === 2);
    assert.equal(Math.min(...zs), 0);
    assert.equal(Math.max(...zs), 12);
    const scene = createModel(p, [], { printed: result, showLid: true });
    assert.ok(scene.getObjectByName("Corner 1"));
    assert.ok(scene.getObjectByName("Printed " + panels(p).find((q) => q.id === panel).name));
    disposeModel(scene);
  }
});
