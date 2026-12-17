import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import Module from "manifold-3d";
import { defaults, panels } from "../src/model/geometry.js";
import { createModel, disposeModel } from "../src/view3d/model3d.js";
import { createPrintedCase } from "../src/print/printedCase.js";
import { createPrintedPanels } from "../src/print/printedPanels.js";
import { enclosureDefinition } from "../src/cutouts/enclosures.js";

const wasm = await Module();
wasm.setup();
const base = { ...defaults, width: 160, depth: 120, height: 70, nx: 0, ny: 0 };

function part(model, test) {
  let found;
  model.traverse((o) => {
    if (!found && test(o)) found = o;
  });
  return found;
}
// World position of point (x, y) of a panel drawing, on the panel's face at local z.
const onPanel = (plate, x, y, z = 0) => new THREE.Vector3(x, -y, z).applyMatrix4(plate.matrixWorld);

test("the lid drawing shows its inner face, as seen from inside the case", () => {
  const model = createModel(base, [], { showLid: true });
  model.updateMatrixWorld(true);
  const lid = part(model, (o) => o.userData.partId === "lid");
  // Seen from inside: from above the drawing appears mirrored.
  assert.ok(lid.matrixWorld.determinant() < 0);
  const near = (v, [x, z]) => Math.abs(v.x - x) < 1e-9 && Math.abs(v.z - z) < 1e-9;
  // Looking up from inside with the back at the top, the drawing reads as drawn:
  // its top-left corner is at the back right (seen from above), its bottom edge at the front.
  assert.ok(near(onPanel(lid, 0, 0), [base.width, -base.depth]));
  assert.ok(near(onPanel(lid, base.width, 0), [0, -base.depth]));
  assert.ok(near(onPanel(lid, 0, base.depth), [base.width, 0]));
  assert.ok(onPanel(lid, 0, 0, 1).y > onPanel(lid, 0, 0).y, "local +Z points up, out of the case");
  disposeModel(model);
});

test("a fully printed lid matches the lid drawing and faces outwards", () => {
  // An off-centre enclosure leaves two pockets that are not symmetric on the lid.
  const enclosure = {
    id: "oled",
    type: enclosureDefinition.id,
    panel: "lid",
    x: 40,
    y: 30,
    rotation: 0,
  };
  const p = { ...base, fullPrint: true, lid: true, cutouts: [enclosure] };
  const printed = createPrintedCase(p, wasm);
  const model = createModel(p, [], { showLid: true, printed });
  model.updateMatrixWorld(true);
  const mesh = part(model, (o) => o.userData.partId === "solid-lid"),
    anchor = part(model, (o) => o.userData.partId === "lid");
  const positions = mesh.geometry.attributes.position,
    index = mesh.geometry.index;
  // Outward-facing triangles enclose a positive volume.
  let volume = 0;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(positions, index.getX(i));
    b.fromBufferAttribute(positions, index.getX(i + 1));
    c.fromBufferAttribute(positions, index.getX(i + 2));
    volume += a.dot(b.cross(c)) / 6;
  }
  assert.ok(Math.abs(volume - printed.lid.volume) < 1e-3 * printed.lid.volume, `volume ${volume}`);
  // Each magnet pocket floor of the printed lid lies under its place in the drawing.
  const pockets = panels(p).find((q) => q.id === "lid").pockets;
  assert.equal(pockets.length, 2);
  for (const k of pockets) {
    const centre = onPanel(anchor, k.x, k.y);
    let ring = 0;
    for (let i = 0; i < positions.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(positions, i);
      if (Math.abs(Math.hypot(v.x - centre.x, v.z - centre.z) - k.r) < 1e-3) ring++;
    }
    assert.ok(ring > 16, `pocket at ${k.x}, ${k.y}`);
  }
  // The STL, which prints inner face up, shows the drawing as seen from that face.
  for (const lidSTL of [printed.lid, createPrintedPanels(p, wasm, ["lid"]).panels.lid])
    for (const k of pockets) {
      let ring = 0;
      for (let i = 0; i < lidSTL.positions.length; i += 3)
        if (
          Math.abs(
            Math.hypot(lidSTL.positions[i] - (base.width - k.x), lidSTL.positions[i + 1] - k.y) -
              k.r,
          ) < 1e-3
        )
          ring++;
      assert.ok(ring > 16, `STL pocket at ${base.width - k.x}, ${k.y}`);
    }
  disposeModel(model);
});

