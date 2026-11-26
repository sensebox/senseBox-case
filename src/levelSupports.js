import { printedThread, threadCutter } from "./threads.js";
import { inserts, selectedInsert } from "./inserts.js";
export const levelsAvailable = (p) => !p.laserOnly && !p.fullPrint;
export const activeLevels = (p) => (levelsAvailable(p) ? p.levels || [] : []);
import { cornerDimensions, transformCornerVertex } from "./corner.js";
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
    radius = insert ? (insert.printed ? insert.d1 : insert.d3) / 2 : 1.25,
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
export function meshData(solid, name) {
  if (solid.status() !== "NoError" || solid.isEmpty())
    throw new Error(`${name}: could not generate a printable solid.`);
  const pieces = solid.decompose(),
    connected = pieces.length === 1;
  pieces.forEach((piece) => piece.delete());
  if (!connected) throw new Error(`${name}: parts are disconnected.`);
  const mesh = solid.getMesh(),
    positions = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++)
    positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
  return { name, positions, indices: new Uint32Array(mesh.triVerts), volume: solid.volume() };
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
    map = new Map(),
    owned = [],
    keep = (o) => (owned.push(o), o);
  for (let i = 0; i < view.getUint32(80, true); i++)
    for (let j = 0; j < 3; j++) {
      const v = transformCornerVertex(
          p,
          Array.from({ length: 3 }, (_, k) =>
            view.getFloat32(84 + i * 50 + 12 + j * 12 + k * 4, true),
          ),
        ),
        key = v.map((x) => x.toFixed(5)).join(",");
      if (!map.has(key)) {
        map.set(key, verts.length / 3);
        verts.push(...v);
      }
      indices.push(map.get(key));
    }
  try {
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
  } finally {
    owned.reverse().forEach((o) => o.delete());
  }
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
