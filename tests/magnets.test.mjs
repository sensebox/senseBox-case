import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { unzipSync } from "fflate";
import { defaults, panels, validate } from "../src/model/geometry.js";
import { cornerDimensions, wallInterior } from "../src/model/dimensions.js";
import Module from "manifold-3d";
import { magnet6x2, selectedInsert } from "../src/model/inserts.js";
import { engravingMarkup, placedCuts, validateCutouts } from "../src/cutouts/cutouts.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import {
  enclosureDefinition,
  enclosureTypes,
  prepareEnclosureGeometry,
} from "../src/cutouts/enclosures.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { fitsPanel, newComponent } from "../src/ui/useComponentEditing.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
import { printBundle } from "../src/print/printBundle.js";
import { partSummary } from "../src/model/fabrication.js";

const wasm = await Module();
wasm.setup();
// Area of the 64-sided polygon used for round cuts.
const pocketVolume = (r, depth) => 32 * r * r * Math.sin(Math.PI / 32) * depth;
const zValues = (mesh) =>
  new Set(
    Array.from(mesh.positions)
      .filter((_, i) => i % 3 === 2)
      .map((z) => +z.toFixed(3)),
  );

const base = { ...defaults, width: 160, depth: 120, height: 70, nx: 0, ny: 0 };
const magnetic = { ...base, insert: magnet6x2.id };

test("snap-fit magnets replace screws with blind pockets in the corners, base and lid", () => {
  assert.equal(selectedInsert(magnetic), magnet6x2);
  const cd = cornerDimensions(magnetic);
  assert.equal(cd.bore, 6.05);
  assert.equal(cd.endDepth, 2.05);
  for (const q of panels(magnetic).filter((q) => ["base", "lid"].includes(q.id))) {
    // No holes through the plate: four pockets open towards the corners instead.
    assert.deepEqual(q.holes, []);
    assert.equal(q.pockets.length, 4);
    for (const pocket of q.pockets) {
      assert.deepEqual([pocket.r, pocket.depth, pocket.face], [3.025, 2.05, "inner"]);
      assert.ok([cd.screwInset, q.w - cd.screwInset].some((x) => Math.abs(pocket.x - x) < 1e-9));
    }
    assert.equal((engravingMarkup(q, magnetic).match(/<circle/g) || []).length, 4);
  }
  // A fused body has no separate base, so only the lid holds magnets.
  const fused = panels({ ...magnetic, fullPrint: true });
  assert.equal(fused.find((q) => q.id === "base").pockets.length, 0);
  assert.equal(fused.find((q) => q.id === "lid").pockets.length, 4);
  assert.deepEqual(validate(magnetic), []);
  assert.ok(
    validate({ ...magnetic, thickness: 2.5 }).some((e) => e.includes("at least 2.65 mm thick")),
  );
  const restored = parseProject(serializeProject("Magnets", magnetic, defaultMaterial));
  assert.equal(restored.design.insert, magnet6x2.id);
});

test("printed base and lid get magnet pockets on their inner face only", () => {
  const design = { ...magnetic, printedPanels: true, cornerClearance: 0.2 };
  const plain = createPrintedPanels({ ...design, insert: "none", hole: 0.01 }, wasm),
    result = createPrintedPanels(design, wasm);
  for (const id of ["base", "lid"]) {
    const removed = plain.panels[id].volume - result.panels[id].volume;
    assert.ok(Math.abs(removed - 4 * pocketVolume(3.025, 2.05)) < 0.5, `${id} removed ${removed}`);
    // Panels print inner face up, so the pocket floor is 2.05 mm below the top.
    assert.ok(zValues(result.panels[id]).has(+(design.thickness - 2.05).toFixed(3)));
  }
  const body = createPrintedCase({ ...magnetic, fullPrint: true }, wasm),
    lidOnly = createPrintedCase({ ...magnetic, fullPrint: true, insert: "none", hole: 0.01 }, wasm);
  assert.ok(Math.abs(lidOnly.lid.volume - body.lid.volume - 4 * pocketVolume(3.025, 2.05)) < 0.5);
});

const sensorEnclosure = enclosureTypes.find((e) => e.id === "sensor-magnet-enclosure");

function withEnclosure(panel, extra = {}, e = enclosureDefinition) {
  const q = panels(base).find((x) => x.id === panel);
  // The toolbox passes the model id for its picture; it is not stored.
  const c = {
    ...newComponent(e.id, q, { x: q.w / 2, y: q.h / 2 }, e.model),
    ...extra,
  };
  return { p: { ...base, cutouts: [c] }, c, q };
}

test("a placed OLED enclosure saves and loads with the project", () => {
  const { p, c } = withEnclosure("lid");
  assert.equal("model" in c, false);
  const restored = parseProject(serializeProject("OLED", p, defaultMaterial));
  assert.deepEqual(restored.design.cutouts, [c]);
});

