import { cornerDimensions, transformCornerVertex } from "../src/model/dimensions.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { defaults, panels, validate, divPositions, tabLevels, svg } from "../src/model/geometry.js";
import { panelGeometry, createModel, disposeModel } from "../src/view3d/model3d.js";

test("wall slots align with every divider tab in both directions", () => {
  for (const p of [
    defaults,
    { ...defaults, width: 200, depth: 120, nx: 3, ny: 2 },
    {
      ...defaults,
      width: 220,
      depth: 110,
      height: 90,
      divHeight: 60,
      thickness: 4,
      tabHeight: 7,
      tabInset: 8,
      nx: 2,
      ny: 2,
    },
  ]) {
    assert.deepEqual(validate(p), []);
    const all = panels(p);
    for (const q of all.filter((q) => q.axis)) {
      const length = q.axis === "x" ? p.depth : p.width;
      assert.equal(q.w, length - 2 * cornerDimensions(p).wallOffset - p.clearance);
      const faces = q.axis === "x" ? ["front", "back"] : ["left", "right"];
      for (const id of faces) {
        const wall = all.find((q) => q.id === id),
          slots = wall.rects.filter(
            (r) => r.joint && Math.abs(r.x + r.w / 2 + cornerDimensions(p).setback - q.at) < 1e-6,
          );
        assert.equal(slots.length, 2);
        tabLevels(p).forEach((y, i) => {
          assert(
            Math.abs(p.height - slots[i].y - slots[i].h / 2 - (p.divHeight - y - p.tabHeight / 2)) <
              1e-6,
          );
          assert.equal(slots[i].w, p.divThickness + p.clearance);
          assert.equal(slots[i].h, p.tabHeight + p.clearance);
        });
      }
      assert(q.outline.some(([x]) => x === 0));
      assert(q.outline.some(([x]) => x === q.w));
    }
  }
});
test("loose-fit option removes tabs and all wall slots", () => {
  const p = { ...defaults, wallTabs: false };
  const all = panels(p);
  assert(all.every((q) => q.rects.every((r) => !r.joint)));
  assert.equal(all.find((q) => q.axis).w, p.depth - 2 * cornerDimensions(p).interior - p.clearance);
});
test("kerf shrinks slots without changing physical alignment", () => {
  const p = { ...defaults, kerf: 0.16 };
  const front = panels(p).find((q) => q.id === "front");
  assert(svg(p).includes('width="3.04"'));
  assert.equal(front.rects.filter((r) => r.joint)[0].w, 3.2);
});
test("corner collisions and invalid tabs block export", () => {
  assert(validate({ ...defaults, nx: 12 }).some((s) => s.includes("printed corner")));
  assert(validate({ ...defaults, tabHeight: 20 }).some((s) => s.includes("Tabs need")));
});
test("3D extrusions have finite triangles and cap areas match actual cut paths", () => {
  const p = { ...defaults, width: 200, depth: 120, nx: 2, ny: 2 };
  for (const q of panels(p)) {
    const g = panelGeometry(q, p),
      v = g.getAttribute("position");
    assert(v.count > 0);
    assert([...v.array].every(Number.isFinite));
    g.computeBoundingBox();
    assert(Math.abs(g.boundingBox.max.z - (q.axis ? p.divThickness : p.thickness)) < 1e-5);
    // Every shape is cut through both caps; cap area equals nominal outline less holes.
    const outlineArea = Math.abs(
      THREE.ShapeUtils.area(q.outline.map(([x, y]) => new THREE.Vector2(x, y))),
    );
    const expected =
      outlineArea -
      q.holes.reduce((sum, c) => sum + Math.PI * c.r * c.r, 0) -
      q.rects.reduce((sum, r) => sum + r.w * r.h, 0);
    let area = 0;
    for (let i = 0; i < v.count; i += 3) {
      if ([0, 1, 2].every((j) => Math.abs(v.getZ(i + j)) < 1e-6)) {
        const ax = v.getX(i + 1) - v.getX(i),
          ay = v.getY(i + 1) - v.getY(i),
          bx = v.getX(i + 2) - v.getX(i),
          by = v.getY(i + 2) - v.getY(i);
        area += Math.abs(ax * by - ay * bx) / 2;
      }
    }
    assert(Math.abs(area - expected) < 0.2, `${q.id}: cap ${area}, expected ${expected}`);
    g.dispose();
  }
  const model = createModel(p, [], { showLid: true });
  assert.equal(model.children.length, panels(p).length + 4);
  disposeModel(model);
});
test("custom divider positions drive wall slots and crossing notches", () => {
  const p = {
    ...defaults,
    width: 200,
    depth: 120,
    nx: 2,
    ny: 1,
    xPositions: [0.2, 0.7],
    yPositions: [0.6],
  };
  assert.deepEqual(validate(p), []);
  const all = panels(p),
    x = divPositions(p, "x"),
    y = divPositions(p, "y");
  assert.deepEqual(x, [42.85, 138.1]);
  const front = all.find((q) => q.id === "front");
  for (const at of x)
    assert.equal(
      front.rects.filter(
        (r) => r.joint && Math.abs(r.x + r.w / 2 + cornerDimensions(p).setback - at) < 1e-6,
      ).length,
      2,
    );
  const dx = all.find((q) => q.id === "dx0"),
    expected = y[0] - cornerDimensions(p).wallOffset - p.clearance / 2;
  assert(
    dx.outline.some(([v]) => Math.abs(v - (expected - (p.divThickness + p.clearance) / 2)) < 1e-6),
  );
  assert(validate({ ...p, xPositions: [0.2, 0.201] }).some((s) => s.includes("closely spaced")));
  const resized = { ...p, width: 300 };
  assert(
    Math.abs(
      (divPositions(resized, "x")[0] - cornerDimensions(p).interior) /
        (300 - 2 * cornerDimensions(p).interior) -
        0.2,
    ) < 1e-9,
  );
});
test("corner grooves track sheet thickness and bores retain diameter", () => {
  for (const thickness of [1, 2, 3, 4, 6, 12])
    for (const cornerClearance of [0, 0.2]) {
      const p = { ...defaults, thickness, cornerClearance },
        cd = cornerDimensions(p);
      const low = transformCornerVertex(p, [1.75, 11, 25]),
        high = transformCornerVertex(p, [4.75, 11, 25]);
      assert(Math.abs(high[0] - low[0] - thickness - cornerClearance) < 1e-9);
      assert(Math.abs(transformCornerVertex(p, [11, 0, 25])[0] - cd.footprint) < 1e-9);
      const a = transformCornerVertex(p, [2.5, 4.5, 0]),
        b = transformCornerVertex(p, [6.5, 4.5, 0]);
      assert(Math.abs(b[0] - a[0] - 4) < 1e-9);
      assert(Math.abs((a[0] + b[0]) / 2 - cd.screwInset) < 1e-9);
      assert(cd.wallOffset >= low[0]);
      assert(cd.interior <= high[0] + 1e-9);
    }
});
test("STL and 3D corner use identical thickness transforms", async () => {
  const fs = await import("node:fs");
  const { cornerSTL } = await import("../src/model/geometry.js");
  const file = fs.readFileSync(new URL("../public/reference/corner.stl", import.meta.url));
  const original = global.fetch;
  global.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  });
  try {
    for (const thickness of [1, 3, 6, 12]) {
      const p = { ...defaults, thickness },
        stl = new DataView(await cornerSTL(p));
      const triangles = [];
      for (let i = 0; i < 340; i++) {
        let triangle = [];
        for (let j = 0; j < 3; j++) {
          const at = 84 + i * 50 + 12 + j * 12,
            v = [0, 1, 2].map((k) => file.readFloatLE(at + k * 4)),
            expected = transformCornerVertex(p, v);
          triangle.push(v);
          expected.forEach((n, k) => assert(Math.abs(stl.getFloat32(at + k * 4, true) - n) < 1e-5));
        }
        triangles.push(triangle);
      }
      const model = createModel(p, triangles);
      const corner = model.children.find((o) => o.name === "Corner 1");
      const pos = corner.geometry.attributes.position;
      corner.geometry.computeBoundingBox();
      assert(Math.abs(corner.geometry.boundingBox.max.x - cornerDimensions(p).footprint) < 1e-5);
      assert([...pos.array].every(Number.isFinite));
      disposeModel(model);
    }
  } finally {
    global.fetch = original;
  }
});
