import { inserts } from "../src/model/inserts.js";
import { cornerDimensions } from "../src/model/dimensions.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "manifold-3d";
import { defaults, panels, validate, svg } from "../src/model/geometry.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import {
  createLevelCorner,
  cornerPrintOrientation,
  levelLedges,
  supportDimensions,
} from "../src/model/levels.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial, materialLayout } from "../src/model/material.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
const wasm = await Module();
wasm.setup();
const p = {
  ...defaults,
  width: 160,
  depth: 100,
  height: 100,
  nx: 0,
  levels: [
    { id: "a", name: "Sensor deck", height: 35 },
    { id: "b", name: "Upper deck", height: 70 },
  ],
};
const buffer = fs.readFileSync(new URL("../public/reference/corner.stl", import.meta.url));
const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
function check(mesh) {
  assert(mesh.volume > 0);
  assert(mesh.positions.every(Number.isFinite));
  const edge = new Map();
  for (let i = 0; i < mesh.indices.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = mesh.indices[i + j],
        b = mesh.indices[i + ((j + 1) % 3)],
        key = [Math.min(a, b), Math.max(a, b)].join(",");
      edge.set(key, (edge.get(key) || 0) + 1);
    }
  assert([...edge.values()].every((n) => n === 2));
}
test("horizontal levels have cutouts, separate exports and persistent stable IDs", () => {
  const design = {
    ...p,
    cutouts: [
      {
        id: "hole",
        panel: "level-a",
        type: "qwiic",
        x: 80,
        y: 50,
        width: 7,
        height: 3,
        clearance: 0.3,
        rotation: 0,
      },
    ],
  };
  assert.deepEqual(validate(design), []);
  const level = panels(design).find((q) => q.id === "level-a");
  assert(level.level);
  assert.equal(level.elevation, 35);
  assert.equal(level.holes.length, 4);
  assert.equal(level.customCuts.length, 1);
  assert(svg(design, "level-a").includes(level.customSVG));
  assert.equal(materialLayout(design, defaultMaterial).errors.length, 0);
  const loaded = parseProject(serializeProject("levels", design, defaultMaterial));
  assert.deepEqual(loaded.design.levels, p.levels);
  assert.equal(loaded.design.cutouts[0].panel, "level-a");
});
test("levels are available for both panel modes with printed corners", () => {
  assert(panels({ ...p, printedPanels: true }).some((q) => q.level));
  check(createLevelCorner(p, wasm, bytes));
  const model = createModel(p, [], { printed: { levelCorner: createLevelCorner(p, wasm, bytes) } });
  assert(model.children.some((o) => o.name === "Sensor deck"));
  disposeModel(model);
  for (const mode of [
    { laserOnly: true },
    { fullPrint: true },
    { fullPrint: true, mixedWalls: true },
  ]) {
    const design = { ...p, ...mode };
    assert(!panels(design).some((q) => q.level));
    assert.deepEqual(
      panels(design).map((q) => q.outline),
      panels({ ...design, levels: [] }).map((q) => q.outline),
    );
    assert.equal(levelLedges(design, wasm).length, 0);
  }
});
test("levels reject clashes with vertical dividers, adjacent levels and unsupported fabrication", () => {
  assert(
    validate({ ...p, nx: 1, divHeight: 50 }).some((e) => e.includes("lower the vertical dividers")),
  );
  assert(
    validate({ ...p, levels: [p.levels[0], { ...p.levels[1], height: 40 }] }).some((e) =>
      e.includes("between plates"),
    ),
  );
});

test("corner exports lie lengthwise on their outer face and ledges use the intended ramp slope", () => {
  const corner = createLevelCorner(p, wasm, bytes),
    flat = cornerPrintOrientation(corner);
  check(flat);
  const xs = [],
    zs = [];
  for (let i = 0; i < flat.positions.length; i += 3) {
    xs.push(flat.positions[i]);
    zs.push(flat.positions[i + 2]);
  }
  assert(Math.abs(Math.min(...zs)) < 1e-6);
  assert(Math.abs(Math.max(...xs) - Math.min(...xs) - p.height) < 1e-5);
  assert.deepEqual(flat.indices, corner.indices);
  const d = supportDimensions(p);
  assert(Math.abs((d.edge - d.root) / Math.SQRT2 - (d.height - d.plate)) < 1e-10);
  const ledges = levelLedges(p, wasm, 0, false);
  assert.equal(ledges.length, p.levels.length);
  ledges.forEach((l) => l.delete());
});

