import test from "node:test";
import assert from "node:assert/strict";
import Module from "manifold-3d";
import * as THREE from "three";
import { defaults, panels, validate } from "../src/model/geometry.js";
import { createPrintedCase, printedSTL } from "../src/print/printedCase.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { cornerDimensions } from "../src/model/dimensions.js";
import { serializeProject, parseProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
const wasm = await Module();
wasm.setup();
const parameters = { ...defaults, fullPrint: true };
function checkMesh(mesh) {
  assert.ok(mesh.volume > 0);
  assert.ok(mesh.positions.every(Number.isFinite));
  const edges = new Map();
  for (let i = 0; i < mesh.indices.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = mesh.indices[i + j],
        b = mesh.indices[i + ((j + 1) % 3)],
        key = [Math.min(a, b), Math.max(a, b)].join(",");
      const edge = edges.get(key) || { count: 0, balance: 0 };
      edge.count++;
      edge.balance += a < b ? 1 : -1;
      edges.set(key, edge);
    }
  assert.ok(
    [...edges.values()].every((e) => e.count === 2 && e.balance === 0),
    "every edge has two opposite incident faces",
  );
  const file = new DataView(printedSTL(mesh));
  assert.equal(file.getUint32(80, true), mesh.indices.length / 3);
  assert.equal(file.byteLength, 84 + (50 * mesh.indices.length) / 3);
}

test("body and lid are watertight, connected solids with bed-aligned exports", () => {
  for (const options of [
    {},
    { lid: false },
    { nx: 2, ny: 2, width: 200, depth: 140 },
    { nx: 1, ny: 1, xSpans: [{ side: "start", target: 0 }] },
    { nx: 1, ny: 1, ySpans: [{ side: "end", target: 0 }] },
    { insert: "m6", width: 200, depth: 150 },
  ]) {
    const p = { ...parameters, ...options },
      printed = createPrintedCase(p, wasm);
    checkMesh(printed.body);
    if (p.lid) checkMesh(printed.lid);
    else assert.equal(printed.lid, null);
    const zs = Array.from(printed.body.positions).filter((_, i) => i % 3 === 2);
    assert.equal(Math.min(...zs), 0);
    assert.equal(Math.max(...zs), p.height + p.thickness);
  }
});

test("fused geometry ignores laser kerf and tab dimensions", () => {
  const p = { ...parameters, nx: 1, ny: 1, xSpans: [{ side: "start", target: 0 }] };
  const a = createPrintedCase(p, wasm),
    b = createPrintedCase({ ...p, kerf: 0.8, tabHeight: 30, tabInset: 20, wallTabs: false }, wasm);
  assert.equal(a.body.volume, b.body.volume);
  assert.equal(a.lid.volume, b.lid.volume);
  assert.deepEqual(validate({ ...p, tabHeight: 30, tabInset: 20 }), []);
});

test("cutouts remove the expected material from base, walls, dividers and lid", () => {
  const p = { ...parameters, width: 200, depth: 160, nx: 1 },
    plain = createPrintedCase(p, wasm),
    cd = cornerDimensions(p);
  for (const panel of ["base", "front", "back", "left", "right", "dx0", "lid"]) {
    const q = panels(p).find((q) => q.id === panel);
    const cutout = {
      id: "opening",
      type: "qwiic",
      panel,
      x: q.w / 3,
      y: q.h / 2,
      rotation: 0,
      width: 7,
      height: 3,
      clearance: 0,
    };
    const printed = createPrintedCase({ ...p, cutouts: [cutout] }, wasm);
    const depth =
      panel === "lid" || panel === "base"
        ? p.thickness
        : q.axis
          ? p.divThickness
          : p.printedWallThickness;
    const difference =
      panel === "lid"
        ? plain.lid.volume - printed.lid.volume
        : plain.body.volume - printed.body.volume;
    assert.ok(
      Math.abs(difference - 21 * depth) < 0.001,
      `${panel}: removed ${difference}, expected ${21 * depth}`,
    );
    checkMesh(printed.body);
  }
});

test("assembly displays the generated solids and project files retain fabrication mode", () => {
  const p = { ...parameters },
    printed = createPrintedCase(p, wasm),
    scene = createModel(p, [], { printed, showLid: true });
  const body = scene.getObjectByName("Printed body"),
    lid = scene.getObjectByName("Printed lid");
  assert.ok(body && lid);
  body.geometry.computeBoundingBox();
  lid.geometry.computeBoundingBox();
  assert.equal(body.geometry.boundingBox.min.y, -p.thickness);
  assert.equal(lid.geometry.boundingBox.min.y, p.height);
  assert.ok(!scene.getObjectByName("Corner 1"));
  assert.equal(
    parseProject(serializeProject("Printed", p, defaultMaterial)).design.fullPrint,
    true,
  );
  disposeModel(scene);
});

test("tapered insert bosses replace mounting holes on every face and remain watertight", async () => {
  const { mountingBosses } = await import("../src/cutouts/mountingBosses.js");
  for (const panel of ["base", "lid", "front", "back", "left", "right", "dx0", "dy0"]) {
    const p = { ...parameters, width: 240, depth: 180, height: 90, divHeight: 70, nx: 1, ny: 1 };
    const cut = {
      id: "mounts",
      type: "senseBox_25x25-holes",
      panel,
      x: 40,
      y: 35,
      rotation: 30,
      mountInsert: "m3",
      bossHeight: 9,
      bossFlare: 2,
    };
    p.cutouts = [cut];
    assert.deepEqual(validate(p), [], panel);
    const q = panels(p).find((q) => q.id === panel),
      bosses = mountingBosses(p, q);
    assert.equal(bosses.length, 4);
    assert.equal(bosses[0].depth, 6.7);
    const printed = createPrintedCase(p, wasm),
      plain = createPrintedCase({ ...p, cutouts: [] }, wasm);
    checkMesh(printed.body);
    checkMesh(printed.lid);
    const mesh = panel === "lid" ? printed.lid : printed.body,
      baseline = panel === "lid" ? plain.lid : plain.body;
    assert.ok(mesh.volume > baseline.volume, "boss material was added");
    const project = parseProject(serializeProject("Bosses", p, defaultMaterial));
    assert.deepEqual(project.design.cutouts, [cut]);
  }
});

test("insert boss pocket dimensions and closed floor match the selected insert", async () => {
  const { inserts } = await import("../src/model/inserts.js");
  for (const insert of inserts) {
    const p = {
      ...parameters,
      width: 300,
      depth: 240,
      height: 80,
      nx: 0,
      ny: 0,
      cutouts: [
        {
          id: "mounts",
          type: "MCU-S2-holes",
          panel: "base",
          x: 150,
          y: 120,
          rotation: 0,
          mountInsert: insert.id,
        },
      ],
    };
    assert.deepEqual(validate(p), []);
    const printed = createPrintedCase(p, wasm);
    checkMesh(printed.body);
    // Reconstruct a solid and probe at the centre of a mounting pocket.
    const { mountingBosses } = await import("../src/cutouts/mountingBosses.js");
    const boss = mountingBosses(p, panels(p)[0])[0];
    const topRadii = [];
    for (let i = 0; i < printed.body.positions.length; i += 3) {
      const [x, y, z] = printed.body.positions.subarray(i, i + 3);
      const radius = Math.hypot(x - boss.x, y - boss.y);
      if (Math.abs(z - p.thickness - boss.height) < 0.0001 && radius < boss.radius + 0.1)
        topRadii.push(radius);
    }
    assert.ok(
      Math.abs(Math.min(...topRadii) - insert.d3 / 2) < 0.0002,
      "opening diameter follows d3",
    );
    const solid = new wasm.Manifold(
      new wasm.Mesh({
        numProp: 3,
        vertProperties: printed.body.positions,
        triVerts: printed.body.indices,
      }),
    );
    const probe = (z) => {
      const cube = wasm.Manifold.cube([0.1, 0.1, 0.1]);
      const translated = cube.translate([boss.x - 0.05, boss.y - 0.05, z]);
      const overlap = solid.intersect(translated);
      const volume = overlap.volume();
      overlap.delete();
      translated.delete();
      cube.delete();
      return volume;
    };
    assert.ok(probe(p.thickness + 0.25) > 0.0009, "floor remains solid");
    assert.ok(probe(p.thickness + boss.height - 0.5) < 1e-8, "pocket is open");
    solid.delete();
  }
});

test("boss validation catches edge conflicts and insufficient pocket floors", () => {
  const p = {
    ...parameters,
    width: 200,
    depth: 160,
    nx: 0,
    cutouts: [
      {
        id: "mounts",
        type: "senseBox_25x25-holes",
        panel: "base",
        x: 50,
        y: 50,
        rotation: 0,
        mountInsert: "m3",
        bossHeight: 2,
      },
    ],
  };
  assert.ok(validate(p).some((e) => e.includes("beneath")));
  assert.ok(
    validate({ ...p, cutouts: [{ ...p.cutouts[0], bossHeight: 8, x: 12 }] }).some((e) =>
      e.includes("edge"),
    ),
  );
});

test("lid bosses face into the case in assembly and outward from the bed in export", () => {
  const p = {
    ...parameters,
    width: 200,
    depth: 160,
    nx: 0,
    cutouts: [
      {
        id: "mounts",
        type: "senseBox_25x25-holes",
        panel: "lid",
        x: 60,
        y: 60,
        rotation: 0,
        mountInsert: "m3",
        bossHeight: 9,
      },
    ],
  };
  const printed = createPrintedCase(p, wasm),
    scene = createModel(p, [], { printed, showLid: true });
  const lid = scene.getObjectByName("Printed lid");
  lid.geometry.computeBoundingBox();
  assert.ok(Math.abs(lid.geometry.boundingBox.min.y - (p.height - 9)) < 0.0001);
  assert.equal(lid.geometry.boundingBox.max.y, p.height + p.thickness);
  const z = Array.from(printed.lid.positions).filter((_, i) => i % 3 === 2);
  assert.equal(Math.min(...z), 0);
  assert.equal(Math.max(...z), p.thickness + 9);
  disposeModel(scene);
});
