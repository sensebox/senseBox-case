import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  panels,
  validate,
  dividerSegments,
  compartmentCount,
} from "../src/model/geometry.js";
import { createModel, disposeModel, panelGeometry } from "../src/view3d/model3d.js";
import { defaultMaterial, materialLayout } from "../src/model/material.js";

test("half dividers form three compartments with only the reached wall slotted", () => {
  for (const axis of ["x", "y"])
    for (const side of ["start", "end"])
      for (const wallTabs of [true, false]) {
        const p = {
          ...defaults,
          width: 160,
          depth: 100,
          nx: 1,
          ny: 1,
          wallTabs,
          [axis + "Spans"]: [{ side, target: 0 }],
        };
        assert.deepEqual(validate(p), []);
        assert.equal(compartmentCount(p), 3);
        const all = panels(p),
          partial = all.find((q) => q.id === "d" + axis + "0"),
          full = all.find((q) => q.axis && q.axis !== axis);
        assert.equal(
          full.outline.length,
          wallTabs ? 20 : 4,
          "support has no crossing notch at the T joint",
        );
        assert.equal(partial.outline.length, wallTabs ? 20 : 12);
        const walls = axis === "x" ? ["front", "back"] : ["left", "right"];
        walls.forEach((id, index) =>
          assert.equal(
            all.find((q) => q.id === id).rects.length,
            wallTabs && index === (side === "start" ? 0 : 1) ? 2 : 0,
          ),
        );
        const segment = dividerSegments(p).find((q) => q.axis === axis);
        assert.ok(
          Math.abs(
            partial.w -
              (segment.end -
                segment.start -
                p.clearance +
                (wallTabs ? p.thickness : 0) +
                p.divThickness),
          ) < 1e-8,
        );
        assert.equal(
          side === "start" ? segment.end : segment.start,
          full.at + ((side === "start" ? -1 : 1) * p.divThickness) / 2,
        );
        const model = createModel(p, []),
          mesh = model.children.find((q) => q.name === partial.name);
        assert.ok(
          Math.abs((axis === "x" ? -mesh.position.z : mesh.position.x) - partial.origin) < 1e-8,
        );
        disposeModel(model);
        const geometry = panelGeometry(partial, p);
        assert.ok([...geometry.attributes.position.array].every(Number.isFinite));
        geometry.dispose();
        const layout = materialLayout(p, defaultMaterial);
        assert.deepEqual(layout.errors, []);
        assert.equal(
          layout.groups.flatMap((g) => g.sheets.flatMap((s) => s.parts)).length,
          all.length,
        );
      }
});

test("partial spans follow their support on resize and validate missing supports", () => {
  const p = { ...defaults, nx: 1, ny: 1, xSpans: [{ side: "start", target: 0 }] };
  assert.equal(compartmentCount({ ...p, xSpans: [] }), 4);
  const a = dividerSegments(p)[0],
    b = dividerSegments({ ...p, depth: 150 })[0];
  assert.ok(b.end > a.end);
  assert.ok(validate({ ...p, ny: 0 }).some((e) => e.includes("perpendicular")));
  assert.ok(
    validate({ ...p, ySpans: [{ side: "end", target: 0 }] }).some((e) =>
      e.includes("perpendicular"),
    ),
  );
});

test("internal tabs align with through slots for both axes, ends and thicknesses", () => {
  for (const axis of ["x", "y"])
    for (const side of ["start", "end"])
      for (const divThickness of [2, 4]) {
        const p = {
          ...defaults,
          width: 180,
          depth: 120,
          nx: 1,
          ny: 1,
          wallTabs: false,
          divThickness,
          kerf: 0.16,
          [axis + "Spans"]: [{ side, target: 0 }],
        };
        assert.deepEqual(validate(p), []);
        const all = panels(p),
          partial = all.find((q) => q.axis === axis),
          support = all.find((q) => q.axis && q.axis !== axis);
        assert.equal(support.rects.length, 2);
        for (const [i, slot] of support.rects.entries()) {
          assert.ok(Math.abs(slot.x + slot.w / 2 + support.origin - partial.at) < 1e-8);
          const tabY = i === 0 ? p.tabInset : p.divHeight - p.tabInset - p.tabHeight;
          assert.ok(Math.abs(slot.y + slot.h / 2 - tabY - p.tabHeight / 2) < 1e-8);
          assert.equal(slot.w, p.divThickness + p.clearance);
          assert.equal(slot.h, p.tabHeight + p.clearance);
        }
        const tip = partial.origin + (side === "start" ? partial.w : 0);
        assert.ok(
          Math.abs(
            tip - (support.at + (side === "start" ? 1 : -1) * (divThickness / 2 - p.clearance / 2)),
          ) < 1e-8,
        );
        assert.ok(
          support.extra.includes(`width="${+(divThickness + p.clearance - p.kerf).toFixed(4)}"`),
        );
        const nominal = panels({ ...p, kerf: 0 }).find((q) => q.id === support.id),
          geometry = panelGeometry(nominal, p),
          v = geometry.attributes.position;
        let capArea = 0;
        for (let i = 0; i < v.count; i += 3)
          if ([0, 1, 2].every((j) => Math.abs(v.getZ(i + j)) < 1e-6))
            capArea +=
              Math.abs(
                (v.getX(i + 1) - v.getX(i)) * (v.getY(i + 2) - v.getY(i)) -
                  (v.getX(i + 2) - v.getX(i)) * (v.getY(i + 1) - v.getY(i)),
              ) / 2;
        assert.ok(
          Math.abs(
            capArea -
              (nominal.w * nominal.h -
                2 * (divThickness + p.clearance) * (p.tabHeight + p.clearance)),
          ) < 0.01,
        );
        geometry.dispose();
      }
});

test("internal connections validate tab dimensions even with wall tabs disabled", () => {
  const p = { ...defaults, nx: 1, ny: 1, wallTabs: false, xSpans: [{ side: "start", target: 0 }] };
  assert.ok(validate({ ...p, tabHeight: 20 }).some((e) => e.includes("Tabs need")));
  assert.ok(validate({ ...p, clearance: 3 }).some((e) => e.includes("internal tab engagement")));
});
