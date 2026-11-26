import { withManifolds } from "./manifoldScope.js";
import { circlePoints, rectPoints } from "./polygons.js";
import { placedHolders } from "./mcuHolder.js";
import { threadCutter } from "./threads.js";
import { levelGridCells } from "./levelGrid.js";
import { panelThickness } from "./thickness.js";
import { panels } from "./geometry.js";
import { mountingBosses } from "./mountingBosses.js";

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
  for (const q of panels({ ...p, kerf: 0 }).filter(
    (q) => (!q.level || q.printedLevel) && (!selected || selected.includes(q.id)),
  )) {
    const thickness = panelThickness(p, q);
    let solid = extrude(q.outline, thickness);
    const bosses = mountingBosses(p, q),
      replaced = new Set(bosses.map((b) => b.owner));
    const cuts = [
      ...q.holes.map((c) => circlePoints(c.x, c.y, c.r)),
      ...(p.mixedWalls ? [] : q.rects).map(rectPoints),
      ...q.customCuts.filter((c) => !replaced.has(c.owner)).map((c) => c.points),
    ].map((points) => move(extrude(points, thickness + 2 * eps), [0, 0, -eps]));
    for (const points of levelGridCells(q, p, wasm, bosses))
      cuts.push(move(extrude(points, thickness + 2 * eps), [0, 0, -eps]));
    const additions = q.id === "base" ? placedHolders(p, wasm, thickness, keep) : [];
    for (const b of bosses) {
      if (b.height < b.depth + 1 || b.flare < 0)
        throw new Error("Insert bosses need at least 1 mm below their pocket.");
      additions.push(
        move(keep(Manifold.cylinder(b.height + eps, b.radius + b.flare, b.radius, 64)), [
          b.x,
          b.y,
          thickness - eps,
        ]),
      );
      cuts.push(
        b.insert.printed
          ? move(keep(threadCutter(wasm, b.insert, b.depth + eps)), [
              b.x,
              b.y,
              thickness + b.height - b.depth,
            ])
          : move(extrude(circlePoints(b.x, b.y, b.insert.d3 / 2), b.depth + eps), [
              0,
              0,
              thickness + b.height - b.depth,
            ]),
      );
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
