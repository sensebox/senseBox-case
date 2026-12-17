import test from "node:test";
import assert from "node:assert/strict";
import { catalog, placedCuts, cutoutSize, bounds } from "../src/cutouts/cutouts.js";
import { defaults, panels, svg, validate } from "../src/model/geometry.js";
import { cornerDimensions, wallInterior } from "../src/model/dimensions.js";
import { panelGeometry } from "../src/view3d/model3d.js";
const p0 = { ...defaults, width: 250, depth: 180, height: 150, nx: 0, ny: 0 };
function item(type, rest = {}) {
  return { id: "cut1", type, panel: "front", x: 115, y: 75, rotation: 0, ...rest };
}
test("catalog is pinned to requested branch and contains all seven source patterns", () => {
  assert.equal(catalog.branch, "paulas-drafts");
  assert.equal(catalog.commit, "744e3fc6972ecbcdfe399e1476c124872c67baaa");
  assert.equal(catalog.patterns.length, 7);
  for (const d of catalog.patterns) {
    assert.equal(d.paths.length, d.id === "Eye-holes" ? 2 : 4);
    assert(d.paths.every((p) => p.d && p.points.length > 20));
  }
  const sensor = catalog.patterns.find((d) => d.id === "senseBox_25x25-holes");
  assert(Math.abs(sensor.width - 23) < 0.002);
  assert(Math.abs(sensor.height - 23) < 0.002);
});
test("patterns retain their dimensions after placement, rotation and case resizing", () => {
  for (const def of catalog.patterns)
    for (const angle of [0, 90, 37]) {
      const c = item(def.id, { rotation: angle });
      const cuts = placedCuts(c),
        p = { ...p0, cutouts: [c] };
      assert.deepEqual(validate(p), []);
      const q = panels(p).find((q) => q.id === "front");
      assert.equal(q.customCuts.length, def.paths.length);
      assert.equal(
        panels({ ...p, width: 400 }).find((q) => q.id === "front").customSVG,
        q.customSVG,
      );
      const a = cuts[0].points,
        b = def.paths[0].points;
      assert(
        Math.abs(
          Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) -
            Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]),
        ) < 1e-8,
      );
      assert(svg(p).includes(def.paths[0].d));
      assert(svg(p).includes(`rotate(${angle})`));
    }
});
test("added cutouts are through holes in 3D", () => {
  const p = { ...p0, cutouts: [item("senseBox_25x25-holes")] },
    q = panels(p).find((q) => q.id === "front"),
    g = panelGeometry(q, p),
    a = g.attributes.position;
  assert([...a.array].every(Number.isFinite));
  let area = 0;
  for (let i = 0; i < a.count; i += 3)
    if ([0, 1, 2].every((j) => Math.abs(a.getZ(i + j)) < 1e-8)) {
      const ax = a.getX(i + 1) - a.getX(i),
        ay = a.getY(i + 1) - a.getY(i),
        bx = a.getX(i + 2) - a.getX(i),
        by = a.getY(i + 2) - a.getY(i);
      area += Math.abs(ax * by - ay * bx) / 2;
    }
  assert(Math.abs(area - (q.w * q.h - 4 * Math.PI * 1.5 ** 2)) < 0.1);
  g.dispose();
});
test("outlets include per-side clearance and kerf shrinks cuts about the same centre", () => {
  for (const [type, width, height] of [
    ["jst-ph4", 9.8, 4.5],
    ["qwiic", 7, 2.8],
  ]) {
    const c = item(type, { width, height, clearance: 0.3 });
    const dims = cutoutSize(c);
    assert(Math.abs(dims.w - width - 0.6) < 1e-8);
    assert(Math.abs(dims.h - height - 0.6) < 1e-8);
    const a = bounds(placedCuts(c)[0].points),
      b = bounds(placedCuts(c, 0.2)[0].points);
    assert(Math.abs(a.x1 - a.x0 - (b.x1 - b.x0) - 0.2) < 1e-8);
    assert(Math.abs(a.x0 + a.x1 - (b.x0 + b.x1)) < 1e-8);
    assert.deepEqual(validate({ ...p0, cutouts: [c] }), []);
  }
});
test("edge, duplicate and divider-slot conflicts block export", () => {
  assert(
    validate({ ...p0, cutouts: [item("senseBox_25x25-holes", { x: 1 })] }).some((e) =>
      e.includes("panel edge"),
    ),
  );
  assert(
    validate({
      ...p0,
      cutouts: [item("senseBox_25x25-holes"), item("senseBox_25x25-holes", { id: "cut2" })],
    }).some((e) => e.includes("overlap")),
  );
  const p = { ...p0, nx: 1 };
  const front = panels(p).find((q) => q.id === "front"),
    r = front.rects.find((r) => r.joint);
  assert(
    validate({
      ...p,
      cutouts: [
        item("qwiic", {
          width: 7,
          height: 2.8,
          clearance: 0.3,
          x: r.x + r.w / 2,
          y: r.y + r.h / 2,
        }),
      ],
    }).some((e) => e.includes("divider slot")),
  );
});

