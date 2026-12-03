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
