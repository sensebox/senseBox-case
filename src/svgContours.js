// Validation and analysis of normalised SVG cutout contours (no three.js dependency).
function inside(p, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      result = !result;
  }
  return result;
}
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const intersects = (a, b, c, d) =>
  cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
export function validateSVGContours(contours) {
  if (!Array.isArray(contours) || !contours.length || contours.length > 100)
    throw new Error("SVG must contain 1–100 closed outlines.");
  let total = 0;
  for (const ring of contours) {
    if (
      !Array.isArray(ring) ||
      ring.length < 3 ||
      ring.length > 2000 ||
      (total += ring.length) > 10000 ||
      ring.some(
        (v) =>
          !Array.isArray(v) ||
          v.length !== 2 ||
          v.some((n) => !Number.isFinite(n) || n < -0.00001 || n > 1.00001),
      )
    )
      throw new Error(
        "SVG geometry is invalid or too complex. Simplify its paths before importing.",
      );
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      area += a[0] * b[1] - a[1] * b[0];
      for (let j = i + 2; j < ring.length; j++) {
        if (i === 0 && j === ring.length - 1) continue;
        if (intersects(a, b, ring[j], ring[(j + 1) % ring.length]))
          throw new Error("Self-intersecting SVG paths are not supported.");
      }
    }
    if (Math.abs(area) < 1e-10) throw new Error("SVG outlines must enclose an area.");
  }
  for (let i = 0; i < contours.length; i++)
    for (let j = 0; j < i; j++) {
      const a = contours[i],
        b = contours[j];
      if (
        inside(a[0], b) ||
        inside(b[0], a) ||
        a.some((v, k) =>
          b.some((w, l) => intersects(v, a[(k + 1) % a.length], w, b[(l + 1) % b.length])),
        )
      )
        throw new Error(
          "Use separate, non-overlapping closed outlines. Nested islands are not supported.",
        );
    }
  return contours;
}
export function svgHoleCentres(c) {
  if (c.type !== "custom-svg" || c.svgEngrave || !c.contours?.length) return null;
  const centres = [];
  for (const ring of c.contours) {
    const points = ring.map(([x, y]) => [x * c.width, y * c.height]),
      xs = points.map((v) => v[0]),
      ys = points.map((v) => v[1]);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2,
      y = (Math.min(...ys) + Math.max(...ys)) / 2,
      r = (Math.max(...xs) - Math.min(...xs)) / 2;
    if (
      r <= 0 ||
      points.length < 12 ||
      points.some((v) => Math.abs(Math.hypot(v[0] - x, v[1] - y) - r) > r * 0.025)
    )
      return null;
    centres.push([x - c.width / 2, y - c.height / 2]);
  }
  return centres;
}
