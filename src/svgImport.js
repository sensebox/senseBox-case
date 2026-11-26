import { SVGLoader } from "three/addons/loaders/SVGLoader.js";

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
function millimetres(value) {
  const match = String(value || "")
    .trim()
    .match(/^([\d.+eE-]+)(mm|cm|in|pt|pc|px)?$/);
  if (!match) return null;
  return (
    Number(match[1]) *
    { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96 }[match[2] || "px"]
  );
}
export function importSVG(text) {
  if (text.length > 500000) throw new Error("SVG is too large (maximum 500 KB).");
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw new Error("SVG entity declarations are not supported.");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml"),
    root = doc.documentElement;
  if (root.localName !== "svg" || doc.getElementsByTagName("parsererror").length)
    throw new Error("Choose a valid SVG file.");
  const allowed = new Set([
    "svg",
    "g",
    "path",
    "rect",
    "circle",
    "ellipse",
    "polygon",
    "polyline",
    "title",
    "desc",
  ]);
  const attrs = new Set([
    "d",
    "points",
    "transform",
    "x",
    "y",
    "cx",
    "cy",
    "r",
    "rx",
    "ry",
    "width",
    "height",
    "viewBox",
    "preserveAspectRatio",
    "xmlns",
  ]);
  function clean(node) {
    // These subtrees contain editor state or document metadata, not cut geometry.
    // Drop them before inspecting their attributes or nested RDF/editor elements.
    if (
      ["namedview", "metadata", "title", "desc"].includes(node.localName) ||
      (node.localName === "defs" &&
        !Array.from(node.childNodes).some((child) => child.nodeType === 1))
    ) {
      node.parentNode.removeChild(node);
      return;
    }
    if (!allowed.has(node.localName))
      throw new Error(
        `SVG ${node.localName} elements are not supported. Convert text and strokes to closed paths and remove unused definitions.`,
      );
    for (const attr of Array.from(node.attributes)) {
      if (/^on/i.test(attr.name) || /href/i.test(attr.name) || /url\s*\(/i.test(attr.value))
        throw new Error("SVG scripts and external references are not supported.");
      if (!attrs.has(attr.name)) node.removeAttribute(attr.name);
    }
    for (const child of Array.from(node.childNodes)) if (child.nodeType === 1) clean(child);
  }
  clean(root);
  const viewBox = (root.getAttribute("viewBox") || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  let sx = 25.4 / 96,
    sy = sx;
  if (viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0) {
    sx = (millimetres(root.getAttribute("width")) ?? (viewBox[2] * 25.4) / 96) / viewBox[2];
    sy = (millimetres(root.getAttribute("height")) ?? (viewBox[3] * 25.4) / 96) / viewBox[3];
    if (root.getAttribute("preserveAspectRatio") !== "none") sx = sy = Math.min(sx, sy);
  }
  const parsed = new SVGLoader().parse(new XMLSerializer().serializeToString(root));
  const rings = [];
  for (const path of parsed.paths)
    for (const sub of path.subPaths) {
      const points = sub.getPoints(32);
      if (points.length < 3) continue;
      if (!sub.autoClose && points[0].distanceTo(points.at(-1)) > 1e-5)
        throw new Error(
          "Close all SVG paths before importing. Strokes must be converted to outlines.",
        );
      if (points[0].distanceTo(points.at(-1)) < 1e-5) points.pop();
      const ring = points
        .map((v) => [v.x * sx, v.y * sy])
        .filter((v, i, a) => i === 0 || Math.hypot(v[0] - a[i - 1][0], v[1] - a[i - 1][1]) > 1e-7);
      rings.push(ring);
    }
  const vertices = rings.flat();
  if (!vertices.length || vertices.length > 10000)
    throw new Error("SVG contains no usable outlines or is too complex.");
  const xs = vertices.map((v) => v[0]),
    ys = vertices.map((v) => v[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new Error("SVG dimensions are invalid.");
  const contours = rings.map((r) => r.map(([px, py]) => [(px - x) / width, (py - y) / height]));
  validateSVGContours(contours);
  return { type: "custom-svg", width, height, clearance: 0, contours };
}
