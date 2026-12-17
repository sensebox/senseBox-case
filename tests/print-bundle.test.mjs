import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import Module from "manifold-3d";
import { defaults } from "../src/model/geometry.js";
import { defaultMaterial } from "../src/model/material.js";
import { parseProject } from "../src/project/project.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createLevelCorner } from "../src/model/levels.js";
import { printBundle } from "../src/print/printBundle.js";
const wasm = await Module();
wasm.setup();
const raw = readFileSync(new URL("../public/reference/corner.stl", import.meta.url));
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
const p = { ...defaults, width: 180, depth: 140, height: 70, nx: 0 };
async function bundle(p, printed) {
  return unzipSync(
    await printBundle({
      p,
      name: "Test case",
      material: defaultMaterial,
      printed,
      loadCorner: async () => bytes,
    }),
  );
}
function check(files, p, n) {
  const names = Object.keys(files),
    stls = names.filter((n) => n.endsWith(".stl"));
  assert.equal(stls.length, n);
  for (const key of stls) {
    const b = files[key],
      v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    assert(v.getUint32(80, true) > 0);
    assert.equal(b.length, 84 + 50 * v.getUint32(80, true));
  }
  const project = parseProject(strFromU8(files["Test case.sensebox.json"]));
  assert.equal(project.name, "Test case");
  assert.deepEqual(project.design.cutouts, p.cutouts);
  assert.equal(project.design.fullPrint, p.fullPrint);
}
test("hybrid ZIP includes four corner copies and a reopenable project", async () => {
  const files = await bundle(p);
  check(files, p, 4);
  assert(files["printed/corner-4.stl"]);
});
test("printed-panel ZIP includes every panel, shelf and four updated corners", async () => {
  const design = {
    ...p,
    printedPanels: true,
    levels: [{ id: "deck", name: "Deck", height: 32, fabrication: "printed", thickness: 3 }],
  };
  const printed = createPrintedPanels(design, wasm);
  printed.levelCorner = createLevelCorner(design, wasm, bytes);
  const files = await bundle(design, printed);
  check(files, design, 11);
  assert(files["printed/base.stl"]);
  assert(files["printed/level-deck.stl"]);
});
test("fused and mixed bodies include lid and all removable walls without loose corners", async () => {
  for (const mixedWalls of [false, true]) {
    const design = {
      ...p,
      fullPrint: true,
      mixedWalls,
      cutouts: mixedWalls
        ? [
            {
              id: "usb",
              panel: "front",
              type: "qwiic",
              x: 60,
              y: 30,
              rotation: 0,
              width: 7,
              height: 3,
              clearance: 0.3,
            },
          ]
        : [],
    };
    const files = await bundle(design, createPrintedCase(design, wasm));
    check(files, design, mixedWalls ? 3 : 2);
    assert(files["printed/body.stl"]);
    assert(!files["printed/corner-1.stl"]);
    if (mixedWalls) assert(files["printed/front.stl"]);
  }
});
test("laser-only ZIP includes project and separate holder pairs, never laser panels as STL", async () => {
  const design = {
    ...p,
    laserOnly: true,
    cutouts: [
      {
        id: "holder",
        type: "mcu-s2-acrylic-holder",
        panel: "base",
        x: 90,
        y: 70,
        rotation: 0,
        width: 76,
        height: 83.5,
        clearance: 0,
      },
    ],
  };
  check(await bundle(design), design, 1);
  check(await bundle({ ...design, cutouts: [] }), { ...design, cutouts: [] }, 0);
});
test("invalid dimensions and incomplete geometry fail without a partial archive", async () => {
  await assert.rejects(() => bundle({ ...p, width: 1 }), /dimension warnings/);
  await assert.rejects(() => bundle({ ...p, fullPrint: true }), /still generating/);
  await assert.rejects(
    () => bundle({ ...p, printedPanels: true }, { panels: {} }),
    /still generating/,
  );
});
