import test from "node:test";
import assert from "node:assert/strict";
import { defaults, panels, svg, validate } from "../src/model/geometry.js";
import { placedCuts, cutoutSize, engravingMarkup } from "../src/cutouts/cutouts.js";
import { defaultMaterial, materialLayout, sheetSVG } from "../src/model/material.js";
const item = (type, patch = {}) => ({
  id: type,
  type,
  panel: "front",
  x: 45,
  y: 25,
  rotation: 0,
  width: 24,
  height: 2,
  clearance: 0,
  ...patch,
});

test("ventilation slots retain count, spacing, rotation and kerf compensation", () => {
  const v = item("ventilation", { count: 4, spacing: 4 });
  assert.deepEqual(cutoutSize(v), { w: 24, h: 14 });
  const cuts = placedCuts(v, 0.2);
  assert.equal(cuts.length, 4);
  assert.ok(Math.abs(cuts[0].points[1][0] - cuts[0].points[0][0] - 23.8) < 1e-8);
  assert.equal(cuts[1].points[0][1] - cuts[0].points[0][1], 4);
  assert.equal(placedCuts({ ...v, rotation: 90 }).length, 4);
  const p = { ...defaults, nx: 0, cutouts: [v] };
  assert.deepEqual(validate(p), []);
  assert.equal(panels(p).find((q) => q.id === "front").customCuts.length, 4);
  assert.ok(
    validate({ ...p, cutouts: [{ ...v, spacing: 2 }] }).some((e) => e.includes("ventilation")),
  );
});

test("wall mounting has two circular through holes at specified centres", () => {
  const v = item("wall-mount", { width: 30, height: 4 });
  const cuts = placedCuts(v);
  assert.equal(cuts.length, 2);
  assert.equal(cuts[1].points[0][0] - cuts[0].points[0][0], 30);
  assert.match(cuts[0].d, /a2,2/);
  assert.deepEqual(validate({ ...defaults, nx: 0, cutouts: [v] }), []);
});

test("engraving is escaped and exported separately in individual and sheet SVGs", () => {
  const decorations = [
    item("engrave-text", { height: 6, text: 'A & <B> "test"' }),
    item("engrave-rect", { height: 8 }),
    item("engrave-ellipse", { height: 8 }),
  ];
  const p = { ...defaults, cutouts: decorations };
  const q = panels(p).find((q) => q.id === "front");
  assert.equal(q.customCuts.length, 0);
  assert.equal(q.customSVG, "");
  const markup = engravingMarkup(q, p);
  assert.match(markup, /A &amp; &lt;B&gt; &quot;test&quot;/);
  assert.match(markup, /<rect/);
  assert.match(markup, /<ellipse/);
  const layout = materialLayout(p, defaultMaterial);
  const sheet = layout.groups
    .flatMap((g) => g.sheets)
    .find((s) => s.parts.some((q) => q.part.id === "front"));
  for (const output of [svg(p, "front"), sheetSVG(p, defaultMaterial, sheet)]) {
    const [cut, engrave] = output.split('id="ENGRAVE"');
    assert.ok(!cut.includes("<text"));
    assert.match(engrave, /<text/);
    assert.match(engrave, /stroke="#0000ff"/);
  }
  assert.ok(
    validate({ ...p, cutouts: [{ ...decorations[0], x: 0 }] }).some((e) => e.includes("engraving")),
  );
});
