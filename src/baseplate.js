// Five outward-only control points per side keep the case footprint intact.
export const baseSides = ["front", "right", "back", "left"];
export function baseOutline(p, core) {
  const profiles = p.baseProfiles || {};
  const out = [];
  for (let i = 0; i < core.length; i++) {
    const a = core[i],
      b = core[(i + 1) % core.length];
    out.push(a);
    if (i % 2) continue;
    const side = baseSides[i / 2],
      extent = p["base" + side[0].toUpperCase() + side.slice(1)] || 0;
    if (!extent) continue;
    const values = profiles[side] || [1, 1, 1, 1, 1];
    const normals = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ],
      n = normals[i / 2];
    values.forEach((v, j) => {
      const t = (j + 1) / 6;
      out.push([
        a[0] + (b[0] - a[0]) * t + n[0] * extent * v,
        a[1] + (b[1] - a[1]) * t + n[1] * extent * v,
      ]);
    });
  }
  return out;
}
export function outlineBounds(q) {
  const xs = q.outline.map((v) => v[0]),
    ys = q.outline.map((v) => v[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
