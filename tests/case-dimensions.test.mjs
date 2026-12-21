import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model/geometry.js";
import {
  caseDimensions,
  setCaseDimension,
  updateDimensionParameter,
} from "../src/model/dimensions.js";

const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
test("total height includes the base and optional lid; entering it updates wall height", () => {
  for (const lid of [false, true]) {
    const p = { ...defaults, height: 50, thickness: 3, lid };
    assert.equal(caseDimensions(p).outer.height, lid ? 56 : 53);
    const next = setCaseDimension(p, "outer", "height", 80);
    assert.equal(next.height, lid ? 74 : 77);
    assert.equal(caseDimensions(next).outer.height, 80);
    assert.equal(setCaseDimension(p, "inner", "height", 80).height, 80);
  }
});
test("interior accounts for inset panels, laser walls and fused walls", () => {
  const p = {
    ...defaults,
    width: 120,
    depth: 90,
    cornerSize: 11,
    cornerClearance: 0,
    thickness: 3,
  };
  assert.equal(caseDimensions(p).inner.width, 110.5);
  assert.equal(caseDimensions({ ...p, laserOnly: true }).inner.width, 108);
  assert.equal(caseDimensions({ ...p, fullPrint: true, printedWallThickness: 2 }).inner.width, 116);
  assert.equal(
    caseDimensions({ ...p, printedPanels: true, printedWallThickness: 2 }).inner.width,
    112.5,
  );
  const mixed = {
    ...p,
    fullPrint: true,
    mixedWalls: true,
    printedWallThickness: 2,
    cutouts: [{ type: "qwiic", panel: "left" }],
  };
  assert.equal(caseDimensions(mixed).inner.width, 114.25);
  assert.equal(caseDimensions(mixed).inner.depth, 86);
});
test("dimension inputs round trip in every fabrication mode without changing other axes", () => {
  for (const flags of [
    {},
    { laserOnly: true },
    { fullPrint: true },
    { printedPanels: true },
    { fullPrint: true, mixedWalls: true },
  ]) {
    const p = { ...defaults, ...flags };
    for (const mode of ["inner", "outer"])
      for (const axis of ["width", "depth", "height"]) {
        const next = setCaseDimension(p, mode, axis, 123.45);
        close(caseDimensions(next)[mode][axis], 123.45);
        for (const other of ["width", "depth", "height"].filter((x) => x !== axis))
          assert.equal(next[other], p[other]);
      }
  }
});
test("thickness and lid edits preserve the chosen dimension reference", () => {
  const p = { ...defaults, lid: true, height: 60 };
  for (const mode of ["inner", "outer"])
    for (const [key, value] of [
      ["thickness", 5],
      ["lid", false],
    ]) {
      const before = caseDimensions(p)[mode],
        after = caseDimensions(updateDimensionParameter(p, mode, key, value))[mode];
      for (const axis of ["width", "depth", "height"]) close(after[axis], before[axis]);
    }
  const printed = { ...p, fullPrint: true, printedWallThickness: 2 };
  const next = updateDimensionParameter(printed, "inner", "printedWallThickness", 4);
  assert.equal(next.width, printed.width + 4);
  assert.equal(next.depth, printed.depth + 4);
});
