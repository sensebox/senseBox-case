// Small polygon builders shared by 2D validation, SVG export and Manifold solids.

/** Regular polygon approximating a circle, starting at angle 0. */
export function circlePoints(x, y, r, segments = 64) {
  const step = Math.PI / (segments / 2);
  return Array.from({ length: segments }, (_, i) => [
    x + r * Math.cos(i * step),
    y + r * Math.sin(i * step),
  ]);
}

/** Corner points of an axis-aligned rectangle `{x, y, w, h}`. */
export function rectPoints({ x, y, w, h }) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Rotate a local offset by `degrees` and translate it to `origin`. */
export function placePoint([x, y], origin, degrees = 0) {
  const a = (degrees * Math.PI) / 180;
  return [
    origin.x + x * Math.cos(a) - y * Math.sin(a),
    origin.y + x * Math.sin(a) + y * Math.cos(a),
  ];
}

/** Shortest distance from point `p` to the segment from `a` to `b`. */
export function segmentDistance(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
    );
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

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
/** Extent of a list of `[x, y]` points as `{minX, minY, maxX, maxY}`. */
export function pointBounds(points) {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of points) {
    b.minX = Math.min(b.minX, x);
    b.minY = Math.min(b.minY, y);
    b.maxX = Math.max(b.maxX, x);
    b.maxY = Math.max(b.maxY, y);
  }
  return b;
}

/** Bounding box `{x, y, w, h}` of a panel's outline. */
export function outlineBounds(q) {
  const b = pointBounds(q.outline);
  return { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY };
}