test("each magnet enclosure adds its blind magnet pockets on the panel's outside", () => {
  for (const e of enclosureTypes) {
    const magnet = magnet6x2,
      count = 2;
    const { p, c, q } = withEnclosure("back", { rotation: 90 }, e);
    assert.deepEqual(placedCuts(c), []);
    const pockets = panels(p).find((x) => x.id === "back").pockets;
    assert.equal(pockets.length, count, e.id);
    // Rotated a quarter turn: STL offsets (x, y) become (-y, x) on the panel.
    const expected = e.magnets.map(([x, y]) => [c.x - y, c.y + x]);
    for (const [x, y] of expected)
      assert.ok(
        pockets.some(
          (k) =>
            Math.hypot(k.x - x, k.y - y) < 1e-9 &&
            k.face === "outer" &&
            k.r === magnet.d3 / 2 &&
            k.depth === 2.05,
        ),
        `${e.id}: pocket at ${x},${y}`,
      );
    assert.deepEqual(validateCutouts(q, p, cornerDimensions(p)), [], e.id);
    assert.ok(
      validateCutouts(q, { ...p, thickness: 2.5 }, cornerDimensions(p)).some((err) =>
        err.includes(`at least 2.65 mm thick for the ${e.short}'s`),
      ),
    );
  }
  assert.equal(sensorEnclosure.file, "Sensor-Halter.stl");
  assert.deepEqual(
    enclosureTypes.map((e) => e.file),
    ["OLED-Gehaeuse.stl", "Sensor-Halter.stl", "Luefter-Clip.stl"],
  );
});

test("the OLED enclosure only goes on outer panels and must fit on them", () => {
  const all = panels({ ...base, nx: 1 });
  assert.equal(
    fitsPanel(
      enclosureDefinition.id,
      all.find((q) => q.axis),
    ),
    false,
  );
  assert.equal(
    newComponent(
      enclosureDefinition.id,
      all.find((q) => q.axis),
      { x: 5, y: 5 },
    ),
    null,
  );
  for (const id of ["front", "back", "left", "right", "base", "lid"])
    for (const e of enclosureTypes)
      assert.ok(
        fitsPanel(
          e.id,
          all.find((q) => q.id === id),
        ),
      );
  const { p, q } = withEnclosure("front", { x: 10 });
  assert.ok(
    validateCutouts(q, p, cornerDimensions(p)).some((e) => e.includes("must fit on the panel")),
  );
});

// Measured in the STL files: magnet pocket mouths, then a point at the far end.
const stlPoints = {
  "oled-magnet-enclosure": [
    [4, 5.75, 0],
    [44, 25.75, 0],
    [24, 15, 11.11],
  ],
  "sensor-magnet-enclosure": [
    [6, 29, 4],
    [22, 29, 4],
    [14, 0, 4],
  ],
  "fan-magnet-clip": [
    [5, 6.5, 0],
    [21, 6.5, 0],
    [13, 6.5, 31],
  ],
};

test("each enclosure STL is prepared with its magnet pockets where the panel pockets go", () => {
  for (const e of enclosureTypes) {
    const bytes = fs.readFileSync(
      new URL(`../public/reference/sensebox-layouts/${e.file}`, import.meta.url),
    );
    const geometry = prepareEnclosureGeometry(
      new STLLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)),
      e,
    );
    const { min, max } = geometry.boundingBox;
    // The footprint is centred, the magnet face is at Z = 0 and the part extends `depth` up.
    for (const [value, expected] of [
      [min.x, -e.width / 2],
      [max.x, e.width / 2],
      [min.y, -e.height / 2],
      [max.y, e.height / 2],
      [min.z, 0],
      [max.z, e.depth],
    ])
      assert.ok(Math.abs(value - expected) < 0.01, `${e.id}: ${value} vs ${expected}`);
    // Each pocket's floor ring, Ø 6.15 at 2 mm in, is centred on a listed magnet.
    const position = geometry.attributes.position;
    for (const [x, y] of e.magnets) {
      let ring = 0;
      for (let i = 0; i < position.count; i++)
        if (
          Math.abs(position.getZ(i) - 2) < 0.01 &&
          Math.abs(Math.hypot(position.getX(i) - x, position.getY(i) - y) - 3.075) < 0.01
        )
          ring++;
      assert.ok(ring > 16, `${e.id}: no magnet pocket at ${x}, ${y}`);
    }
  }
});

