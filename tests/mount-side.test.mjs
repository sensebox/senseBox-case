import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import Module from "manifold-3d";
import { defaults, panels } from "../src/model/geometry.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { mountingBosses } from "../src/cutouts/mountingBosses.js";
import { canMountOutside, mountsOutside } from "../src/model/panelSides.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";

const wasm = await Module();
wasm.setup();
const base = { ...defaults, width: 200, depth: 160, height: 90, nx: 0, ny: 0 };
const board = (panel, mountSide, extra = {}) => ({
  id: "mcu",
  type: "MCU-S2-holes",
  panel,
  x: 60,
  y: 45,
  rotation: 0,
  standoff: 5,
  ...(mountSide ? { mountSide } : {}),
  ...extra,
});

test("components default to inside, the display enclosure to outside, dividers have no outside", () => {
  assert.equal(mountsOutside(board("front")), false);
  assert.equal(mountsOutside(board("front", "outside")), true);
  assert.equal(mountsOutside({ type: "oled-magnet-enclosure", panel: "lid" }), true);
  assert.equal(
    mountsOutside({ type: "oled-magnet-enclosure", panel: "lid", mountSide: "inside" }),
    false,
  );
  assert.equal(canMountOutside(board("dx0")), false);
  assert.equal(mountsOutside(board("dx0", "outside")), false);
});

test("board previews sit on the chosen side of every outer panel, never mirrored", () => {
  const electronics = new THREE.BoxGeometry(74, 68, 8);
  const centre = new THREE.Vector3(base.width / 2, base.height / 2, -base.depth / 2);
  for (const panel of ["base", "lid", "front", "back", "left", "right"])
    for (const mountSide of ["inside", "outside"]) {
      const p = { ...base, cutouts: [board(panel, mountSide)] };
      const model = createModel(p, [], { showLid: true, electronics });
      model.updateMatrixWorld(true);
      let mesh, plate;
      model.traverse((o) => {
        if (o.userData.partId === "board-mcu") mesh = o;
        if (o.userData.partId === panel) plate = o;
      });
      const label = `${panel} ${mountSide}`;
      assert.ok(mesh.matrixWorld.determinant() > 0, `${label}: board is mirrored`);
      // Compare the board centre with the panel mid-plane, seen from the case centre.
      const boardCentre = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld),
        mid = new THREE.Vector3(60, -45, plate.userData.panel.thickness / 2).applyMatrix4(
          plate.matrixWorld,
        );
      assert.equal(
        boardCentre.distanceTo(centre) > mid.distanceTo(centre),
        mountSide === "outside",
        `${label}: board on the wrong side`,
      );
      disposeModel(model);
    }
  electronics.dispose();
});

test("printed mounting bosses grow on the component's side", () => {
  const fastened = { mountInsert: "m3", bossHeight: 10 };
  const panelsMode = { ...base, printedPanels: true, cornerClearance: 0.2 };
  for (const mountSide of ["inside", "outside"]) {
    const p = { ...panelsMode, cutouts: [board("front", mountSide, fastened)] };
    const q = panels(p).find((x) => x.id === "front");
    assert.equal(mountingBosses(p, q)[0].outside, mountSide === "outside");
    const zs = Array.from(createPrintedPanels(p, wasm, ["front"]).panels.front.positions).filter(
      (_, i) => i % 3 === 2,
    );
    // Panels print inner face up: inside bosses rise above it, outside bosses hang below.
    if (mountSide === "inside")
      assert.ok(Math.max(...zs) > p.thickness + 9.9 && Math.min(...zs) >= 0);
    else assert.ok(Math.min(...zs) < -9.9 && Math.max(...zs) <= p.thickness + 1e-9);
  }
  // A fused body: outside bosses on the front wall stand proud of its outer face (Y = 0).
  for (const mountSide of ["inside", "outside"]) {
    const p = {
      ...base,
      fullPrint: true,
      lid: false,
      cutouts: [board("front", mountSide, fastened)],
    };
    const ys = Array.from(createPrintedCase(p, wasm).body.positions).filter((_, i) => i % 3 === 1);
    assert.equal(Math.min(...ys) < -9.9, mountSide === "outside");
  }
});

test("the mounting side is saved with the project", () => {
  const p = { ...base, cutouts: [board("left", "outside")] };
  const restored = parseProject(serializeProject("Side", p, defaultMaterial));
  assert.equal(restored.design.cutouts[0].mountSide, "outside");
  assert.throws(() =>
    parseProject(
      serializeProject("Side", { ...p, cutouts: [board("left", "sideways")] }, defaultMaterial),
    ),
  );
});
