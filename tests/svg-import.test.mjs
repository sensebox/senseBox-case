import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { importSVG } from "../src/cutouts/svgImport.js";
import { defaults, panels, validate, svg } from "../src/model/geometry.js";
import { placedCuts, engravingMarkup } from "../src/cutouts/cutouts.js";
import { supportsBosses, mountingBosses } from "../src/cutouts/mountingBosses.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { defaultMaterial } from "../src/model/material.js";
globalThis.DOMParser = DOMParser;
globalThis.XMLSerializer = XMLSerializer;
const wrap = (content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="30mm" viewBox="0 0 40 30">${content}</svg>`;

test("SVG units, transforms, closed paths and dimensions become numeric contours", () => {
  const imported = importSVG(wrap('<g transform="translate(2 3)"><path d="M0 0h20v10h-20z"/></g>'));
  assert.equal(imported.width, 20);
  assert.equal(imported.height, 10);
  assert.equal(imported.contours[0].length, 4);
  const pixels = importSVG(
    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="96" height="48"/></svg>',
  );
  assert.ok(Math.abs(pixels.width - 25.4) < 1e-8);
  const curve = importSVG(wrap('<path d="M2 2C2 20 20 20 20 2Z"/>'));
  assert.ok(curve.contours[0].length > 20);
});

test("unsafe, open, nested and malformed geometry is rejected", () => {
  for (const source of [
    "<script>alert(1)</script>",
    '<image href="https://example.com/x"/>',
    '<rect width="10" height="10" onclick="bad()"/>',
    '<path d="M0 0L10 10"/>',
    '<path d="M0 0L10 10L0 10L10 0Z"/>',
    '<rect width="20" height="20"/><circle cx="10" cy="10" r="2"/>',
    "<text>Hi</text>",
  ])
    assert.throws(() => importSVG(wrap(source)), source);
  assert.throws(() =>
    importSVG('<!DOCTYPE svg [<!ENTITY x "test">]>' + wrap('<rect width="10" height="10"/>')),
  );
});

test("imported cutouts rotate, resize, compensate kerf, engrave and survive project round trips", () => {
  const c = {
    ...importSVG(wrap('<rect width="20" height="10"/>')),
    id: "svg",
    name: "outlet.svg",
    panel: "front",
    x: 40,
    y: 25,
    rotation: 90,
  };
  const p = { ...defaults, width: 200, depth: 150, nx: 0, cutouts: [c] };
  assert.deepEqual(validate(p), []);
  const cuts = placedCuts(c, 0.2);
  assert.equal(cuts.length, 1);
  const xs = cuts[0].points.map((v) => v[0]);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 9.8) < 1e-8);
  assert.ok(svg(p, "front").includes("rotate(90)"));
  const restored = parseProject(serializeProject("Imported", p, defaultMaterial));
  assert.deepEqual(restored.design.cutouts, [c]);
  const engraved = { ...p, cutouts: [{ ...c, svgEngrave: true }] };
  assert.equal(panels(engraved).find((q) => q.id === "front").customCuts.length, 0);
  assert.match(engravingMarkup({ id: "front" }, engraved), /<path/);
  const bad = JSON.parse(serializeProject("Bad", p, defaultMaterial));
  bad.design.cutouts[0].contours = [
    [
      [0, 0],
      [1, 0],
      ["script", 1],
    ],
  ];
  assert.throws(() => parseProject(JSON.stringify(bad)));
});

test("imported circular patterns support inserts and follow resizing", () => {
  const c = {
    ...importSVG(wrap('<circle cx="5" cy="5" r="1.5"/><circle cx="25" cy="5" r="1.5"/>')),
    id: "holes",
    panel: "front",
    x: 50,
    y: 25,
    rotation: 90,
    mountInsert: "m3",
  };
  assert.ok(supportsBosses(c));
  assert.ok(!supportsBosses({ ...c, height: c.height * 2 }));
  const bosses = mountingBosses(
    { ...defaults, printedPanels: true, cutouts: [c] },
    { id: "front" },
  );
  assert.equal(bosses.length, 2);
  assert.ok(Math.abs(bosses[0].x - bosses[1].x) < 1e-8);
  assert.ok(Math.abs(Math.abs(bosses[0].y - bosses[1].y) - 20) < 1e-8);
});

test("Inkscape namedview, RDF metadata and empty definitions do not alter cutouts", () => {
  const plain = wrap('<rect x="2" y="3" width="20" height="10"/>');
  const inkscape = plain.replace(
    "<rect",
    `<sodipodi:namedview xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:zoom="3"><inkscape:page x="0" y="0" width="40" height="30"/></sodipodi:namedview><metadata xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:RDF><rdf:Description rdf:about=""/></rdf:RDF></metadata><defs id="defs1"/><rect`,
  );
  assert.deepEqual(importSVG(inkscape), importSVG(plain));
  assert.throws(() => importSVG(wrap('<script>alert(1)</script><rect width="20" height="10"/>')));
  assert.throws(() =>
    importSVG(wrap('<clipPath id="clip"><rect width="10" height="10"/></clipPath>')),
  );
});