test("the 3D enclosures sit on their chosen side, unmirrored, with magnets over the pockets", () => {
  for (const e of enclosureTypes)
    for (const mountSide of ["outside", "inside"])
      for (const panel of ["front", "back", "left", "right", "base", "lid"]) {
        const label = `${e.id} ${panel} ${mountSide}`;
        // Stand-in geometry: the measured STL magnet pocket centres and a point on the far end.
        const source = stlPoints[e.id].flat();
        const n = e.magnets.length;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(source, 3));
        prepareEnclosureGeometry(geometry, e);
        const { p, c } = withEnclosure(panel, { rotation: 30, mountSide }, e);
        const model = createModel(p, [], {
          showLid: true,
          electronics: { [e.model]: geometry },
        });
        model.updateMatrixWorld(true);
        let shell, plate;
        model.traverse((o) => {
          if (o.userData.partId === "board-" + c.id) shell = o;
          if (o.userData.partId === panel) plate = o;
        });
        assert.ok(shell, label);
        assert.ok(shell.matrixWorld.determinant() > 0, `${label}: enclosure is mirrored`);
        const world = (i) =>
          new THREE.Vector3()
            .fromBufferAttribute(shell.geometry.attributes.position, i)
            .applyMatrix4(shell.matrixWorld);
        // Each magnet centre sits on a pocket centre, on the face of the chosen side.
        const thickness = plate.userData.panel.thickness,
          towardsInside = ["lid", "back", "right"].includes(panel) ? -1 : 1,
          inner = towardsInside > 0 ? thickness : 0,
          faceZ = mountSide === "inside" ? inner : thickness - inner;
        const pockets = panels(p).find((x) => x.id === panel).pockets;
        assert.ok(pockets.every((k) => k.face === (mountSide === "inside" ? "inner" : "outer")));
        const centres = pockets.map((k) =>
          new THREE.Vector3(k.x, -k.y, faceZ).applyMatrix4(plate.matrixWorld),
        );
        assert.equal(centres.length, n, label);
        for (let i = 0; i < n; i++)
          assert.ok(
            centres.some((k) => k.distanceTo(world(i)) < 1e-3),
            `${label}: magnet ${i} misses its pocket`,
          );
        // The display faces away from the panel: out of the case, or into it.
        const centre = new THREE.Vector3(p.width / 2, p.height / 2, -p.depth / 2),
          outwards = world(n).distanceTo(centre) > world(0).distanceTo(centre);
        assert.equal(outwards, mountSide === "outside", `${label}: display faces the wrong way`);
        disposeModel(model);
      }
});

test("the print download includes one STL per placed enclosure", async () => {
  const { p, c } = withEnclosure("front");
  const second = { ...c, id: "second", panel: "back" };
  const sensor = withEnclosure("left", {}, sensorEnclosure).c;
  const design = { ...p, laserOnly: true, cutouts: [c, second, sensor] };
  const read = (file) =>
    fs.readFileSync(new URL(`../public/reference/sensebox-layouts/${file}`, import.meta.url));
  const stl = read(enclosureDefinition.file),
    sensorStl = read(sensorEnclosure.file);
  const files = unzipSync(
    await printBundle({
      p: design,
      name: "OLED",
      material: defaultMaterial,
      loadAsset: async (file) => {
        assert.ok([enclosureDefinition.file, sensorEnclosure.file].includes(file));
        return read(file);
      },
    }),
  );
  assert.equal(files["printed/oled-enclosure-1.stl"].length, stl.length);
  assert.ok(files["printed/oled-enclosure-2.stl"]);
  assert.equal(files["printed/sensor-enclosure-1.stl"].length, sensorStl.length);
  assert.equal(partSummary(design, panels(design)).printed, 3);
});

test("a fused printed body gets the enclosure pockets on the chosen face of its walls and base", () => {
  for (const [e, magnet] of [
    [enclosureDefinition, magnet6x2],
    [sensorEnclosure, magnet6x2],
    [enclosureTypes.find((e) => e.id === "fan-magnet-clip"), magnet6x2],
  ])
    for (const mountSide of ["outside", "inside"])
      for (const panel of ["front", "back", "left", "right", "base"]) {
        const label = `${e.id} ${panel} ${mountSide}`;
        const { p } = withEnclosure(panel, { mountSide }, e);
        const printed = { ...p, fullPrint: true, lid: false };
        const body = createPrintedCase(printed, wasm).body,
          removed = createPrintedCase({ ...printed, cutouts: [] }, wasm).body.volume - body.volume;
        assert.ok(
          Math.abs(removed - e.magnets.length * pocketVolume(magnet.d3 / 2, 2.05)) < 0.5,
          `${label} removed ${removed}`,
        );
        // The pocket floor is 2.05 mm in from the chosen face.
        const wall = wallInterior(printed, panel),
          inside = mountSide === "inside";
        const [axis, floor] = {
          front: [1, inside ? wall - 2.05 : 2.05],
          back: [1, inside ? p.depth - wall + 2.05 : p.depth - 2.05],
          left: [0, inside ? wall - 2.05 : 2.05],
          right: [0, inside ? p.width - wall + 2.05 : p.width - 2.05],
          base: [2, inside ? p.thickness - 2.05 : 2.05],
        }[panel];
        assert.ok(
          Array.from(body.positions).some((v, i) => i % 3 === axis && Math.abs(v - floor) < 1e-3),
          `${label} pocket floor`,
        );
      }
});
