import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "manifold-3d";
import { Box3 } from "three";
import { defaults, panels, svg, validate } from "../src/model/geometry.js";
import { placedCuts } from "../src/cutouts/cutouts.js";
import { holderMesh, holderDefinition } from "../src/cutouts/mcuHolder.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { serializeProject, parseProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
const wasm = await Module();
wasm.setup();
const item = {
  id: "holder",
  type: holderDefinition.id,
  panel: "base",
  x: 80,
  y: 70,
  rotation: 0,
  width: 76,
  height: 83.5,
  clearance: 0,
};
const design = { ...defaults, width: 160, depth: 140, nx: 0, cutouts: [item] };
const solid = (data) =>
  new wasm.Manifold(
    new wasm.Mesh({ numProp: 3, vertProperties: data.positions, triVerts: data.indices }),
  );
test("holder mesh preserves every source triangle and normalizes the rail bottoms", () => {
  const buffer = readFileSync(
      new URL("../public/reference/MCUs2_Acryl_holder.stl", import.meta.url),
    ),
    view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength),
    data = holderMesh();
  assert.equal(data.indices.length, view.getUint32(80, true) * 3);
  for (let i = 0; i < data.indices.length; i++)
    for (let k = 0; k < 3; k++)
      assert(
        Math.abs(
          data.positions[data.indices[i] * 3 + k] -
            (view.getFloat32(84 + Math.floor(i / 3) * 50 + 12 + (i % 3) * 12 + k * 4, true) -
              [41.75, 41.75, 2][k]),
        ) < 1e-5,
      );
  const rails = solid(data),
    parts = rails.decompose();
  assert.equal(rails.status(), "NoError");
  assert.equal(parts.length, 2);
  parts.forEach((p) => p.delete());
  rails.delete();
});
test("holder creates no laser cuts and placement survives project restoration", () => {
  assert.deepEqual(placedCuts(item), []);
  assert.deepEqual(validate(design), []);
  assert.equal(svg(design, "base"), svg({ ...design, cutouts: [] }, "base"));
  assert.equal(panels(design).find((q) => q.id === "base").customCuts.length, 0);
  const restored = parseProject(serializeProject("Holder", design, defaultMaterial));
  assert.deepEqual(restored.design.cutouts, [item]);
});
test("holder rails fuse to printed bases as one connected solid without changing source volume", () => {
  const rails = solid(holderMesh()),
    addedVolume = rails.volume();
  rails.delete();
  for (const rotation of [0, 90, 35])
    for (const fullPrint of [false, true]) {
      const p = {
        ...design,
        fullPrint,
        printedPanels: !fullPrint,
        cutouts: [{ ...item, rotation }],
      };
      const build = (p) =>
        fullPrint ? createPrintedCase(p, wasm).body : createPrintedPanels(p, wasm).panels.base;
      const data = build(p),
        bare = build({ ...p, cutouts: [] }),
        merged = solid(data),
        parts = merged.decompose();
      assert.equal(merged.status(), "NoError");
      assert.equal(parts.length, 1);
      assert(Math.abs(data.volume - bare.volume - addedVolume) < 0.01);
      assert(
        Math.abs(
          Math.max(...Array.from(data.positions).filter((_, i) => i % 3 === 2)) -
            (fullPrint ? p.height + p.thickness : p.thickness + holderDefinition.depth),
        ) < 1e-4,
      );
      parts.forEach((p) => p.delete());
      merged.delete();
    }
});
test("laser-base preview places rotated rails directly on the base and follows explosion", () => {
  for (const rotation of [0, 90])
    for (const explode of [false, true]) {
      const p = { ...design, cutouts: [{ ...item, rotation }] },
        model = createModel(p, [], { explode }),
        object = model.getObjectByName(holderDefinition.name);
      model.updateMatrixWorld(true);
      const box = new Box3().setFromObject(object);
      assert(object);
      assert(Math.abs(box.min.y - (explode ? -12 : 0)) < 1e-5);
      assert(Math.abs((box.min.x + box.max.x) / 2 - item.x) < 1e-5);
      assert(Math.abs((box.min.z + box.max.z) / 2 + item.y) < 1e-5);
      assert(Math.abs(box.max.x - box.min.x - (rotation ? 83.5 : 76)) < 1e-5);
      disposeModel(model);
    }
});
test("holder placement rejects edges, corners, dividers, holes, low levels and other panels", () => {
  const check = (patch, text) =>
    assert(validate({ ...design, ...patch }).some((e) => e.includes(text)));
  check({ cutouts: [{ ...item, x: 10 }] }, "edge");
  check({ cutouts: [{ ...item, x: 45, y: 45 }] }, "corner");
  check({ nx: 1 }, "divider");
  check(
    {
      cutouts: [
        item,
        {
          id: "hole",
          type: "qwiic",
          panel: "base",
          x: 80,
          y: 70,
          rotation: 0,
          width: 7,
          height: 3,
          clearance: 0.3,
        },
      ],
    },
    "cutout",
  );
  check({ cutouts: [item, { ...item, id: "second" }] }, "footprints");
  check(
    { levels: [{ id: "shelf", name: "Shelf", height: 5, fabrication: "printed", thickness: 3 }] },
    "lowest level",
  );
  check({ cutouts: [{ ...item, panel: "lid" }] }, "baseplate");
});
