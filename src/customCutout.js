import { localNodes, samplePath, primitiveNodes, pathBounds } from "./freeform.js";
import { validateSVGContours } from "./svgImport.js";

export const shapeTypes = ["rectangle", "square", "circle", "ellipse", "triangle", "freeform"];
export function validateCustomShapes(shapes) {
  if (!Array.isArray(shapes) || !shapes.length || shapes.length > 50)
    throw new Error("Use 1–50 shapes in a custom cutout.");
  const ids = new Set();
  return shapes.map((s) => {
    if (
      !s ||
      !shapeTypes.includes(s.kind) ||
      typeof s.id !== "string" ||
      s.id.length > 200 ||
      ids.has(s.id)
    )
      throw new Error("Invalid custom cutout shape.");
    ids.add(s.id);
    for (const key of ["x", "y", "width", "height", "rotation"])
      if (!Number.isFinite(s[key]) || Math.abs(s[key]) > 10000)
        throw new Error("Invalid custom cutout measurements.");
    if (
      s.width < 0.1 ||
      s.width > 1000 ||
      s.height < 0.1 ||
      s.height > 1000 ||
      (["square", "circle"].includes(s.kind) && s.width !== s.height)
    )
      throw new Error("Invalid custom cutout dimensions.");
    const clean = Object.fromEntries(
      ["id", "kind", "x", "y", "width", "height", "rotation"].map((key) => [key, s[key]]),
    );
    if (s.cornerRadius !== undefined) {
      if (!Number.isFinite(s.cornerRadius) || s.cornerRadius < 0 || s.cornerRadius > 500)
        throw new Error("Invalid corner radius.");
      clean.cornerRadius = s.cornerRadius;
    }
    if (s.kind === "freeform") {
      if (!Array.isArray(s.nodes) || s.nodes.length < 3 || s.nodes.length > 64)
        throw new Error("Use 3–64 points in a freeform path.");
      const valid = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 100;
      clean.nodes = s.nodes.map((n) => {
        if (
          !n ||
          !valid(n.x) ||
          !valid(n.y) ||
          typeof n.smooth !== "boolean" ||
          !["in", "out"].every((k) => Array.isArray(n[k]) && n[k].length === 2 && n[k].every(valid))
        )
          throw new Error("Invalid Bézier path.");
        return { x: n.x, y: n.y, in: [...n.in], out: [...n.out], smooth: n.smooth };
      });
      const b = pathBounds(clean.nodes);
      if (
        Math.abs(b.minX + 0.5) > 1e-6 ||
        Math.abs(b.maxX - 0.5) > 1e-6 ||
        Math.abs(b.minY + 0.5) > 1e-6 ||
        Math.abs(b.maxY - 0.5) > 1e-6
      )
        throw new Error("Invalid Bézier path bounds.");
    }
    return clean;
  });
}
export function shapePoints(s) {
  const w = s.width / 2,
    h = s.height / 2,
    a = (s.rotation * Math.PI) / 180;
  let points;
  if (s.kind === "freeform") points = samplePath(localNodes(s));
  else if (s.cornerRadius) points = samplePath(primitiveNodes(s));
  else if (["circle", "ellipse"].includes(s.kind)) {
    // At most 0.005 mm chord deviation; a multiple of four retains axis extrema.
    const n = Math.max(32, 4 * Math.ceil(Math.PI / Math.acos(1 - 0.005 / Math.max(w, h)) / 4));
    points = Array.from({ length: n }, (_, i) => [
      w * Math.cos((i * 2 * Math.PI) / n),
      h * Math.sin((i * 2 * Math.PI) / n),
    ]);
  } else
    points =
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
          ];
  return points.map(([x, y]) => [
    s.x + x * Math.cos(a) - y * Math.sin(a),
    s.y + x * Math.sin(a) + y * Math.cos(a),
  ]);
}
export function shapeBounds(rings) {
  const b = rings.reduce(
    (b, ring) =>
      ring.reduce(
        (b, [x, y]) => ({
          minX: Math.min(b.minX, x),
          minY: Math.min(b.minY, y),
          maxX: Math.max(b.maxX, x),
          maxY: Math.max(b.maxY, y),
        }),
        b,
      ),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
  return { x: b.minX, y: b.minY, width: b.maxX - b.minX, height: b.maxY - b.minY };
}
export function generateCustomCutout(shapes, wasm) {
  const customShapes = validateCustomShapes(shapes),
    owned = [];
  try {
    const sections = customShapes.map((s) => {
      const section = new wasm.CrossSection([shapePoints(s)], "NonZero");
      owned.push(section);
      return section;
    });
    const union = wasm.CrossSection.union(sections);
    owned.push(union);
    const rings = union.toPolygons(),
      b = shapeBounds(rings);
    if (!rings.length || b.width < 0.1 || b.height < 0.1)
      throw new Error("The cutout must enclose an area.");
    const contours = rings.map((r) =>
      r.map(([x, y]) => [(x - b.x) / b.width, (y - b.y) / b.height]),
    );
    try {
      validateSVGContours(contours);
    } catch {
      throw new Error(
        "This design creates an enclosed island or is too complex. Open the island or simplify the shapes.",
      );
    }
    return {
      type: "custom-svg",
      width: b.width,
      height: b.height,
      clearance: 0,
      contours,
      customShapes,
    };
  } finally {
    owned.reverse().forEach((s) => s.delete());
  }
}
