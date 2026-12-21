import test from "node:test";
import assert from "node:assert/strict";
import { defaults, panels, validate, svg } from "../src/model/geometry.js";
import { fingerStations } from "../src/model/fingerJoints.js";
import { createModel, disposeModel, panelGeometry } from "../src/view3d/model3d.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial, materialLayout } from "../src/model/material.js";
test("laser-only walls mate with base and lid slots without printed corners", () => {
  for (const thickness of [2, 3, 5])
    for (const kerf of [0, 0.15]) {
      const p = {
        ...defaults,
        laserOnly: true,
        width: 180,
        depth: 120,
        height: 70,
        thickness,
        kerf,
        fingerWidth: 12,
        nx: 0,
      };
      assert.deepEqual(validate(p), []);
      const parts = panels(p),
        base = parts[0],
        front = parts.find((q) => q.id === "front");
      assert(parts.every((q) => q.holes.length === 0));
      for (const [a, b] of fingerStations(front.w, p)) {
        assert(
          base.rects.some(
            (r) =>
              Math.abs(r.x - (thickness + a - p.clearance / 2)) < 1e-8 &&
              Math.abs(r.w - (b - a + p.clearance)) < 1e-8,
          ),
        );
      }
      for (const q of parts) {
        const g = panelGeometry(q, p);
        assert([...g.attributes.position.array].every(Number.isFinite));
        g.dispose();
      }
      const model = createModel(p, [], { showLid: true });
      assert.equal(model.children.length, 6);
      assert(!model.children.some((o) => o.name.startsWith("Corner")));
      disposeModel(model);
      assert.equal(materialLayout(p, defaultMaterial).errors.length, 0);
      assert(svg(p).includes(front.path));
    }
});
test("finger joints coexist with dividers, extensions and project restoration", () => {
  const p = { ...defaults, laserOnly: true, width: 180, depth: 120, nx: 1, ny: 1, baseFront: 20 };
  assert.deepEqual(validate(p), []);
  const restored = parseProject(serializeProject("Laser case", p, defaultMaterial));
  assert.equal(restored.design.laserOnly, true);
  assert.deepEqual(
    panels(restored.design).map((q) => q.outline),
    panels(p).map((q) => q.outline),
  );
  assert(validate({ ...p, fingerWidth: 2 }).some((e) => e.includes("Finger joints")));
});
