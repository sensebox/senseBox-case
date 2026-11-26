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
