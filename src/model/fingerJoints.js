// Shared tab stations guarantee matching wall tabs and base/lid slots.
export function fingerStations(length, p) {
  const t = p.thickness,
    start = 2 * t,
    end = length - 2 * t;
  const count = Math.max(3, Math.floor((end - start) / (p.fingerWidth || 10)) | 1);
  const pitch = (end - start) / count;
  return Array.from({ length: (count - 1) / 2 }, (_, i) => [
    start + (2 * i + 1) * pitch,
    start + (2 * i + 2) * pitch,
  ]);
}
export function fingerPanel(q, p) {
  const t = p.thickness,
    k = p.kerf,
    c = p.clearance;
  if (q.axis) return;
  q.holes = [];
  if (["base", "lid"].includes(q.id)) {
    for (const id of ["front", "back", "left", "right"]) {
      const horizontal = ["front", "back"].includes(id),
        length = (horizontal ? p.width : p.depth) - 2 * t;
      for (const [a, b] of fingerStations(length, p)) {
        q.rects.push(
          horizontal
            ? {
                x: t + a - c / 2,
                y: id === "front" ? t - c / 2 : p.depth - 2 * t - c / 2,
                w: b - a + c,
                h: t + c,
                r: 0,
              }
            : {
                x: id === "left" ? t - c / 2 : p.width - 2 * t - c / 2,
                y: t + a - c / 2,
                w: t + c,
                h: b - a + c,
                r: 0,
              },
        );
      }
    }
    return;
  }
  const long = ["front", "back"].includes(q.id),
    w = q.w,
    h = q.h;
  let n = Math.max(3, Math.floor(h / (p.fingerWidth || 10)) | 1),
    pitch = h / n;
  const inset = (i) => ((i % 2 === 0) === long ? 0 : t);
  const pts = [[inset(0), 0]];
  // Top and bottom tabs stop well short of the vertical corner joints.
  for (const [a, b] of fingerStations(w, p)) if (p.lid) pts.push([a, 0], [a, -t], [b, -t], [b, 0]);
  pts.push([w - inset(0), 0]);
  for (let i = 0; i < n; i++) {
    pts.push([w - inset(i), (i + 1) * pitch]);
    if (i < n - 1) pts.push([w - inset(i + 1), (i + 1) * pitch]);
  }
  for (const [a, b] of fingerStations(w, p).reverse())
    pts.push([b, h], [b, h + t], [a, h + t], [a, h]);
  pts.push([inset(n - 1), h]);
  for (let i = n - 1; i >= 0; i--) {
    pts.push([inset(i), i * pitch]);
    if (i > 0) pts.push([inset(i - 1), i * pitch]);
  }
  // Offset an orthogonal outline outward by half the laser kerf.
  q.outline = pts.filter((v, i) => i === 0 || v[0] !== pts[i - 1][0] || v[1] !== pts[i - 1][1]);
  if (q.outline.at(-1)[0] === q.outline[0][0] && q.outline.at(-1)[1] === q.outline[0][1])
    q.outline.pop();
  if (k)
    q.outline = q.outline.map((b, i, all) => {
      const a = all[(i + all.length - 1) % all.length],
        d = all[(i + 1) % all.length];
      const normal = (v, u) => {
        const l = Math.hypot(u[0] - v[0], u[1] - v[1]);
        return [(u[1] - v[1]) / l, -(u[0] - v[0]) / l];
      };
      const n1 = normal(a, b),
        n2 = normal(b, d),
        den = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      return [b[0] + ((n1[0] + n2[0]) * k) / 2 / den, b[1] + ((n1[1] + n2[1]) * k) / 2 / den];
    });
}