test("full and partial dividers support exported cutouts and 3D through holes", () => {
  for (const axis of ["x", "y"])
    for (const partial of [false, true]) {
      const p = {
        ...defaults,
        width: 200,
        depth: 160,
        nx: 1,
        ny: 1,
        ...(partial ? { [axis + "Spans"]: [{ side: "start", target: 0 }] } : {}),
      };
      const id = "d" + axis + "0",
        c = item("qwiic", { panel: id, x: 20, y: 20, width: 7, height: 3, clearance: 0 });
      const plain = panels(p).find((q) => q.id === id),
        cut = panels({ ...p, cutouts: [c] }).find((q) => q.id === id);
      assert.deepEqual(validate({ ...p, cutouts: [c] }), []);
      assert.equal(cut.customCuts.length, 1);
      assert.ok(svg({ ...p, cutouts: [c] }, id).includes(cut.customSVG));
      const area = (q) => {
        const g = panelGeometry(q, p),
          a = g.attributes.position;
        let sum = 0;
        for (let i = 0; i < a.count; i += 3)
          if ([0, 1, 2].every((j) => Math.abs(a.getZ(i + j)) < 1e-8))
            sum +=
              Math.abs(
                (a.getX(i + 1) - a.getX(i)) * (a.getY(i + 2) - a.getY(i)) -
                  (a.getY(i + 1) - a.getY(i)) * (a.getX(i + 2) - a.getX(i)),
              ) / 2;
        g.dispose();
        return sum;
      };
      assert.ok(Math.abs(area(plain) - area(cut) - 21) < 0.01);
    }
});

test("divider cutouts reject connection slot and crossing notch conflicts", () => {
  const p = {
    ...defaults,
    width: 200,
    depth: 160,
    nx: 1,
    ny: 1,
    xSpans: [{ side: "start", target: 0 }],
  };
  const support = panels(p).find((q) => q.id === "dy0"),
    slot = support.rects[0];
  const c = item("qwiic", {
    panel: "dy0",
    x: slot.x + slot.w / 2,
    y: slot.y + slot.h / 2,
    width: 3,
    height: 2,
    clearance: 0,
  });
  assert.ok(validate({ ...p, cutouts: [c] }).some((e) => e.includes("divider slot")));
  const full = { ...p, xSpans: [] },
    divider = panels(full).find((q) => q.id === "dx0");
  const notchX = divider.outline[1][0];
  assert.ok(
    validate({ ...full, cutouts: [{ ...c, panel: "dx0", x: notchX, y: 3 }] }).some((e) =>
      e.includes("panel edge"),
    ),
  );
});

test("base and lid cutouts clear the full assembled wall thickness in every fabrication mode", () => {
  for (const mode of [
    { thickness: 6 },
    { printedPanels: true, printedWallThickness: 6 },
    { fullPrint: true, printedWallThickness: 6 },
    { fullPrint: true, mixedWalls: true, printedWallThickness: 6 },
  ]) {
    const p = { ...p0, ...mode, kerf: 0 };
    for (const panel of ["base", "lid"])
      for (const side of ["front", "back", "left", "right"]) {
        const inset = wallInterior(p, side),
          horizontal = ["front", "back"].includes(side);
        const position = (d) =>
          horizontal
            ? { x: p.width / 2, y: side === "front" ? d : p.depth - d }
            : { x: side === "left" ? d : p.width - d, y: p.depth / 2 };
        const c = item("qwiic", { panel, width: 2, height: 2, clearance: 0, ...position(inset) });
        assert(
          validate({ ...p, cutouts: [c] }).some((e) => e.includes(`assembled ${side} side panel`)),
          `${panel} / ${side} / ${JSON.stringify(mode)}`,
        );
        assert.deepEqual(validate({ ...p, cutouts: [{ ...c, ...position(inset + 2.1) }] }), []);
      }
  }
});

