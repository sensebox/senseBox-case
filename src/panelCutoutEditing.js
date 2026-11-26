import { shapePoints, shapeBounds } from "./customCutout.js";
import { outlineBounds } from "./baseplate.js";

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