test("ledge changes are confined to the regions immediately below the levels", () => {
  const bare = createLevelCorner({ ...p, levels: [] }, wasm, bytes),
    supported = createLevelCorner(p, wasm, bytes);
  const make = (data) =>
    new wasm.Manifold(
      new wasm.Mesh({ numProp: 3, vertProperties: data.positions, triVerts: data.indices }),
    );
  const a = make(bare),
    b = make(supported);
  try {
    for (const height of [15, 20, 40, 50, 75, 85]) {
      const x = a.slice(height),
        y = b.slice(height);
      assert(Math.abs(x.area() - y.area()) < 0.0001);
      x.delete();
      y.delete();
    }
    const x = a.slice(34),
      y = b.slice(34);
    assert(y.area() > x.area() + 20);
    x.delete();
    y.delete();
  } finally {
    a.delete();
    b.delete();
  }
});

test("shelf inserts drive pocket depth, bore and matching screw clearance", () => {
  for (const insert of inserts) {
    const design = {
      ...p,
      width: 220,
      depth: 180,
      height: 180,
      levelInsert: insert.id,
      levels: [{ id: "a", name: "Deck", height: 80 }],
    };
    const d = supportDimensions(design);
    assert.equal(d.depth, insert.length + 1);
    assert.equal(d.radius * 2, insert.d3);
    assert(d.plate >= d.depth + 1);
    assert.deepEqual(validate(design), []);
    const q = panels(design).find((q) => q.level);
    assert(q.holes.every((h) => Math.abs(h.r * 2 - insert.thread - 0.3) < 1e-8));
    check(createLevelCorner(design, wasm, bytes));
    assert.equal(
      parseProject(serializeProject("insert", design, defaultMaterial)).design.levelInsert,
      insert.id,
    );
  }
});

test("level contours follow the inner corner arms and diagonal with fit clearance", () => {
  for (const cornerSize of [11, 16]) {
    const design = { ...p, cornerSize, overlap: 12 },
      cd = cornerDimensions(design),
      q = panels(design).find((q) => q.level),
      gap = Math.max(0.2, design.clearance);
    const arm = 6.5 * cd.scale + cd.delta + gap,
      elbow = 8 * cd.scale + cd.delta + (Math.SQRT2 - 1) * gap;
    assert(q.outline.some(([x, y]) => Math.abs(x - arm) < 1e-8 && Math.abs(y - elbow) < 1e-8));
    assert(q.outline.some(([x, y]) => Math.abs(y - arm) < 1e-8 && Math.abs(x - elbow) < 1e-8));
  }
});

test("printed levels export separately, support cutout inserts and keep laser material accounting correct", () => {
  const cut = {
    id: "board",
    panel: "level-a",
    type: "senseBox_25x25-holes",
    x: 80,
    y: 50,
    rotation: 0,
    mountInsert: "m3",
    bossHeight: 8,
    bossFlare: 2,
  };
  const design = {
    ...p,
    kerf: 0.2,
    levels: [{ ...p.levels[0], fabrication: "printed" }, p.levels[1]],
    cutouts: [cut],
  };
  assert.deepEqual(validate(design), []);
  const printedLevel = panels(design).find((q) => q.id === "level-a");
  assert(printedLevel.printedLevel);
  assert.deepEqual(
    printedLevel.outline,
    panels({ ...design, kerf: 0 }).find((q) => q.id === "level-a").outline,
  );
  const layout = materialLayout(design, defaultMaterial),
    ids = layout.groups.flatMap((g) => g.sheets.flatMap((s) => s.parts.map((v) => v.part.id)));
  assert(!ids.includes("level-a"));
  assert(ids.includes("level-b"));
  assert(!svg(design).includes('id="level-a"'));
  const plain = createPrintedPanels({ ...design, cutouts: [] }, wasm, ["level-a"]),
    printed = createPrintedPanels(design, wasm, ["level-a"]);
  check(printed.panels["level-a"]);
  assert(printed.panels["level-a"].volume > plain.panels["level-a"].volume);
  const model = createModel(design, [], { printed });
  const plate = model.children.find((o) => o.name === "Sensor deck");
  assert(plate.isGroup);
  assert.equal(plate.children.filter((o) => o.isMesh).length, 1);
  disposeModel(model);
  const loaded = parseProject(serializeProject("mixed levels", design, defaultMaterial));
  assert.equal(loaded.design.levels[0].fabrication, "printed");
  assert.equal(loaded.design.cutouts[0].mountInsert, "m3");
  assert(
    validate({ ...design, cutouts: [{ ...cut, bossHeight: 40 }] }).some((e) =>
      e.includes("mounting boss"),
    ),
  );
});

