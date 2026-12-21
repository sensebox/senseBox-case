import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import { defaults, panels, validate } from "../src/model/geometry.js";
import { cornerDimensions } from "../src/model/dimensions.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { panelThickness } from "../src/model/dimensions.js";
const wasm = await Module();
wasm.setup();

test("printed walls use the exact entered thickness independently of base/lid thickness", () => {
  for (const printedWallThickness of [0.8, 1.2, 2, 4]) {
    const p = {
      ...defaults,
      fullPrint: true,
      width: 200,
      depth: 160,
      nx: 0,
      thickness: 5,
      printedWallThickness,
    };
    assert.deepEqual(validate(p), []);
    const cd = cornerDimensions(p);
    assert.ok(Math.abs(cd.interior - cd.wallOffset - printedWallThickness) < 1e-8);
    const original = createPrintedCase(p, wasm);
    for (const panel of ["front", "back", "left", "right"]) {
      const cutout = {
        id: "test",
        type: "qwiic",
        panel,
        x: 40,
        y: 25,
        rotation: 0,
        width: 7,
        height: 3,
        clearance: 0,
      };
      const cut = createPrintedCase({ ...p, cutouts: [cutout] }, wasm);
      assert.ok(
        Math.abs(original.body.volume - cut.body.volume - 21 * printedWallThickness) < 1e-6,
      );
    }
    const other = cornerDimensions({ ...p, thickness: 2 });
    assert.equal(cd.interior, other.interior);
    assert.equal(cd.footprint, other.footprint);
    const modular = { ...p, fullPrint: false, printedPanels: true },
      result = createPrintedPanels(modular, wasm);
    for (const q of panels(modular)) {
      const zs = Array.from(result.panels[q.id].positions).filter((_, i) => i % 3 === 2);
      assert.ok(Math.abs(Math.max(...zs) - panelThickness(modular, q)) < 1e-6);
    }
  }
});

test("mixed removable panels and grooves follow wall thickness rather than base thickness", () => {
  const p = {
    ...defaults,
    fullPrint: true,
    mixedWalls: true,
    width: 200,
    depth: 160,
    nx: 0,
    thickness: 5,
    printedWallThickness: 1.2,
    cornerClearance: 0.2,
    cutouts: [
      {
        id: "test",
        type: "qwiic",
        panel: "front",
        x: 40,
        y: 25,
        rotation: 0,
        width: 7,
        height: 3,
        clearance: 0,
      },
    ],
  };
  const result = createPrintedCase(p, wasm),
    zs = Array.from(result.panels.front.positions).filter((_, i) => i % 3 === 2);
  assert.ok(Math.abs(Math.max(...zs) - 1.2) < 1e-6);
  assert.ok(Math.abs(cornerDimensions(p).slot - 1.4) < 1e-8);
  assert.ok(
    cornerDimensions({ ...p, printedWallThickness: 0.8 }).interior < cornerDimensions(p).interior,
  );
});

test("fused wall faces align with all base edges at the exact wall thickness", () => {
  for (const mixedWalls of [false, true])
    for (const printedWallThickness of [1, 3, 5]) {
      const p = {
        ...defaults,
        fullPrint: true,
        mixedWalls,
        printedWallThickness,
        width: 200,
        depth: 160,
        nx: 0,
        cutouts: mixedWalls
          ? [
              {
                id: "opening",
                type: "qwiic",
                panel: "front",
                x: 40,
                y: 25,
                rotation: 0,
                width: 7,
                height: 3,
                clearance: 0,
              },
            ]
          : [],
      };
      const data = createPrintedCase(p, wasm).body;
      const body = new wasm.Manifold(
        new wasm.Mesh({ numProp: 3, vertProperties: data.positions, triVerts: data.indices }),
      );
      const probe = (x, y) => {
        const cube = wasm.Manifold.cube([0.1, 0.1, 0.1]),
          at = cube.translate([x, y, p.thickness + 20]),
          hit = body.intersect(at),
          volume = hit.volume();
        hit.delete();
        at.delete();
        cube.delete();
        return volume;
      };
      const wall = printedWallThickness;
      for (const [edge, inside] of [
        !mixedWalls
          ? [
              [100, 0],
              [100, wall + 0.1],
            ]
          : null,
        [
          [100, p.depth - 0.1],
          [100, p.depth - wall - 0.2],
        ],
        [
          [0, 80],
          [wall + 0.1, 80],
        ],
        [
          [p.width - 0.1, 80],
          [p.width - wall - 0.2, 80],
        ],
      ].filter(Boolean)) {
        assert.ok(probe(...edge) > 0.00099, "wall reaches the outside base edge");
        assert.ok(probe(...inside) < 1e-8, "wall does not exceed its chosen thickness");
      }
      body.delete();
    }
});
