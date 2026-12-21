import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { defaults } from "../src/model/geometry.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";

test("MCU model follows panel placement and rotation at fixed scale with adjustable standoff", () => {
  const electronics = new THREE.BoxGeometry(74, 68, 8.4375);
  for (const panel of ["base", "lid", "front", "back", "left", "right", "dx0"]) {
    const cutout = {
      id: "mcu",
      type: "MCU-S2-holes",
      panel,
      x: 40,
      y: 35,
      rotation: 37,
      standoff: 5,
      showModel: true,
    };
    const p = { ...defaults, width: 200, depth: 160, cutouts: [cutout] };
    const model = createModel(p, [], { showLid: true, electronics });
    let board;
    model.traverse((o) => {
      if (o.name === "MCU-S2") board = o;
    });
    assert.ok(board);
    assert.equal(board.position.x, 40);
    assert.equal(board.position.y, -35);
    assert.equal(board.rotation.z, (-37 * Math.PI) / 180);
    assert.equal(board.position.z, ["lid", "back", "right"].includes(panel) ? -5 : 8);
    assert.equal(Math.abs(board.scale.x), 1);
    assert.equal(board.scale.y, 1);
    // The board is never mirrored, whichever way the panel frame is oriented.
    model.updateMatrixWorld(true);
    assert.ok(board.matrixWorld.determinant() > 0, `${panel} board is mirrored`);
    const restored = parseProject(serializeProject("MCU", p, defaultMaterial));
    assert.deepEqual(restored.design.cutouts, [cutout]);
    disposeModel(model);
    const hidden = createModel({ ...p, cutouts: [{ ...cutout, showModel: false }] }, [], {
      showLid: true,
      electronics,
    });
    hidden.traverse((o) => assert.notEqual(o.name, "MCU-S2"));
    disposeModel(hidden);
  }
  electronics.dispose();
});

test("each bundled board loads with its original dimensions and model selection survives project save", async () => {
  const { boardModels, prepareBoardGeometry } = await import("../src/cutouts/electronics.js");
  const { STLLoader } = await import("three/addons/loaders/STLLoader.js");
  const fs = await import("node:fs");
  for (const descriptor of boardModels) {
    const bytes = fs.readFileSync(
      new URL("../public/reference/sensebox-layouts/" + descriptor.file, import.meta.url),
    );
    const geometry = new STLLoader().parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    geometry.computeBoundingBox();
    const original = geometry.boundingBox.getSize(new THREE.Vector3());
    prepareBoardGeometry(geometry, descriptor);
    const size = geometry.boundingBox.getSize(new THREE.Vector3());
    assert.ok(Math.abs(size.x - original.x) < 0.0001);
    assert.ok(Math.abs(size.y - (descriptor.plane === "xz" ? original.z : original.y)) < 0.0001);
    const cutout = {
      id: "board",
      type: descriptor.pattern,
      model: descriptor.id,
      panel: "base",
      x: 70,
      y: 70,
      rotation: 0,
      standoff: 8,
    };
    const p = { ...defaults, width: 200, depth: 160, cutouts: [cutout] };
    const scene = createModel(p, [], { electronics: { [descriptor.id]: geometry } });
    assert.ok(scene.getObjectByName(descriptor.name));
    assert.equal(
      parseProject(serializeProject("Boards", p, defaultMaterial)).design.cutouts[0].model,
      descriptor.id,
    );
    disposeModel(scene);
    geometry.dispose();
  }
});

test("independent STL rotations compose with the cutout and persist without changing cuts", async () => {
  const { svg } = await import("../src/model/geometry.js");
  const geometry = new THREE.BoxGeometry(74, 68, 8);
  const original = { id: "mcu", type: "MCU-S2-holes", panel: "base", x: 70, y: 70, rotation: 30 };
  const cutout = { ...original, modelRotationX: 90, modelRotationY: -45, modelRotationZ: 180 };
  const p = { ...defaults, width: 200, depth: 160, cutouts: [cutout] };
  const scene = createModel(p, [], { electronics: { "mcu-s2": geometry } }),
    board = scene.getObjectByName("MCU-S2");
  const expected = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    -Math.PI / 6,
  );
  for (const [axis, angle] of [
    [new THREE.Vector3(1, 0, 0), Math.PI / 2],
    [new THREE.Vector3(0, 1, 0), -Math.PI / 4],
    [new THREE.Vector3(0, 0, 1), Math.PI],
  ])
    expected.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  assert.ok(1 - Math.abs(board.quaternion.dot(expected)) < 1e-10);
  assert.equal(board.position.x, 70);
  assert.equal(board.position.y, -70);
  assert.equal(svg(p), svg({ ...p, cutouts: [original] }));
  assert.deepEqual(parseProject(serializeProject("Rotated", p, defaultMaterial)).design.cutouts, [
    cutout,
  ]);
  disposeModel(scene);
  geometry.dispose();
});
