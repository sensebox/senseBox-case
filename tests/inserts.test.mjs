import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inserts, screwDiameter } from "../src/model/inserts.js";
import { defaults, panels, validate, cornerSTL, svg } from "../src/model/geometry.js";
import { cornerDimensions, transformCornerVertex } from "../src/model/dimensions.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";

test("all insert presets set bore diameter, pocket depth and aligned screw holes", () => {
  for (const insert of inserts)
    for (const thickness of [1, 3, 6]) {
      const p = {
          ...defaults,
          insert: insert.id,
          thickness,
          width: 250,
          depth: 200,
          height: 60,
          nx: 0,
        },
        cd = cornerDimensions(p);
      assert.deepEqual(validate(p), [], insert.name);
      const a = transformCornerVertex(p, [2.5, 4.5, 7]),
        b = transformCornerVertex(p, [6.5, 4.5, 43]);
      assert.ok(Math.abs(b[0] - a[0] - insert.d3) < 1e-8);
      assert.equal(a[2], insert.length + 1);
      assert.equal(b[2], p.height - insert.length - 1);
      assert.ok(Math.abs((a[0] + b[0]) / 2 - cd.screwInset) < 1e-8);
      const grooveA = transformCornerVertex(p, [1.75, 11, 25]),
        grooveB = transformCornerVertex(p, [4.75, 11, 25]);
      assert.ok(Math.abs(grooveB[0] - grooveA[0] - thickness) < 1e-8);
      for (const q of panels(p).filter((q) => q.holes.length)) {
        assert.equal(q.holes[0].x, cd.screwInset);
        assert.equal(q.holes[0].r, (insert.thread + 0.3) / 2);
      }
      assert.ok(svg(p, "base").includes(`r="${+((insert.thread + 0.3) / 2).toFixed(4)}"`));
      const needed = insert.d3 / 2 + insert.wall;
      if (insert.d3 > (4 * p.cornerSize) / 11) {
        assert.ok(2 * cd.scale + cd.slot / 2 >= needed - 1e-8);
        assert.ok((2 * cd.scale + cd.slot) / Math.SQRT2 >= needed - 1e-8);
      }
    }
});

test("deep inserts block shallow bodies; original bores and clearance remain configurable", () => {
  assert.ok(
    validate({ ...defaults, insert: "m10", height: 20 }).some((e) => e.includes("insert pockets")),
  );
  assert.equal(screwDiameter({ ...defaults, insert: "m4", screwClearance: 0.5 }), 4.5);
  assert.equal(screwDiameter({ ...defaults, insert: "none", hole: 3.7 }), 3.7);
});

test("insert STL vertices and assembled 3D corner use identical geometry", async () => {
  const file = fs.readFileSync(new URL("../public/reference/corner.stl", import.meta.url));
  const triangles = Array.from({ length: file.readUInt32LE(80) }, (_, i) =>
    Array.from({ length: 3 }, (_, j) =>
      [0, 1, 2].map((k) => file.readFloatLE(84 + i * 50 + 12 + j * 12 + k * 4)),
    ),
  );
  const original = global.fetch;
  global.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  });
  try {
    for (const insert of inserts) {
      const p = { ...defaults, insert: insert.id, width: 250, depth: 200, height: 60, nx: 0 };
      const stl = new DataView(await cornerSTL(p));
      const model = createModel(p, triangles),
        positions = model.children.find((q) => q.name === "Corner 1").geometry.attributes.position;
      triangles.forEach((triangle, i) =>
        triangle.forEach((vertex, j) => {
          const expected = transformCornerVertex(p, vertex),
            at = 84 + i * 50 + 12 + j * 12;
          expected.forEach((value, k) =>
            assert.ok(Math.abs(stl.getFloat32(at + k * 4, true) - value) < 1e-5),
          );
          assert.ok(Math.abs(positions.getX(i * 3 + j) - expected[0]) < 1e-5);
          assert.ok(Math.abs(positions.getY(i * 3 + j) - expected[2]) < 1e-5);
          assert.ok(Math.abs(positions.getZ(i * 3 + j) + expected[1]) < 1e-5);
        }),
      );
      disposeModel(model);
    }
  } finally {
    global.fetch = original;
  }
});

test("fitting inserts preserve the corner profile; only larger bores trigger growth", () => {
  const original = cornerDimensions(defaults);
  for (const id of ["m2", "m2.5", "m3-short", "m3"]) {
    const next = cornerDimensions({ ...defaults, insert: id });
    for (const key of ["scale", "footprint", "setback", "screwInset", "wallOffset", "interior"])
      assert.equal(next[key], original[key], `${id}: ${key}`);
    for (const vertex of [
      [0, 4, 0],
      [11, 0, 0],
      [1.75, 11, 0],
      [4.75, 8, 0],
    ])
      assert.deepEqual(
        transformCornerVertex({ ...defaults, insert: id }, vertex),
        transformCornerVertex(defaults, vertex),
      );
  }
  const large = cornerDimensions({ ...defaults, insert: "m6" });
  assert.ok(large.footprint > original.footprint);
  assert.equal(large.footprint, cornerDimensions({ ...defaults, insert: "m6-short" }).footprint);
  const roomy = { ...defaults, cornerSize: 30 };
  assert.equal(
    cornerDimensions({ ...roomy, insert: "m4" }).footprint,
    cornerDimensions(roomy).footprint,
  );
});

test("inward adjustment moves printed pockets and matching panel holes without resizing bores", () => {
  for (const fullPrint of [false, true]) {
    const p = {
      ...defaults,
      fullPrint,
      insert: "m3",
      width: 200,
      depth: 160,
      cornerSize: fullPrint ? 11 : 16,
      printedWallThickness: 1,
      cornerHoleOffset: fullPrint ? 1.5 : 0.5,
    };
    const before = cornerDimensions({ ...p, cornerHoleOffset: 0 }),
      after = cornerDimensions(p);
    assert.deepEqual(validate(p), []);
    assert.equal(after.bore, before.bore);
    assert.equal(after.footprint, before.footprint);
    assert.ok(Math.abs(after.screwInset - before.screwInset - p.cornerHoleOffset) < 1e-8);
    const v = transformCornerVertex(p, [2.5, 4.5, 0]);
    assert.ok(Math.abs(v[0] + after.bore / 2 - after.screwInset) < 1e-8);
    assert.equal(v[1], after.screwInset);
    assert.equal(panels(p).find((q) => q.id === "lid").holes[0].x, after.screwInset);
  }
  assert.ok(
    validate({ ...defaults, fullPrint: true, insert: "m3", cornerHoleOffset: 10 }).some((e) =>
      e.includes("offset"),
    ),
  );
});
