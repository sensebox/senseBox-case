import { shapePoints, shapeBounds } from "./customCutout.js";
import { outlineBounds } from "../model/polygons.js";

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const precise = (v) => +v.toFixed(2);
export function fitCutoutView(shapes) {
  const b = shapes.length
    ? shapeBounds(shapes.map(shapePoints))
    : { x: -30, y: -20, width: 60, height: 40 };
  const width = Math.max(60, b.width * 1.4, b.height * 1.4 * 1.4),
    height = width / 1.4;
  return { x: b.x + b.width / 2 - width / 2, y: b.y + b.height / 2 - height / 2, width, height };
}
export function moveShapes(shapes, ids, dx, dy) {
  const selected = shapes.filter((s) => ids.includes(s.id));
  if (!selected.length) return shapes;
  // Clamp the group translation, preserving distances at the coordinate limits.
  dx = clamp(
    dx,
    Math.max(...selected.map((s) => -10000 - s.x)),
    Math.min(...selected.map((s) => 10000 - s.x)),
  );
  dy = clamp(
    dy,
    Math.max(...selected.map((s) => -10000 - s.y)),
    Math.min(...selected.map((s) => 10000 - s.y)),
  );
  return shapes.map((s) =>
    ids.includes(s.id) ? { ...s, x: precise(s.x + dx), y: precise(s.y + dy) } : s,
  );
}
export function resizeShape(shape, point, snap = false) {
  const a = (-shape.rotation * Math.PI) / 180,
    dx = point.x - shape.x,
    dy = point.y - shape.y;
  const round = (v) => clamp(snap ? Math.round(v) : precise(v), 0.1, 1000);
  let width = round(2 * Math.abs(dx * Math.cos(a) - dy * Math.sin(a))),
    height = round(2 * Math.abs(dx * Math.sin(a) + dy * Math.cos(a)));
  if (["square", "circle"].includes(shape.kind)) width = height = Math.max(width, height);
  return { ...shape, width, height };
}
export function alignShapes(shapes, ids, axis) {
  const selected = shapes.filter((s) => ids.includes(s.id));
  if (selected.length < 2) return shapes;
  // Horizontal alignment places centres on one horizontal line (the same Y).
  const key = axis === "x" ? "y" : "x",
    centre = precise(selected.reduce((sum, s) => sum + s[key], 0) / selected.length);
  return shapes.map((s) => (ids.includes(s.id) ? { ...s, [key]: centre } : s));
}
// Move the selection, as a group, so its centre sits on `centre` along the
// given axis ("x", "y" or "both"); relative spacing is preserved.
export function centerShapes(shapes, ids, centre, axis = "both") {
  const selected = shapes.filter((s) => ids.includes(s.id));
  if (!selected.length) return shapes;
  const middle = (key) =>
    (Math.min(...selected.map((s) => s[key])) + Math.max(...selected.map((s) => s[key]))) / 2;
  const dx = axis === "y" ? 0 : centre.x - middle("x"),
    dy = axis === "x" ? 0 : centre.y - middle("y");
  return shapes.map((s) =>
    ids.includes(s.id) ? { ...s, x: precise(s.x + dx), y: precise(s.y + dy) } : s,
  );
}

// Single-shape measurements follow its local axes; pair measurements use the
// canvas axes. Edge spacing refers to the shapes' projected bounding extents.
export function selectionDimensions(shapes, ids, offset, reference = "centres") {
  const selected = shapes.filter((s) => ids.includes(s.id));
  if (selected.length === 1) {
    const s = selected[0],
      a = (s.rotation * Math.PI) / 180,
      w = s.width / 2,
      h = s.height / 2;
    const world = ([x, y]) => [
      s.x + x * Math.cos(a) - y * Math.sin(a),
      s.y + x * Math.sin(a) + y * Math.cos(a),
    ];
    return [
      {
        axis: "width",
        label: "Width",
        value: s.width,
        points: [
          [-w, h + offset],
          [w, h + offset],
        ],
        extensions: [
          [-w, h],
          [w, h],
        ],
      },
      {
        axis: "height",
        label: "Height",
        value: s.height,
        points: [
          [-w - offset, -h],
          [-w - offset, h],
        ],
        extensions: [
          [-w, -h],
          [-w, h],
        ],
      },
    ].map((d) => ({ ...d, points: d.points.map(world), extensions: d.extensions.map(world) }));
  }
  if (selected.length !== 2) return [];
  const [a, b] = selected,
    boxes = selected.map((s) => shapeBounds([shapePoints(s)]));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + offset,
    left = Math.min(...boxes.map((b) => b.x)) - offset;
  return ["x", "y"].map((axis) => {
    let from = a[axis],
      to = b[axis],
      label = axis === "x" ? "ΔX centres" : "ΔY centres",
      extensions = [
        [a.x, a.y],
        [b.x, b.y],
      ];
    if (reference === "edges") {
      const size = axis === "x" ? "width" : "height",
        sorted = [...boxes].sort((a, b) => a[axis] - b[axis]);
      const end = sorted[0][axis] + sorted[0][size],
        start = sorted[1][axis];
      const overlap = end > start;
      from = overlap ? start : end;
      to = overlap ? Math.min(end, sorted[1][axis] + sorted[1][size]) : start;
      label = axis === "x" ? (overlap ? "X overlap" : "X gap") : overlap ? "Y overlap" : "Y gap";
      const cross = axis === "x" ? bottom - offset : left + offset;
      extensions =
        axis === "x"
          ? [
              [from, cross],
              [to, cross],
            ]
          : [
              [cross, from],
              [cross, to],
            ];
    }
    return {
      axis,
      label,
      value: Math.abs(to - from),
      points:
        axis === "x"
          ? [
              [from, bottom],
              [to, bottom],
            ]
          : [
              [left, from],
              [left, to],
            ],
      extensions,
    };
  });
}