test("corner clearance covers the full corner footprint on horizontal and side panels", () => {
  for (const cornerSize of [11, 20]) {
    const p = { ...p0, cornerSize, overlap: cornerSize * 0.8, kerf: 0 },
      cd = cornerDimensions(p);
    for (const panel of ["base", "lid", "front", "back", "left", "right"]) {
      const horizontal = ["base", "lid"].includes(panel);
      const c = item("qwiic", {
        panel,
        width: 2,
        height: 2,
        clearance: 0,
        x: horizontal ? cd.footprint : cd.footprint - cd.setback,
        y: horizontal ? cd.footprint : 50,
      });
      assert(
        validate({ ...p, cutouts: [c] }).some((e) =>
          e.includes("assembled printed corner footprint"),
        ),
      );
      assert.deepEqual(validate({ ...p, cutouts: [{ ...c, x: c.x + 2.1 }] }), []);
    }
  }
});

test("SKÅDIS mounting produces spaced circular holes and rejects incompatible placements", () => {
  for (const width of [40, 80])
    for (const rotation of [0, 90]) {
      const c = item("skadis-mount", { width, height: 4.5, clearance: 0, rotation });
      const cuts = placedCuts(c),
        centres = cuts.map((c) => {
          const b = bounds(c.points);
          return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
        });
      assert.equal(cuts.length, 2);
      assert(
        Math.abs(Math.hypot(centres[0][0] - centres[1][0], centres[0][1] - centres[1][1]) - width) <
          1e-8,
      );
      for (const mode of [
        {},
        { fullPrint: true },
        { printedPanels: true },
        { fullPrint: true, mixedWalls: true },
      ])
        assert.deepEqual(validate({ ...p0, ...mode, cutouts: [c] }), []);
      assert(svg({ ...p0, cutouts: [c] }).includes(cuts[0].d));
    }
  for (const change of [{ width: 45 }, { rotation: 37 }, { height: 6 }]) {
    assert(
      validate({
        ...p0,
        cutouts: [item("skadis-mount", { width: 40, height: 4.5, clearance: 0, ...change })],
      }).some((e) => e.includes("SKÅDIS")),
    );
  }
});

test("single keyhole mounting exports one connected opening with a narrow upper slot", () => {
  const c = item("keyhole-mount", { width: 7, height: 14, slotWidth: 3, clearance: 0 });
  const cuts = placedCuts(c);
  assert.equal(cuts.length, 1);
  const b = bounds(cuts[0].points);
  assert(Math.abs(b.y0 - (c.y - 7)) < 0.001);
  assert(Math.abs(b.y1 - (c.y + 7)) < 0.01);
  const upper = cuts[0].points.filter((v) => v[1] < c.y);
  assert(upper.every((v) => Math.abs(v[0] - c.x) <= 1.501));
  for (const mode of [
    {},
    { fullPrint: true },
    { printedPanels: true },
    { fullPrint: true, mixedWalls: true },
  ])
    assert.deepEqual(validate({ ...p0, ...mode, cutouts: [c] }), []);
  assert(svg({ ...p0, cutouts: [c] }).includes(cuts[0].d));
  const shrunk = bounds(placedCuts(c, 0.2)[0].points);
  assert(shrunk.y0 > b.y0 && shrunk.y1 < b.y1);
  assert(validate({ ...p0, cutouts: [{ ...c, slotWidth: 8 }] }).some((e) => e.includes("keyhole")));
  const q = panels({ ...p0, cutouts: [c] }).find((q) => q.id === "front"),
    g = panelGeometry(q, p0);
  assert([...g.attributes.position.array].every(Number.isFinite));
  g.dispose();
});
