import { levelThickness, cornerDimensions, transformCornerVertex } from "./dimensions.js";
import { withManifolds, readVertex, triangleCount, solidMesh } from "../print/meshes.js";
import { printedThread, threadCutter } from "./threads.js";
import { inserts, pocketDiameter, selectedInsert } from "./inserts.js";
import { bossSettings } from "../cutouts/mountingBosses.js";

function offsetOutline(points, kerf) {
  if (!kerf) return points;
  return points.map((b, i) => {
    const a = points[(i + points.length - 1) % points.length],
      c = points[(i + 1) % points.length];
    const normal = (v, u) => {
      const len = Math.hypot(u[0] - v[0], u[1] - v[1]);
      return [(u[1] - v[1]) / len, -(u[0] - v[0]) / len];
    };
    const n = normal(a, b),
      m = normal(b, c),
      den = 1 + n[0] * m[0] + n[1] * m[1];
    return [b[0] + ((n[0] + m[0]) * kerf) / 2 / den, b[1] + ((n[1] + m[1]) * kerf) / 2 / den];
  });
}
export function levelPanels(p) {
  const cd = cornerDimensions(p),
    gap = Math.max(0.2, p.clearance),
    end = cd.footprint + gap,
    arm = 6.5 * cd.scale + cd.delta + gap,
    elbow = 8 * cd.scale + cd.delta + (Math.SQRT2 - 1) * gap;
  const wall = cd.interior + gap;
  // Trace the actual inner arms and diagonal of the reference corner, offset
  // by the assembly clearance; mirror the same profile to all four corners.
  const corner = [
    [end, wall],
    [end, arm],
    [elbow, arm],
    [arm, elbow],
    [arm, end],
    [wall, end],
  ];
  const outline = [
    ...corner.slice().reverse(),
    ...corner.map(([x, y]) => [p.width - x, y]),
    ...corner
      .slice()
      .reverse()
      .map(([x, y]) => [p.width - x, p.depth - y]),
    ...corner.map(([x, y]) => [x, p.depth - y]),
  ];
  return activeLevels(p).map((level, i) => ({
    id: "level-" + level.id,
    name: level.name || `Level ${i + 1}`,
    level: true,
    printThickness: level.thickness,
    grid: level.grid || "solid",
    cellSize: level.cellSize ?? 10,
    ribWidth: level.ribWidth ?? 2,
    printedLevel: level.fabrication === "printed",
    elevation: level.height,
    w: p.width,
    h: p.depth,
    levelHoles: supportHoles(p),
    levelOutline: offsetOutline(outline, level.fabrication === "printed" ? 0 : p.kerf),
  }));
}
export function validateLevels(p, segments) {
  const levels = activeLevels(p),
    errors = [],
    d = supportDimensions(p);
  if (!levels.length) return errors;
  if (p.laserOnly)
    errors.push(
      "Corner-mounted levels need printed corners. Choose a fabrication method with printed parts or remove the levels.",
    );
  if (p.width <= 2 * d.edge + 2 || p.depth <= 2 * d.edge + 2)
    errors.push("Increase case width or depth to fit the corner ledges.");
  for (const l of levels) {
    if (
      l.fabrication === "printed" &&
      (!Number.isFinite(levelThickness(p, l)) ||
        levelThickness(p, l) < 0.8 ||
        levelThickness(p, l) > 20 ||
        !["solid", "square", "honeycomb"].includes(l.grid || "solid") ||
        (l.cellSize ?? 10) < 6 ||
        (l.cellSize ?? 10) > 50 ||
        (l.ribWidth ?? 2) < 1 ||
        (l.ribWidth ?? 2) > 8)
    )
      errors.push(`${l.name}: use thickness 0.8–20 mm, cells 6–50 mm and ribs 1–8 mm.`);
    if (
      !Number.isFinite(l.height) ||
      l.height < d.height + 1 ||
      l.height + levelThickness(p, l) + 1 > p.height
    )
      errors.push(
        `${l.name}: leave at least ${(d.height + 1).toFixed(1)} mm below the level for its 45° ledge and 1 mm above it below the lid.`,
      );
    if (segments.length && p.divHeight >= l.height - 1)
      errors.push(
        `${l.name}: lower the vertical dividers below this level, leaving 1 mm clearance.`,
      );
  }
  const ordered = levels.slice().sort((a, b) => a.height - b.height),
    heights = ordered.map((l) => l.height);
  for (let i = 1; i < heights.length; i++)
    if (heights[i] - heights[i - 1] < levelThickness(p, ordered[i - 1]) + d.height + 1)
      errors.push(
        `Levels need at least ${(d.height + 1).toFixed(1)} mm between plates for their 45° ledges.`,
      );
  for (const l of levels)
    if (p.divHeight > l.height - d.height)
      for (const segment of segments)
        for (let i = 0; i < 4; i++) {
          const x = i % 2 ? p.width - d.edge : d.inner,
            y = i > 1 ? p.depth - d.edge : d.inner,
            size = d.edge - d.inner;
          const sx = segment.axis === "x" ? segment.at - p.divThickness / 2 : segment.start,
            sy = segment.axis === "x" ? segment.start : segment.at - p.divThickness / 2;
          const sw = segment.axis === "x" ? p.divThickness : segment.end - segment.start,
            sh = segment.axis === "x" ? segment.end - segment.start : p.divThickness;
          if (sx < x + size + 1 && sx + sw > x - 1 && sy < y + size + 1 && sy + sh > y - 1)
            errors.push(
              "A divider overlaps a corner ledge. Lower it or move it away from the corners.",
            );
        }
  return [...new Set(errors)];
}

