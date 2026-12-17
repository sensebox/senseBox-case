import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { applyPartVisibility, hitPart, viewParts } from "../src/view3d/editor3d.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { defaults } from "../src/model/geometry.js";
test("part visibility and ghost rendering preserve geometry and restore material settings", () => {
  const model = createModel({ ...defaults, nx: 0 }, [], { showLid: true }),
    front = model.children.find((o) => o.name === "Front");
  const positions = front.geometry.attributes.position.array.slice(),
    initial = front.material.opacity;
  assert(viewParts(model).some((p) => p.id === "front"));
  applyPartVisibility(model, { front: "hidden" });
  assert.equal(front.visible, false);
  assert.equal(hitPart([{ object: front }], model), null);
  applyPartVisibility(model, { front: "ghost" });
  assert.equal(front.visible, true);
  assert.equal(front.material.opacity, 0.2);
  assert.equal(front.material.depthWrite, false);
  assert.equal(hitPart([{ object: front }], model), "front");
  applyPartVisibility(model, {}, true);
  assert.equal(front.material.opacity, 0.2);
  applyPartVisibility(model, {});
  assert.equal(front.material.opacity, initial);
  assert.equal(front.material.transparent, false);
  assert.equal(front.material.depthWrite, true);
  assert.deepEqual(front.geometry.attributes.position.array, positions);
  disposeModel(model);
});
test("ray picking resolves nested printed meshes and filters hidden parents", () => {
  const root = new THREE.Group(),
    part = new THREE.Group(),
    mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  part.userData.partId = "level-1";
  part.name = "Level";
  part.add(mesh);
  root.add(part);
  assert.equal(hitPart([{ object: mesh }], root), "level-1");
  applyPartVisibility(root, { "level-1": "hidden" });
  assert.equal(hitPart([{ object: mesh }], root), null);
  assert.deepEqual(viewParts(root), [{ id: "level-1", name: "Level" }]);
  disposeModel(root);
});