export function editSelectionDimension(shapes, ids, axis, value, reference = "centres") {
  if (!Number.isFinite(value)) throw new Error("Enter a valid measurement.");
  const selected = ids.map((id) => shapes.find((s) => s.id === id)).filter(Boolean);
  if (selected.length === 1 && ["width", "height"].includes(axis)) {
    if (value < 0.1 || value > 1000)
      throw new Error("Shape dimensions must be between 0.1 and 1000 mm.");
    const s = selected[0],
      patch = ["square", "circle"].includes(s.kind)
        ? { width: value, height: value }
        : { [axis]: value };
    return shapes.map((shape) => (shape.id === s.id ? { ...shape, ...patch } : shape));
  }
  if (selected.length !== 2 || !["x", "y"].includes(axis))
    throw new Error("Select one shape or two shapes to edit a measurement.");
  if (value < 0) throw new Error("Spacing must be zero or greater.");
  const [fixed, moving] = selected;
  let coordinate;
  if (reference === "edges") {
    const [a, b] = selected.map((s) => shapeBounds([shapePoints(s)])),
      size = axis === "x" ? "width" : "height";
    const ca = a[axis] + a[size] / 2,
      cb = b[axis] + b[size] / 2,
      sign = cb < ca ? -1 : 1;
    const overlap = Math.min(a[axis] + a[size], b[axis] + b[size]) - Math.max(a[axis], b[axis]);
    let distance = (a[size] + b[size]) / 2 + value;
    if (overlap > 0) {
      const maximum = Math.min(a[size], b[size]);
      if (value > maximum + 1e-8)
        throw new Error("Overlap cannot exceed the smaller shape’s extent on this axis.");
      // Fully contained projections have many valid positions; keep the current
      // one when the requested overlap is already satisfied.
      distance =
        Math.abs(value - overlap) < 1e-8 ? Math.abs(cb - ca) : (a[size] + b[size]) / 2 - value;
    }
    coordinate = moving[axis] + ca + sign * distance - cb;
  } else coordinate = fixed[axis] + (moving[axis] < fixed[axis] ? -1 : 1) * value;
  if (Math.abs(coordinate) > 10000)
    throw new Error("This measurement would move the shape beyond the coordinate limits.");
  return shapes.map((s) => (s.id === moving.id ? { ...s, [axis]: coordinate } : s));
}

// ---- Custom cutouts drawn directly on a panel ----

export function panelView(q) {
  const b = outlineBounds(q),
    margin = Math.max(8, Math.max(b.w, b.h) * 0.15);
  return { x: b.x - margin, y: b.y - margin, width: b.w + 2 * margin, height: b.h + 2 * margin };
}
// Restore saved local geometry in panel coordinates, including its placement rotation.
export function shapesOnPanel(item) {
  const shapes = item?.customShapes || [];
  if (!shapes.length) return [];
  const b = shapeBounds(shapes.map(shapePoints)),
    cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  const a = ((item.rotation || 0) * Math.PI) / 180;
  return shapes.map((s) => {
    const x = s.x - cx,
      y = s.y - cy;
    return {
      ...s,
      x: item.x + x * Math.cos(a) - y * Math.sin(a),
      y: item.y + x * Math.sin(a) + y * Math.cos(a),
      rotation: s.rotation + (item.rotation || 0),
    };
  });
}
export function panelCutoutPlacement(shapes) {
  const b = shapeBounds(shapes.map(shapePoints));
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, rotation: 0 };
}