// ---- Corner ledges that carry the levels ----

export const levelsAvailable = (p) => !p.laserOnly && !p.fullPrint;
export const activeLevels = (p) => (levelsAvailable(p) ? p.levels || [] : []);
export function supportDimensions(p) {
  const cd = cornerDimensions(p),
    root = 6.5 * cd.scale + cd.delta,
    insert =
      inserts.find((i) => i.id === p.levelInsert) ||
      printedThread(
        p.levelInsert,
        p.levelScrewLength ?? 10,
        activeLevels(p).length
          ? Math.min(
              ...activeLevels(p).map((l) =>
                l.fabrication === "printed" ? (l.thickness ?? p.thickness) : p.thickness,
              ),
            )
          : p.thickness,
        p.threadTolerance ?? 0.15,
      );
  const depth = insert ? insert.length + 1 : 2,
    radius = insert ? pocketDiameter(insert) / 2 : 1.25,
    wall = insert ? insert.wall : 1.25,
    hole = Math.max(cd.footprint + 2.5, root + radius + wall + 1),
    edge = Math.max(cd.footprint + 5, hole + radius + wall),
    plate = depth + 1;
  return {
    inner: Math.max(cd.interior + 0.1, root - 1),
    root,
    edge,
    hole,
    plate,
    depth,
    radius,
    insert,
    height: (edge - root) / Math.SQRT2 + plate,
  };
}
export function supportHoles(p) {
  const d = supportDimensions(p);
  return [0, 1, 2, 3].map((i) => ({
    x: i % 2 ? p.width - d.hole : d.hole,
    y: i > 1 ? p.depth - d.hole : d.hole,
    r: d.insert ? (d.insert.thread + (p.screwClearance ?? 0.3)) / 2 : 1.6,
  }));
}
function meshData(solid, name) {
  return {
    name,
    ...solidMesh(solid, {
      invalid: `${name}: could not generate a printable solid.`,
      disconnected: `${name}: parts are disconnected.`,
    }),
  };
}
// The corner prints lengthwise, outer corner down. The ramp rise is its
// inward run / sqrt(2), accounting for the 45-degree bed orientation.
export function levelLedges(p, wasm, offset = 0, allCorners = true) {
  const d = supportDimensions(p),
    result = [];
  for (const l of activeLevels(p)) {
    const points = [
      [d.inner, d.inner],
      [d.root, d.inner],
      [d.root, d.root],
      [d.inner, d.root],
    ];
    const section = new wasm.CrossSection([points]);
    // Scale about the inner anchor, keeping the two outside faces vertical.
    const local = section.translate([-d.inner, -d.inner]);
    const ratio = (d.edge - d.inner) / (d.root - d.inner);
    const taper = local.extrude(d.height - d.plate, 0, 0, [ratio, ratio]);
    const ramp = taper.translate([d.inner, d.inner, offset + l.height - d.height]);
    const capRaw = wasm.Manifold.cube([d.edge - d.inner, d.edge - d.inner, d.plate]);
    const cap = capRaw.translate([d.inner, d.inner, offset + l.height - d.plate]);
    const combined = wasm.Manifold.union([ramp, cap]);
    const holeRaw = d.insert?.printed
        ? threadCutter(wasm, d.insert, d.depth + 0.1)
        : wasm.Manifold.cylinder(d.depth + 0.1, d.radius, d.radius, 64),
      hole = holeRaw.translate([d.hole, d.hole, offset + l.height - d.depth]);
    const ledge = combined.subtract(hole);
    for (let i = 0; i < (allCorners ? 4 : 1); i++)
      result.push(
        ledge.transform([
          i % 2 ? -1 : 1,
          0,
          0,
          0,
          0,
          i > 1 ? -1 : 1,
          0,
          0,
          0,
          0,
          1,
          0,
          i % 2 ? p.width : 0,
          i > 1 ? p.depth : 0,
          0,
          1,
        ]),
      );
    [section, local, taper, ramp, capRaw, cap, combined, holeRaw, hole, ledge].forEach((o) =>
      o.delete(),
    );
  }
  return result;
}
export function createLevelCorner(p, wasm, bytes) {
  const { Manifold, Mesh } = wasm,
    view = new DataView(bytes),
    verts = [],
    indices = [],
    map = new Map();
  for (let i = 0; i < triangleCount(view); i++)
    for (let j = 0; j < 3; j++) {
      const v = transformCornerVertex(p, readVertex(view, i, j)),
        key = v.map((x) => x.toFixed(5)).join(",");
      if (!map.has(key)) {
        map.set(key, verts.length / 3);
        verts.push(...v);
      }
      indices.push(map.get(key));
    }
  return withManifolds((keep) => {
    const original = keep(
      new Manifold(
        new Mesh({
          numProp: 3,
          vertProperties: new Float32Array(verts),
          triVerts: new Uint32Array(indices),
        }),
      ),
    );
    const ledges = levelLedges(p, wasm, 0, false).map(keep);
    const cd = cornerDimensions(p),
      cuts = [];
    // Preserve both original insert pockets where a ledge overlaps.
    for (const top of [false, true]) {
      const spec = selectedInsert(p);
      if (spec?.printed) {
        const cutter = keep(threadCutter(wasm, spec, cd.endDepth + 0.1));
        cuts.push(
          top
            ? keep(cutter.translate([cd.screwInset, cd.screwInset, p.height - cd.endDepth]))
            : keep(
                keep(cutter.rotate([180, 0, 0])).translate([
                  cd.screwInset,
                  cd.screwInset,
                  cd.endDepth,
                ]),
              ),
        );
      } else
        cuts.push(
          keep(
            keep(Manifold.cylinder(cd.endDepth + 0.1, cd.bore / 2, cd.bore / 2, 64)).translate([
              cd.screwInset,
              cd.screwInset,
              top ? p.height - cd.endDepth : -0.1,
            ]),
          ),
        );
    }
    const solid = keep(
      keep(Manifold.union([original, ...ledges])).subtract(keep(Manifold.union(cuts))),
    );
    return meshData(
      solid,
      activeLevels(p).length ? "Corner with 45° level ledges" : "Corner with printed threads",
    );
  });
}