test("laser cut files show each panel from the face that gets engraved", async () => {
  const { svg, validate } = await import("../src/model/geometry.js");
  const { magnet6x2 } = await import("../src/model/inserts.js");
  const oled = (panel, mountSide) => ({
    id: "oled-" + panel + mountSide,
    type: enclosureDefinition.id,
    panel,
    x: 40,
    y: 30,
    rotation: 0,
    mountSide,
  });
  const text = {
    id: "t",
    type: "engrave-text",
    panel: "lid",
    x: 110,
    y: 80,
    rotation: 0,
    width: 30,
    height: 8,
    text: "senseBox",
  };
  const corners = { ...base, insert: magnet6x2.id };
  const exported = (cutouts, panel = "lid") => {
    const file = svg({ ...corners, cutouts }, panel);
    return {
      file,
      mirrored: /<g id="[a-z]+" transform="[^"]*scale\(-1 1\)"/.test(file),
      note: file.match(/<g id="[a-z]+"[^>]*><title>([^<]+)</)[1],
    };
  };
  // The lid drawing shows the inner face: corner and inside pockets go up as drawn.
  for (const cutouts of [[], [oled("lid", "inside")]]) {
    const { mirrored, note } = exported(cutouts);
    assert.equal(mirrored, false);
    assert.match(note, /Lay the sheet inner face up/);
  }
  // Outside pockets and engraved text belong on the outer face: mirrored, outer face up.
  for (const cutouts of [[oled("lid", "outside")], [text]]) {
    const { mirrored, note } = exported(cutouts);
    assert.equal(mirrored, true);
    assert.match(note, /Lay the sheet outer face up/);
  }
  // Text is flipped back so it reads correctly on the outer face.
  assert.match(exported([text]).file, /rotate\(0\)"><g transform="scale\(-1 1\)"><text/);
  // Walls are drawn from outside: an enclosure inside sends the inner face up.
  const wall = exported([oled("front", "inside")], "front");
  assert.equal(wall.mirrored, true);
  assert.match(wall.note, /Lay the sheet inner face up/);
  assert.equal(exported([oled("front", "outside")], "front").mirrored, false);
  // Engraving on both faces cannot be done in one pass; printed panels are exempt.
  const both = { ...corners, cutouts: [oled("lid", "inside"), text] };
  assert.ok(validate(both).some((e) => e.includes("engraving on both faces")));
  assert.ok(!validate({ ...both, printedPanels: true }).some((e) => e.includes("both faces")));
  assert.ok(
    !validate({ ...corners, cutouts: [oled("lid", "inside")] }).some((e) =>
      e.includes("both faces"),
    ),
  );
});

test("projects saved before the lid showed its inner face keep their real lid layout", async () => {
  const { parseProject, serializeProject } = await import("../src/project/project.js");
  const { defaultMaterial } = await import("../src/model/material.js");
  const oled = {
    id: "oled",
    type: enclosureDefinition.id,
    panel: "lid",
    x: 40,
    y: 30,
    rotation: 30,
    mountSide: "inside",
    width: 48,
    height: 30,
    clearance: 0,
  };
  const wall = { ...oled, id: "wall", panel: "front" };
  const { lidView, ...older } = { ...base, cutouts: [oled, wall] };
  assert.equal(lidView, "inside");
  const opened = parseProject(serializeProject("Old", older, defaultMaterial)).design;
  assert.equal(opened.lidView, "inside");
  // Mirrored left to right, rotation reversed; other panels are untouched.
  const lid = opened.cutouts.find((c) => c.id === "oled");
  assert.deepEqual([lid.x, lid.y, lid.rotation], [base.width - 40, 30, 330]);
  assert.deepEqual(
    opened.cutouts.find((c) => c.id === "wall"),
    wall,
  );
  // The pockets in the printed lid STL stay exactly where they were. Before,
  // the STL used the drawing as is, and an inside enclosure on the lid kept its
  // STL X; now the STL mirrors the drawing.
  const { panels } = await import("../src/model/geometry.js");
  const { placePoint } = await import("../src/model/polygons.js");
  const previous = enclosureDefinition.magnets.map((m) => placePoint(m, oled, oled.rotation));
  const now = panels(opened)
    .find((q) => q.id === "lid")
    .pockets.map((k) => [base.width - k.x, k.y]);
  assert.equal(now.length, 2);
  for (const [x, y] of previous)
    assert.ok(
      now.some(([a, b]) => Math.hypot(a - x, b - y) < 1e-6),
      `pocket ${x}, ${y}`,
    );
  // Saving and opening again does not mirror twice.
  const again = parseProject(serializeProject("New", opened, defaultMaterial)).design;
  assert.deepEqual(again.cutouts, opened.cutouts);
});
