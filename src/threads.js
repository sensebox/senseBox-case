// ISO metric coarse pitches, Bossard metric ISO thread tables.
export const metricScrews = [
  [2, 0.4],
  [2.5, 0.45],
  [3, 0.5],
  [4, 0.7],
  [5, 0.8],
  [6, 1],
  [8, 1.25],
  [10, 1.5],
].map(([diameter, pitch]) => ({ id: "m" + diameter, name: "M" + diameter, diameter, pitch }));
export const screwLengths = [4, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40];
export function printedThread(id, length = 8, clamped = 2, tolerance = 0.15) {
  const screw = metricScrews.find((s) => "thread:" + s.id === id);
  if (!screw) return null;
  const depth = Math.max(2, length - clamped + 0.5),
    minor = screw.diameter - 1.082532 * screw.pitch + 2 * tolerance;
  return {
    id,
    name: "Printed " + screw.name,
    thread: screw.diameter,
    pitch: screw.pitch,
    d1: screw.diameter + 2 * tolerance,
    d3: minor,
    length: depth - 1,
    wall: 2,
    printed: true,
    depth,
    tolerance,
    screwLength: length,
    clamped,
  };
}
// Closed swept 60-degree helical cutter joined to the minor-diameter bore.
// The bottom is clipped at Z=0 so blind pockets retain their specified floor.
export function threadCutter(wasm, spec, depth = spec.depth) {
  const { Manifold, Mesh } = wasm,
    P = spec.pitch,
    r = spec.d3 / 2,
    R = spec.d1 / 2,
    turns = (depth + 2 * P) / P,
    steps = Math.ceil(turns * 48),
    verts = [],
    indices = [];
  const half = (R - r) / Math.sqrt(3),
    profile = [
      [r - 0.02, -half - P / 16],
      [R, -P / 16],
      [R, P / 16],
      [r - 0.02, half + P / 16],
    ];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * turns * Math.PI * 2,
      z = -P + (i / steps) * (depth + 2 * P);
    for (const [radius, dz] of profile)
      verts.push(radius * Math.cos(angle), radius * Math.sin(angle), z + dz);
  }
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < 4; j++) {
      const a = i * 4 + j,
        b = i * 4 + ((j + 1) % 4),
        c = (i + 1) * 4 + ((j + 1) % 4),
        d = (i + 1) * 4 + j;
      indices.push(a, b, c, a, c, d);
    }
  indices.push(0, 2, 1, 0, 3, 2);
  const end = steps * 4;
  indices.push(end, end + 1, end + 2, end, end + 2, end + 3);
  for (let i = 0; i < indices.length; i += 3)
    [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  const owned = [],
    keep = (o) => (owned.push(o), o);
  try {
    const helix = keep(
      new Manifold(
        new Mesh({
          numProp: 3,
          vertProperties: new Float32Array(verts),
          triVerts: new Uint32Array(indices),
        }),
      ),
    );
    const bore = keep(Manifold.cylinder(depth, r, r, 64)),
      clip = keep(
        keep(Manifold.cube([2 * R + 2, 2 * R + 2, depth])).translate([-R - 1, -R - 1, 0]),
      );
    const cut = keep(helix.intersect(clip));
    const result = Manifold.union([bore, cut]);
    if (result.status() !== "NoError") {
      result.delete();
      throw new Error("Could not generate printed thread.");
    }
    return result;
  } finally {
    owned.reverse().forEach((o) => o.delete());
  }
}