export function cornerPrintOrientation(data) {
  const positions = data.positions.slice();
  let minY = Infinity,
    minZ = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2];
    positions[i] = z;
    positions[i + 1] = (x - y) / Math.SQRT2;
    positions[i + 2] = (x + y) / Math.SQRT2;
    minY = Math.min(minY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]);
  }
  for (let i = 0; i < positions.length; i += 3) {
    positions[i + 1] -= minY;
    positions[i + 2] -= minZ;
  }
  return { ...data, positions };
}

// ---- Fitting levels around printed mounting bosses ----

export function levelBossHeight(p, level) {
  if (level.fabrication !== "printed") return 0;
  return Math.max(
    0,
    ...(p.cutouts || [])
      .filter((c) => c.panel === "level-" + level.id)
      .map((c) => bossSettings(c)?.height || 0),
  );
}
// Preserve existing heights where possible; raise later plates and the lid only
// when needed, maintaining space for both mounts and integrated corner ledges.
export function fitLevelMounts(p) {
  const ordered = activeLevels(p)
      .slice()
      .sort((a, b) => a.height - b.height),
    updates = new Map(),
    ledge = supportDimensions(p).height;
  let next = 0,
    height = p.height;
  for (const level of ordered) {
    const at = Math.max(level.height, next),
      thickness = levelThickness(p, level),
      boss = levelBossHeight(p, level);
    updates.set(level.id, at);
    next = Math.ceil((at + thickness + Math.max(ledge, boss) + 1) * 10) / 10;
    height = Math.max(height, at + thickness + (p.lid ? boss : 0) + 1);
  }
  return {
    ...p,
    height: Math.ceil(height * 10) / 10,
    levels: (p.levels || []).map((l) => ({ ...l, height: updates.get(l.id) ?? l.height })),
  };
}
