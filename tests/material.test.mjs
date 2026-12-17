import test from "node:test";
import assert from "node:assert/strict";
import { defaults, panels } from "../src/model/geometry.js";
import { defaultMaterial, materialLayout, sheetSVG } from "../src/model/material.js";

test("every part is packed once, inside margins and separated by the layout gap", () => {
  for (const size of [
    [210, 297],
    [148, 210],
    [100, 150],
  ]) {
    const p = { ...defaults, kerf: 0.3, nx: 2, ny: 1 };
    const m = { ...defaultMaterial, width: size[0], height: size[1] };
    const result = materialLayout(p, m);
    assert.deepEqual(result.errors, []);
    const placed = result.groups.flatMap((g) => g.sheets.flatMap((s) => s.parts));
    assert.deepEqual(
      placed.map((q) => q.part.id).sort(),
      panels(p)
        .map((q) => q.id)
        .sort(),
    );
    for (const group of result.groups)
      for (const sheet of group.sheets) {
        for (const a of sheet.parts) {
          assert.ok(a.x >= m.margin && a.y >= m.margin);
          assert.ok(a.x + a.width <= m.width - m.margin + 1e-8);
          assert.ok(a.y + a.height <= m.height - m.margin + 1e-8);
          for (const b of sheet.parts)
            if (a !== b)
              assert.ok(
                a.x + a.width + p.gap <= b.x + 1e-8 ||
                  b.x + b.width + p.gap <= a.x + 1e-8 ||
                  a.y + a.height + p.gap <= b.y + 1e-8 ||
                  b.y + b.height + p.gap <= a.y + 1e-8,
              );
        }
      }
    assert.equal(result.stockArea, result.sheetCount * m.width * m.height);
  }
});

test("different thicknesses get separate stock and actual sized SVG sheets", () => {
  const p = { ...defaults, divThickness: 2 };
  const result = materialLayout(p, defaultMaterial);
  assert.equal(result.groups.length, 2);
  for (const group of result.groups)
    for (const sheet of group.sheets) {
      assert.ok(
        sheet.parts.every((q) => (q.part.axis ? p.divThickness : p.thickness) === group.thickness),
      );
      const svg = sheetSVG(p, defaultMaterial, sheet);
      assert.match(svg, /width="210mm" height="297mm" viewBox="0 0 210 297"/);
      assert.match(svg, /id="CUT"/);
      assert.ok(!svg.includes("stroke-dasharray"));
      for (const q of sheet.parts) assert.ok(svg.includes(`transform="${q.transform}"`));
    }
});

test("rotation permits narrow sheets; oversized and invalid sheets report errors", () => {
  const m = { ...defaultMaterial, width: 65, height: 130 };
  assert.deepEqual(materialLayout(defaults, m).errors, []);
  assert.ok(materialLayout(defaults, { ...m, rotate: false }).errors.length);
  assert.ok(materialLayout(defaults, { ...m, width: 20, height: 20 }).errors.length);
  for (const width of [0, -1, NaN, Infinity])
    assert.ok(materialLayout(defaults, { ...m, width }).errors.length);
  assert.ok(materialLayout(defaults, { ...m, margin: 33 }).errors.length);
});
