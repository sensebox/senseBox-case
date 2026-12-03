import { withManifolds } from "./manifoldScope.js";
import { circlePoints, rectPoints } from "./polygons.js";
import { placedHolders } from "./mcuHolder.js";
import { threadCutter } from "./threads.js";
import { levelGridCells } from "./levelGrid.js";
import { panelThickness } from "./thickness.js";
import { panels } from "./geometry.js";
import { mountingBosses } from "./mountingBosses.js";
import { outsideFrame, outsideX } from "./panelFaces.js";

export function createPrintedPanels(p, wasm, selected = null) {
  return withManifolds((keep) => buildPanels(p, wasm, selected, keep));
}

function buildPanels(p, wasm, selected, keep) {
  const { Manifold, CrossSection } = wasm,
    eps = 0.05;
  const section = (points) => keep(new CrossSection([points], "EvenOdd"));
  const extrude = (points, h) => keep(section(points).extrude(h));
  const move = (solid, v) => keep(solid.translate(v));
  const result = { panels: {} };
  for (const drawn of panels({ ...p, kerf: 0 }).filter(
    (q) => (!q.level || q.printedLevel) && (!selected || selected.includes(q.id)),
  )) {
    // Solids are built in the outside view; the lid's drawing is mirrored into it.
    const q = outsideFrame(drawn);
    const thickness = panelThickness(p, q);
    let solid = extrude(q.outline, thickness);
    const bosses = mountingBosses(p, drawn).map((b) => ({ ...b, x: outsideX(drawn, b.x) })),
      replaced = new Set(bosses.map((b) => b.owner));
    const cuts = [
      ...q.holes.map((c) => circlePoints(c.x, c.y, c.r)),
      ...(p.mixedWalls ? [] : q.rects).map(rectPoints),
      ...q.customCuts.filter((c) => !replaced.has(c.owner)).map((c) => c.points),
    ].map((points) => move(extrude(points, thickness + 2 * eps), [0, 0, -eps]));
    // Blind magnet pockets. Panels print with their inner face up.
    for (const c of q.pockets || [])
      cuts.push(
        move(extrude(circlePoints(c.x, c.y, c.r), c.depth + eps), [
          0,
          0,
          c.face === "inner" ? thickness - c.depth : -eps,
        ]),
      );
    for (const points of levelGridCells(q, p, wasm, bosses))
      cuts.push(move(extrude(points, thickness + 2 * eps), [0, 0, -eps]));
    const additions = q.id === "base" ? placedHolders(p, wasm, thickness, keep) : [];
    for (const b of bosses) {
      if (b.height < b.depth + 1 || b.flare < 0)
        throw new Error("Insert bosses need at least 1 mm below their pocket.");
      // Build on the top (inner) face, then turn over for bosses outside the case.
      // A half turn about X keeps printed threads right-handed.
      const cone = keep(Manifold.cylinder(b.height + eps, b.radius + b.flare, b.radius, 64)),
        pocket = move(
          b.insert.printed
            ? keep(threadCutter(wasm, b.insert, b.depth + eps))
            : extrude(circlePoints(0, 0, b.insert.d3 / 2), b.depth + eps),
          [0, 0, b.height - b.depth + eps],
        );
      const place = (solid) =>
        b.outside
          ? move(keep(solid.rotate([180, 0, 0])), [b.x, b.y, eps])
          : move(solid, [b.x, b.y, thickness - eps]);
      additions.push(place(cone));
      cuts.push(place(pocket));
    }
    if (additions.length) solid = keep(Manifold.union([solid, ...additions]));
    if (cuts.length) solid = keep(solid.subtract(keep(Manifold.union(cuts))));
    const pieces = solid.decompose();
    pieces.forEach(keep);
    if (solid.status() !== "NoError" || solid.isEmpty() || pieces.length !== 1)
      throw new Error(
        `${q.name}: printed panel is not one connected solid. Adjust its cutouts or joints.`,
      );
    const mesh = solid.getMesh(),
      positions = new Float32Array(mesh.numVert * 3);
    for (let i = 0; i < mesh.numVert; i++)
      positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
    result.panels[q.id] = {
      name: q.name,
      positions,
      indices: new Uint32Array(mesh.triVerts),
      volume: solid.volume(),
    };
  }
  return result;
}
