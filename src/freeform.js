// Cubic paths use normalized anchors and absolute control-point coordinates.
// Geometry is sampled only for manufacturing; nodes remain editable in projects.
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8;
const point = (n) => [n.x, n.y];
export const cornerNode = (x, y) => ({ x, y, in: [x, y], out: [x, y], smooth: false });
export function localNodes(s) {
  return s.nodes.map((n) => ({
    ...n,
    x: n.x * s.width,
    y: n.y * s.height,
    in: [n.in[0] * s.width, n.in[1] * s.height],
    out: [n.out[0] * s.width, n.out[1] * s.height],
  }));
}
export function worldToLocal(s, p) {
  const a = (-s.rotation * Math.PI) / 180,
    x = p.x - s.x,
    y = p.y - s.y;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}
function cubic(a, b, c, d, t) {
  const u = 1 - t;
  return a.map(
    (v, i) => u * u * u * v + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i],
  );
}
function extrema(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d,
    B = 2 * (a - 2 * b + c),
    C = b - a;
  if (Math.abs(A) < 1e-12) return Math.abs(B) > 1e-12 ? [-C / B] : [];
  const disc = B * B - 4 * A * C;
  return disc < 0 ? [] : [(-B + Math.sqrt(disc)) / (2 * A), (-B - Math.sqrt(disc)) / (2 * A)];
}
export function pathBounds(nodes) {
  const values = nodes.map(point);
  nodes.forEach((n, i) => {
    const next = nodes[(i + 1) % nodes.length],
      a = point(n),
      d = point(next);
    for (let axis = 0; axis < 2; axis++)
      for (const t of extrema(a[axis], n.out[axis], next.in[axis], d[axis]))
        if (t > 0 && t < 1) values.push(cubic(a, n.out, next.in, d, t));
  });
  return values.reduce(
    (b, [x, y]) => ({
      minX: Math.min(b.minX, x),
      minY: Math.min(b.minY, y),
      maxX: Math.max(b.maxX, x),
      maxY: Math.max(b.maxY, y),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}
export function pathShape(base, nodes) {
  if (nodes.length < 3 || nodes.length > 64) throw new Error("Use 3–64 points in a freeform path.");
  const b = pathBounds(nodes),
    width = b.maxX - b.minX,
    height = b.maxY - b.minY;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 0.1 ||
    height < 0.1 ||
    width > 1000 ||
    height > 1000
  )
    throw new Error("Path dimensions must be between 0.1 and 1000 mm.");
  const cx = (b.minX + b.maxX) / 2,
    cy = (b.minY + b.maxY) / 2,
    a = (base.rotation * Math.PI) / 180;
  const x = base.x + cx * Math.cos(a) - cy * Math.sin(a),
    y = base.y + cx * Math.sin(a) + cy * Math.cos(a);
  if (Math.abs(x) > 10000 || Math.abs(y) > 10000)
    throw new Error("This measurement would move the shape beyond the coordinate limits.");
  return {
    ...base,
    kind: "freeform",
    x,
    y,
    width,
    height,
    cornerRadius: undefined,
    nodes: nodes.map((n) => ({
      ...n,
      x: (n.x - cx) / width,
      y: (n.y - cy) / height,
      in: [(n.in[0] - cx) / width, (n.in[1] - cy) / height],
      out: [(n.out[0] - cx) / width, (n.out[1] - cy) / height],
    })),
  };
}
export function samplePath(nodes, tolerance = 0.005) {
  const points = [];
  function distance(p, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
      );
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function split(a, b, c, d, depth) {
    if (depth >= 12 || Math.max(distance(b, a, d), distance(c, a, d)) <= tolerance) {
      points.push(a);
      return;
    }
    const ab = mix(a, b, 0.5),
      bc = mix(b, c, 0.5),
      cd = mix(c, d, 0.5),
      abc = mix(ab, bc, 0.5),
      bcd = mix(bc, cd, 0.5),
      mid = mix(abc, bcd, 0.5);
    split(a, ab, abc, mid, depth + 1);
    split(mid, bcd, cd, d, depth + 1);
  }
  nodes.forEach((n, i) => {
    const next = nodes[(i + 1) % nodes.length];
    split(point(n), n.out, next.in, point(next), 0);
  });
  const clean = points.filter((p, i) => !i || !same(p, points[i - 1]));
  if (clean.length > 1 && same(clean[0], clean.at(-1))) clean.pop();
  return clean;
}
export function pathData(nodes, closed = true) {
  if (!nodes.length) return "";
  return (
    `M${nodes[0].x},${nodes[0].y}` +
    nodes
      .slice(0, closed ? nodes.length : nodes.length - 1)
      .map((n, i) => {
        const next = nodes[(i + 1) % nodes.length];
        return `C${n.out} ${next.in} ${next.x},${next.y}`;
      })
      .join("") +
    (closed ? "Z" : "")
  );
}
export function editPathPoint(s, index, part, p, snap = false) {
  const nodes = localNodes(s),
    n = nodes[index];
  if (!n) return s;
  const v = worldToLocal(s, p).map((x) => (snap ? Math.round(x) : x));
  if (part === "anchor") {
    const dx = v[0] - n.x,
      dy = v[1] - n.y;
    nodes[index] = {
      ...n,
      x: v[0],
      y: v[1],
      in: [n.in[0] + dx, n.in[1] + dy],
      out: [n.out[0] + dx, n.out[1] + dy],
    };
  } else {
    n[part] = v;
    if (n.smooth) n[part === "in" ? "out" : "in"] = [2 * n.x - v[0], 2 * n.y - v[1]];
  }
  return pathShape(s, nodes);
}
export function setPointMode(s, index, mode) {
  const nodes = localNodes(s),
    n = nodes[index];
  if (!n) return s;
  if (mode === "corner") nodes[index] = cornerNode(n.x, n.y);
  else if (mode === "independent") n.smooth = false;
  else {
    const prev = nodes[(index + nodes.length - 1) % nodes.length],
      next = nodes[(index + 1) % nodes.length],
      dx = next.x - prev.x,
      dy = next.y - prev.y,
      len = Math.hypot(dx, dy) || 1;
    const reach =
      Math.min(Math.hypot(n.x - prev.x, n.y - prev.y), Math.hypot(n.x - next.x, n.y - next.y)) / 3;
    n.in = [n.x - (dx / len) * reach, n.y - (dy / len) * reach];
    n.out = [n.x + (dx / len) * reach, n.y + (dy / len) * reach];
    n.smooth = true;
  }
  return pathShape(s, nodes);
}
export function insertPathPoint(s, index) {
  const nodes = localNodes(s),
    n = nodes[index],
    next = nodes[(index + 1) % nodes.length];
  const ab = mix(point(n), n.out, 0.5),
    bc = mix(n.out, next.in, 0.5),
    cd = mix(next.in, point(next), 0.5),
    abc = mix(ab, bc, 0.5),
    bcd = mix(bc, cd, 0.5),
    mid = mix(abc, bcd, 0.5);
  n.out = ab;
  next.in = cd;
  nodes.splice(index + 1, 0, { x: mid[0], y: mid[1], in: abc, out: bcd, smooth: true });
  return pathShape(s, nodes);
}
// Replace straight corners with tangent circular arcs, using short cubic spans.
export function roundedNodes(nodes, radius, only = null) {
  return nodes.flatMap((n, i) => {
    if (radius <= 0 || (only !== null && i !== only)) return [n];
    const prev = nodes[(i + nodes.length - 1) % nodes.length],
      next = nodes[(i + 1) % nodes.length];
    if (
      !same(n.in, point(n)) ||
      !same(n.out, point(n)) ||
      !same(prev.out, point(prev)) ||
      !same(next.in, point(next))
    )
      return [n];
    const l1 = Math.hypot(n.x - prev.x, n.y - prev.y),
      l2 = Math.hypot(next.x - n.x, next.y - n.y);
    if (l1 < 1e-8 || l2 < 1e-8) return [n];
    const u = [(n.x - prev.x) / l1, (n.y - prev.y) / l1],
      v = [(next.x - n.x) / l2, (next.y - n.y) / l2];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    if (Math.abs(turn) < 1e-6 || Math.abs(turn) > Math.PI - 1e-6) return [n];
    const tangent = Math.min(radius * Math.tan(Math.abs(turn) / 2), l1 * 0.5, l2 * 0.5),
      r = tangent / Math.tan(Math.abs(turn) / 2),
      sign = Math.sign(turn);
    const start = [n.x - u[0] * tangent, n.y - u[1] * tangent],
      centre = [start[0] - u[1] * sign * r, start[1] + u[0] * sign * r],
      angle = Math.atan2(start[1] - centre[1], start[0] - centre[0]);
    const count = Math.ceil(Math.abs(turn) / (Math.PI / 4)),
      result = [];
    for (let j = 0; j <= count; j++) {
      const a = angle + (turn * j) / count;
      result.push(cornerNode(centre[0] + r * Math.cos(a), centre[1] + r * Math.sin(a)));
    }
    for (let j = 0; j < count; j++) {
      const a = angle + (turn * j) / count,
        b = a + turn / count,
        k = (4 / 3) * Math.tan((b - a) / 4) * r;
      result[j].out = [result[j].x - k * Math.sin(a), result[j].y + k * Math.cos(a)];
      result[j + 1].in = [result[j + 1].x + k * Math.sin(b), result[j + 1].y - k * Math.cos(b)];
    }
    return result;
  });
}
export function primitiveNodes(s) {
  const w = s.width / 2,
    h = s.height / 2;
  if (["circle", "ellipse"].includes(s.kind)) {
    const count = 16,
      k = (4 / 3) * Math.tan(Math.PI / count / 2);
    return Array.from({ length: count }, (_, i) => {
      const a = (i * 2 * Math.PI) / count,
        x = w * Math.cos(a),
        y = h * Math.sin(a);
      return {
        x,
        y,
        in: [x + k * w * Math.sin(a), y - k * h * Math.cos(a)],
        out: [x - k * w * Math.sin(a), y + k * h * Math.cos(a)],
        smooth: true,
      };
    });
  }
  const corners = (
    s.kind === "triangle"
      ? [
          [0, -h],
          [w, h],
          [-w, h],
        ]
      : [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ]
  ).map(([x, y]) => cornerNode(x, y));
  return roundedNodes(corners, Math.min(s.cornerRadius || 0, w, h));
}
