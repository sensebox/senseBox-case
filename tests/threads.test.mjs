import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "manifold-3d";
import { metricScrews, printedThread, threadCutter } from "../src/model/threads.js";
import { defaults, panels, validate } from "../src/model/geometry.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createLevelCorner, levelLedges } from "../src/model/levels.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
import { bounds } from "../src/cutouts/cutouts.js";
const wasm = await Module();
wasm.setup();
const p = { ...defaults, width: 180, depth: 120, height: 100, nx: 0 };
const buffer = fs.readFileSync(new URL("../public/reference/corner.stl", import.meta.url)),
  bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
function check(data) {
  assert(data.volume > 0);
  assert(data.positions.every(Number.isFinite));
}
test("metric thread cutters contain real helical grooves at the selected pitch", () => {
  for (const screw of metricScrews) {
    const spec = printedThread("thread:" + screw.id, 8, 2),
      solid = threadCutter(wasm, spec);
    assert.equal(solid.status(), "NoError");
    assert(solid.volume() > Math.PI * (spec.d3 / 2) ** 2 * spec.depth);
    assert(solid.volume() < Math.PI * (spec.d1 / 2) ** 2 * spec.depth);
    const maxX = (z) => {
      const slice = solid.slice(z);
      const value = Math.max(
        ...slice
          .toPolygons()
          .flat()
          .map((v) => v[0]),
      );
      slice.delete();
      return value;
    };
    assert(Math.abs(maxX(screw.pitch * 2) - maxX(screw.pitch * 2.5)) > 0.02);
    solid.delete();
  }
});
test("printed threads work in standalone corners, shelf ledges and printed mounting bosses", () => {
  const corner = { ...p, insert: "thread:m4", cornerScrewLength: 12 };
  assert.deepEqual(validate(corner), []);
  check(createLevelCorner(corner, wasm, bytes));
  const shelf = {
    ...p,
    levelInsert: "thread:m3",
    levelScrewLength: 10,
    levels: [{ id: "s", name: "Shelf", height: 40 }],
  };
  assert.deepEqual(validate(shelf), []);
  const ledges = levelLedges(shelf, wasm);
  assert.equal(ledges.length, 4);
  ledges.forEach((l) => {
    assert.equal(l.status(), "NoError");
    l.delete();
  });
  for (const panel of ["base", "front", "back", "left", "right"]) {
    const design = {
      ...p,
      fullPrint: true,
      cutouts: [
        {
          id: "mount",
          type: "senseBox_25x25-holes",
          panel,
          x: 50,
          y: 50,
          rotation: 0,
          mountInsert: "thread:m3",
          screwLength: 8,
          clampedThickness: 2,
          bossHeight: 8,
          threadTolerance: 0.15,
        },
      ],
    };
    assert.deepEqual(validate(design), []);
    check(createPrintedCase(design, wasm).body);
  }
  const plate = {
    ...p,
    printedPanels: true,
    cutouts: [
      {
        id: "m",
        type: "senseBox_25x25-holes",
        panel: "base",
        x: 80,
        y: 50,
        rotation: 0,
        mountInsert: "thread:m4",
        screwLength: 10,
        clampedThickness: 2,
        bossHeight: 10,
      },
    ],
  };
  check(createPrintedPanels(plate, wasm, ["base"]).panels.base);
  assert.equal(
    parseProject(serializeProject("thread", plate, defaultMaterial)).design.cutouts[0].mountInsert,
    "thread:m4",
  );
});
test("through holes match metric screws and reject insufficient nut clearance", () => {
  const c = {
    id: "m",
    type: "senseBox_25x25-holes",
    panel: "base",
    x: 80,
    y: 50,
    rotation: 0,
    mountInsert: "none",
    screwSize: "m4",
    screwLength: 16,
    clampedThickness: 2,
  };
  const design = { ...p, cutouts: [c] };
  assert.deepEqual(validate(design), []);
  for (const cut of panels(design)[0].customCuts) {
    const box = bounds(cut.points);
    assert(Math.abs(box.x1 - box.x0 - 4.3) < 1e-8);
  }
  assert(
    validate({ ...design, cutouts: [{ ...c, screwLength: 4 }] }).some((e) =>
      e.includes("longer screw"),
    ),
  );
});
