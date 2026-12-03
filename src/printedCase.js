import { withManifolds } from "./manifoldScope.js";
import { circlePoints, rectPoints } from "./polygons.js";
import { placedHolders } from "./mcuHolder.js";
import { threadCutter } from "./threads.js";
import { selectedInsert } from "./inserts.js";
import { levelLedges } from "./levelSupports.js";
import { wallThickness } from "./thickness.js";
import { removableWalls } from "./mixedWalls.js";
import { createPrintedPanels } from "./printedPanels.js";
import { mountingBosses } from "./mountingBosses.js";
import { outsideFrame, outsideX } from "./panelFaces.js";
import { cornerDimensions, wallInterior } from "./corner.js";
import { panels, dividerSegments } from "./geometry.js";

// All manufacturing coordinates are millimetres: X/Y on the bed, Z upwards.
// Use solid booleans, never concatenated overlapping triangle shells.
export function createPrintedCase(p, wasm) {
  return withManifolds((keep) => buildPrintedCase(p, wasm, keep));
}

function buildPrintedCase(p, wasm, keep) {
  const { Manifold, CrossSection } = wasm;
  const cd = cornerDimensions(p),
    t = p.thickness,
    eps = 0.05;
  const section = (points) => keep(new CrossSection([points], "EvenOdd"));
  const extrude = (points, height) => keep(section(points).extrude(height));
  const move = (solid, xyz) => keep(solid.translate(xyz));
  const box = (size, xyz) => move(keep(Manifold.cube(size)), xyz);
  const rect = (x, y, w, h) => rectPoints({ x, y, w, h });
  const cutSolid = (cut, height) => extrude(cut.points, height);
  const removable = removableWalls(p);
  const all = panels({ ...p, kerf: 0 }),
    base = all.find((q) => q.id === "base");
  if (p.width <= 2 * cd.footprint || p.depth <= 2 * cd.footprint || p.height <= cd.endDepth + 1)
    throw new Error(
      "Increase the case dimensions to leave room for the printed walls and lid pockets.",
    );
  const left = wallInterior(p, "left"),
    right = wallInterior(p, "right"),
    front = wallInterior(p, "front"),
    back = wallInterior(p, "back");
  const outer = section(base.outline),
    inner = section(rect(left, front, p.width - left - right, p.depth - front - back));
  const wallOuter = section(base.coreOutline);
  const walls = move(keep(keep(wallOuter.subtract(inner)).extrude(p.height)), [0, 0, t]);
  const solids = [keep(outer.extrude(t)), walls];
  // Continuous corner posts replace the separate grooved corner pieces.
  for (const x of [0, p.width - cd.footprint])
    for (const y of [0, p.depth - cd.footprint])
      solids.push(box([cd.footprint, cd.footprint, p.height], [x, y, t]));
  for (const s of dividerSegments(p)) {
    // Remove end clearances and extend partial ends into their supporting divider.
    const start = s.start - (s.startWall ? 0 : p.divThickness / 2),
      end = s.end + (s.endWall ? 0 : p.divThickness / 2);
    if (!Number.isFinite(end - start) || end <= start)
      throw new Error("A divider has an invalid printed length.");
    solids.push(
      s.axis === "x"
        ? box([p.divThickness, end - start, p.divHeight], [s.at - p.divThickness / 2, start, t])
        : box([end - start, p.divThickness, p.divHeight], [start, s.at - p.divThickness / 2, t]),
    );
  }
  if (p.levels?.length) solids.push(...levelLedges(p, wasm, t).map(keep));
  let body = keep(Manifold.union(solids));
  // Clip corner posts to the same chamfered envelope as the base and lid.
  body = keep(body.intersect(keep(outer.extrude(t + p.height))));
  // Open the selected wall spans, leaving solid corner rails. A second cut
  // forms top-entry grooves matching the original panel coordinates.
  if (removable.length) {
    const gaps = [],
      clearance = p.cornerClearance || 0;
    for (const id of removable) {
      const alongX = id === "front" || id === "back",
        length = alongX ? p.width : p.depth;
      const transverse = alongX ? p.depth : p.width,
        far = id === "back" || id === "right";
      const windowStart = far ? transverse - cd.interior - eps : -eps;
      const grooveStart = (far ? transverse - cd.interior : cd.wallOffset) - clearance / 2;
      const window = alongX
        ? box(
            [length - 2 * cd.footprint, cd.interior + 2 * eps, p.height + eps],
            [cd.footprint, windowStart, t],
          )
        : box(
            [cd.interior + 2 * eps, length - 2 * cd.footprint, p.height + eps],
            [windowStart, cd.footprint, t],
          );
      const groove = alongX
        ? box(
            [length - 2 * cd.setback + clearance, wallThickness(p) + clearance, p.height + eps],
            [cd.setback - clearance / 2, grooveStart, t],
          )
        : box(
            [wallThickness(p) + clearance, length - 2 * cd.setback + clearance, p.height + eps],
            [grooveStart, cd.setback - clearance / 2, t],
          );
      gaps.push(window, groove);
    }
    body = keep(body.subtract(keep(Manifold.union(gaps))));
  }
  const bodyBosses = [],
    bossPockets = [],
    lidBosses = [],
    lidPockets = [],
    replaced = new Set();
  for (const q of all.filter((q) => !q.level && !removable.includes(q.id)))
    for (const boss of mountingBosses(p, q)) {
      if (
        !Number.isFinite(boss.height) ||
        boss.height < boss.depth + 1 ||
        !Number.isFinite(boss.flare) ||
        boss.flare < 0
      )
        throw new Error(
          "Insert bosses need at least 1 mm below the pocket and a non-negative base flare.",
        );
      replaced.add(boss.owner);
      const cone = keep(
        Manifold.cylinder(boss.height + eps, boss.radius + boss.flare, boss.radius, 64),
      );
      let pocket = move(
        boss.insert.printed
          ? keep(threadCutter(wasm, boss.insert, boss.depth + eps))
          : extrude(circlePoints(0, 0, boss.insert.d3 / 2), boss.depth + eps),
        [0, 0, boss.height - boss.depth + eps],
      );
      let origin, normal, u, v;
      if (q.id === "base" || q.id === "lid") {
        // The lid's drawing shows its inner face; the solid uses the outside view.
        origin = [outsideX(q, boss.x), boss.y, t - eps];
        u = [1, 0, 0];
        v = [0, 1, 0];
        normal = [0, 0, 1];
      } else {
        const short = q.axis === "x" || ["left", "right"].includes(q.id);
        u = short ? [0, 1, 0] : [1, 0, 0];
        v = [0, 0, -1];
        const side = ["back", "right"].includes(q.id) ? -1 : 1;
        normal = short ? [side, 0, 0] : [0, side, 0];
        if (q.id === "front")
          origin = [cd.setback + boss.x, wallInterior(p, q.id) - eps, t + p.height - boss.y];
        else if (q.id === "back")
          origin = [
            cd.setback + boss.x,
            p.depth - wallInterior(p, q.id) + eps,
            t + p.height - boss.y,
          ];
        else if (q.id === "left")
          origin = [wallInterior(p, q.id) - eps, cd.setback + boss.x, t + p.height - boss.y];
        else if (q.id === "right")
          origin = [
            p.width - wallInterior(p, q.id) + eps,
            cd.setback + boss.x,
            t + p.height - boss.y,
          ];
        else if (q.axis === "x")
          origin = [q.at + p.divThickness / 2 - eps, q.origin + boss.x, t + p.divHeight - boss.y];
        else
          origin = [q.origin + boss.x, q.at + p.divThickness / 2 - eps, t + p.divHeight - boss.y];
      }
      // Outside the case: start at the outer face and point away from the case.
      if (boss.outside) {
        normal = normal.map((n) => -n);
        if (q.id === "base" || q.id === "lid") origin[2] = eps;
        else if (q.id === "front") origin[1] = eps;
        else if (q.id === "back") origin[1] = p.depth - eps;
        else if (q.id === "left") origin[0] = eps;
        else if (q.id === "right") origin[0] = p.width - eps;
      }
      const determinant =
        u[0] * (v[1] * normal[2] - v[2] * normal[1]) +
        u[1] * (v[2] * normal[0] - v[0] * normal[2]) +
        u[2] * (v[0] * normal[1] - v[1] * normal[0]);
      if (boss.insert.printed && determinant < 0) pocket = keep(pocket.mirror([1, 0, 0]));
      const matrix = [...u, 0, ...v, 0, ...normal, 0, ...origin, 1];
      (q.id === "lid" ? lidBosses : bodyBosses).push(keep(cone.transform(matrix)));
      (q.id === "lid" ? lidPockets : bossPockets).push(keep(pocket.transform(matrix)));
    }
  bodyBosses.push(...placedHolders(p, wasm, t, keep));
  if (bodyBosses.length) body = keep(Manifold.union([body, ...bodyBosses]));
  const bodyCuts = [...bossPockets];
  for (const q of all.filter((q) => !q.level && q.id !== "lid" && !removable.includes(q.id)))
    for (const cut of q.customCuts.filter((c) => !replaced.has(c.owner))) {
      if (q.id === "base") {
        bodyCuts.push(move(cutSolid(cut, t + 2 * eps), [0, 0, -eps]));
        continue;
      }
      const short = q.axis === "x" || ["left", "right"].includes(q.id);
      const depth = q.axis ? p.divThickness : wallInterior(p, q.id);
      let origin;
      if (q.id === "front") origin = [cd.setback, -eps, t + p.height];
      else if (q.id === "back")
        origin = [cd.setback, p.depth - wallInterior(p, q.id) - eps, t + p.height];
      else if (q.id === "left") origin = [-eps, cd.setback, t + p.height];
      else if (q.id === "right")
        origin = [p.width - wallInterior(p, q.id) - eps, cd.setback, t + p.height];
      else if (q.axis === "x")
        origin = [q.at - p.divThickness / 2 - eps, q.origin, t + p.divHeight];
      else origin = [q.origin, q.at - p.divThickness / 2 - eps, t + p.divHeight];
      const shape = extrude(
        cut.points.map(([x, y]) => [x, -y]),
        depth + 2 * eps,
      );
      const [x, y, z] = origin;
      bodyCuts.push(
        keep(
          shape.transform(
            short
              ? [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x, y, z, 1]
              : [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, x, y, z, 1],
          ),
        ),
      );
    }
  // Blind magnet pockets on the fused base and walls, opening on either face.
  for (const q of all.filter(
    (q) => !q.level && !q.axis && q.id !== "lid" && !removable.includes(q.id),
  ))
    for (const c of q.pockets || []) {
      const cylinder = extrude(circlePoints(0, 0, c.r), c.depth + eps),
        outer = c.face === "outer";
      if (q.id === "base") {
        bodyCuts.push(move(cylinder, [c.x, c.y, outer ? -eps : t - c.depth]));
        continue;
      }
      // Panel X runs along the wall from the corner setback; panel Y runs down from the rim.
      // `start` is where the pocket begins across the wall; it extends towards +X / +Y.
      const along = cd.setback + c.x,
        z = t + p.height - c.y,
        wall = wallInterior(p, q.id),
        start = {
          front: outer ? -eps : wall - c.depth,
          back: outer ? p.depth - c.depth : p.depth - wall - eps,
          left: outer ? -eps : wall - c.depth,
          right: outer ? p.width - c.depth : p.width - wall - eps,
        }[q.id];
      bodyCuts.push(
        keep(
          cylinder.transform(
            ["left", "right"].includes(q.id)
              ? [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, start, along, z, 1]
              : [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, along, start, z, 1],
          ),
        ),
      );
    }
  if (p.lid)
    for (const x of [cd.screwInset, p.width - cd.screwInset])
      for (const y of [cd.screwInset, p.depth - cd.screwInset])
        bodyCuts.push(
          selectedInsert(p)?.printed
            ? move(keep(threadCutter(wasm, selectedInsert(p), cd.endDepth + eps)), [
                x,
                y,
                t + p.height - cd.endDepth,
              ])
            : move(extrude(circlePoints(x, y, cd.bore / 2), cd.endDepth + eps), [
                0,
                0,
                t + p.height - cd.endDepth,
              ]),
        );
  if (bodyCuts.length) body = keep(body.subtract(keep(Manifold.union(bodyCuts))));
  let lid = null;
  if (p.lid) {
    const q = outsideFrame(all.find((q) => q.id === "lid")),
      cuts = [
        ...q.customCuts
          .filter((c) => !replaced.has(c.owner))
          .map((c) => move(cutSolid(c, t + 2 * eps), [0, 0, -eps])),
        ...q.holes.map((c) =>
          move(extrude(circlePoints(c.x, c.y, c.r), t + 2 * eps), [0, 0, -eps]),
        ),
        ...lidPockets,
        // The lid prints with its inner face up.
        ...(q.pockets || []).map((c) =>
          move(extrude(circlePoints(c.x, c.y, c.r), c.depth + eps), [
            0,
            0,
            c.face === "inner" ? t - c.depth : -eps,
          ]),
        ),
      ];
    lid = keep(outer.extrude(t));
    if (lidBosses.length) lid = keep(Manifold.union([lid, ...lidBosses]));
    if (cuts.length) lid = keep(lid.subtract(keep(Manifold.union(cuts))));
  }
  const output = (solid, name) => {
    if (solid.status() !== "NoError" || solid.isEmpty())
      throw new Error(`${name} could not be generated as a watertight solid.`);
    const pieces = solid.decompose();
    pieces.forEach(keep);
    if (pieces.length !== 1)
      throw new Error(
        `${name} contains disconnected pieces. Move or resize cutouts so the printed part stays connected.`,
      );
    const mesh = solid.getMesh(),
      positions = new Float32Array(mesh.numVert * 3);
    for (let i = 0; i < mesh.numVert; i++)
      positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
    return { positions, indices: new Uint32Array(mesh.triVerts), volume: solid.volume() };
  };
  return {
    body: output(body, "Case body"),
    lid: lid ? output(lid, "Lid") : null,
    ...(p.mixedWalls || p.levels?.length
      ? createPrintedPanels(p, wasm, [...removable, ...all.filter((q) => q.level).map((q) => q.id)])
      : {}),
  };
}

export function printedSTL(mesh) {
  const count = mesh.indices.length / 3,
    buffer = new ArrayBuffer(84 + 50 * count),
    view = new DataView(buffer);
  view.setUint32(80, count, true);
  for (let i = 0; i < count; i++) {
    const vertices = [0, 1, 2].map((j) =>
      Array.from(
        mesh.positions.subarray(mesh.indices[i * 3 + j] * 3, mesh.indices[i * 3 + j] * 3 + 3),
      ),
    );
    const a = vertices[1].map((v, k) => v - vertices[0][k]),
      b = vertices[2].map((v, k) => v - vertices[0][k]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      length = Math.hypot(...n) || 1;
    n.forEach((v, k) => view.setFloat32(84 + i * 50 + k * 4, v / length, true));
    vertices.flat().forEach((v, k) => view.setFloat32(84 + i * 50 + 12 + k * 4, v, true));
  }
  return buffer;
}
