import test from "node:test";
import assert from "node:assert/strict";
import { defaults, panels } from "../src/model/geometry.js";
import { defaultMaterial } from "../src/model/material.js";
import { serializeProject, parseProject, projectFilename } from "../src/project/project.js";

test("project round trip preserves geometry, partial dividers, inserts, cutouts and material", () => {
  const design = {
    ...defaults,
    insert: "m3",
    width: 200,
    nx: 1,
    ny: 1,
    xPositions: [0.3],
    yPositions: [0.6],
    xSpans: [{ side: "start", target: 0 }],
    ySpans: [],
    cutouts: [
      {
        id: "label",
        type: "engrave-text",
        panel: "dx0",
        x: 12,
        y: 20,
        rotation: 15,
        width: 18,
        height: 5,
        clearance: 0,
        text: "My case & box",
      },
    ],
  };
  const material = {
    ...defaultMaterial,
    size: "custom",
    width: 400,
    height: 300,
    rotate: false,
    margin: 8,
  };
  const restored = parseProject(serializeProject("Sensor box", design, material));
  assert.equal(restored.name, "Sensor box");
  assert.deepEqual(restored.design, design);
  assert.deepEqual(restored.material, material);
  assert.deepEqual(panels(restored.design), panels(design));
});

test("defaults and unfinished geometry can be reopened for continued editing", () => {
  const restored = parseProject(serializeProject("", { ...defaults, width: 10 }, defaultMaterial));
  assert.equal(restored.name, "Untitled case");
  assert.equal(restored.design.width, 10);
  assert.equal(projectFilename("a/b:test"), "a_b_test.sensebox.json");
});

test("malformed and unsupported projects fail without mutating defaults", () => {
  const before = JSON.stringify(defaults),
    base = JSON.parse(serializeProject("Test", defaults, defaultMaterial));
  assert.throws(() => parseProject("not json"));
  assert.throws(() => parseProject(JSON.stringify({ ...base, version: 99 })), /version/);
  for (const design of [
    { ...defaults, nx: 10000 },
    { ...defaults, width: "100" },
    { ...defaults, insert: "unknown" },
    { ...defaults, cutouts: [{ id: "bad", type: "unknown" }] },
    { ...defaults, xSpans: [{ side: "start", target: "oops" }] },
  ])
    assert.throws(() => parseProject(JSON.stringify({ ...base, design })));
  assert.equal(JSON.stringify(defaults), before);
});