test("browser corner shading preserves sharp edges without changing the exported shape", () => {
  const corner = createLevelCorner(p, wasm, bytes),
    model = createModel(p, [], { printed: { levelCorner: corner } }),
    rendered = model.children.find((o) => o.name === "Corner 1").geometry;
  assert.equal(rendered.index, null); // split vertices allow independent normals at creases
  assert([...rendered.attributes.normal.array].every(Number.isFinite));
  rendered.computeBoundingBox();
  const xs = [];
  for (let i = 0; i < corner.positions.length; i += 3) xs.push(corner.positions[i]);
  assert(Math.abs(rendered.boundingBox.max.x - Math.max(...xs)) < 1e-6);
  disposeModel(model);
});

test("printed plate thickness and square/honeycomb grids change STL volume while retaining connected mounts", () => {
  const design = {
    ...p,
    levels: [{ ...p.levels[0], fabrication: "printed", thickness: 5 }],
    cutouts: [
      {
        id: "board",
        panel: "level-a",
        type: "senseBox_25x25-holes",
        x: 80,
        y: 50,
        rotation: 0,
        mountInsert: "m3",
        bossHeight: 8,
        bossFlare: 2,
      },
    ],
  };
  const solid = createPrintedPanels(design, wasm, ["level-a"]).panels["level-a"];
  const thin = createPrintedPanels(
    { ...design, levels: [{ ...design.levels[0], thickness: 2 }] },
    wasm,
    ["level-a"],
  ).panels["level-a"];
  assert(solid.volume > thin.volume);
  for (const grid of ["square", "honeycomb"]) {
    const gridded = {
      ...design,
      levels: [{ ...design.levels[0], grid, cellSize: 10, ribWidth: 2 }],
    };
    assert.deepEqual(validate(gridded), []);
    const result = createPrintedPanels(gridded, wasm, ["level-a"]);
    check(result.panels["level-a"]);
    assert(result.panels["level-a"].volume < solid.volume * 0.9);
    const restored = parseProject(serializeProject("grid", gridded, defaultMaterial));
    assert.deepEqual(restored.design.levels, gridded.levels);
  }
  const tooThick = { ...design, levels: [{ ...design.levels[0], height: 95, thickness: 10 }] };
  assert(validate(tooThick).some((e) => e.includes("above it")));
});

test("grid extends into ordinary cutouts while protecting sensor mounting holes", async () => {
  const { levelGridCells } = await import("../src/print/levelGrid.js");
  const { nearPolygons } = await import("../src/cutouts/cutouts.js");
  const { mountingBosses } = await import("../src/cutouts/mountingBosses.js");
  for (const grid of ["square", "honeycomb"]) {
    const design = {
      ...p,
      levels: [{ ...p.levels[0], fabrication: "printed", grid, cellSize: 8, ribWidth: 2 }],
      cutouts: [
        {
          id: "opening",
          type: "qwiic",
          panel: "level-a",
          width: 30,
          height: 20,
          clearance: 0,
          x: 65,
          y: 50,
          rotation: 0,
        },
        {
          id: "sensor",
          type: "senseBox_25x25-holes",
          panel: "level-a",
          x: 110,
          y: 50,
          rotation: 0,
        },
      ],
    };
    const q = panels(design).find((q) => q.level),
      cells = levelGridCells(q, design, wasm, mountingBosses(design, q));
    assert(
      cells.some((cell) =>
        nearPolygons(cell, q.customCuts.find((c) => c.owner === "opening").points, 0),
      ),
    );
    for (const cut of q.customCuts.filter((c) => c.owner === "sensor"))
      assert(cells.every((cell) => !nearPolygons(cell, cut.points, 1.4)));
    check(createPrintedPanels(design, wasm, ["level-a"]).panels["level-a"]);
  }
});

test("level mounts allow exact clearance, open tops, and fitting upper levels and lid", async () => {
  const { fitLevelMounts } = await import("../src/model/levels.js");
  const design = {
    ...p,
    height: 50,
    levels: [{ id: "a", name: "Level 1", height: 43, fabrication: "printed" }],
    cutouts: [
      {
        id: "boss",
        panel: "level-a",
        type: "senseBox_25x25-holes",
        x: 80,
        y: 50,
        rotation: 0,
        mountInsert: "m3",
        bossHeight: 8,
      },
    ],
  };
  assert(validate(design).some((e) => e.includes("only 3.0 mm")));
  const fitted = fitLevelMounts(design);
  assert.equal(fitted.height, 55);
  assert.equal(fitted.levels[0].height, 43);
  assert.deepEqual(validate(fitted), []);
  assert.deepEqual(validate({ ...design, lid: false }), []);
  const multi = fitLevelMounts({
    ...design,
    height: 100,
    levels: [design.levels[0], { id: "b", name: "Upper", height: 48 }],
  });
  assert(multi.levels[1].height > 48);
  assert.deepEqual(validate(multi), []);
});
