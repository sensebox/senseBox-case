import { outlineBounds } from "./baseplate.js";

// Which face of each panel its drawing shows. Walls and base are drawn as seen
// from outside the case. The lid is drawn as seen from inside, like its printed
// STL, which prints inner face up: what you lay out is what you see from the
// lid's inner face.

/** "inner" or "outer": the face of panel `q` that its drawing shows. */
export const drawnFace = (q) => (q.id === "lid" ? "inner" : "outer");

/** X of the vertical line a panel's drawing is mirrored about. */
export function mirrorAxis(q) {
  const b = outlineBounds(q);
  return 2 * b.x + b.w;
}

const flipPoints = (points, axis) => points.map(([x, y]) => [axis - x, y]).reverse();

/**
 * Panel `q` in the frame its printed solid is built in: the outside view. The
 * lid's drawing is mirrored into it, so its STL keeps the layout it shows from
 * inside; other panels are returned unchanged.
 */
export function outsideFrame(q) {
  if (drawnFace(q) === "outer") return q;
  const axis = mirrorAxis(q);
  return {
    ...q,
    outline: flipPoints(q.outline, axis),
    holes: q.holes.map((c) => ({ ...c, x: axis - c.x })),
    customCuts: (q.customCuts || []).map((c) => ({ ...c, points: flipPoints(c.points, axis) })),
    pockets: (q.pockets || []).map((c) => ({ ...c, x: axis - c.x })),
    rects: (q.rects || []).map((r) => ({ ...r, x: axis - r.x - r.w })),
  };
}

/** A point of panel `q`'s drawing in its outside frame. */
export const outsideX = (q, x) => (drawnFace(q) === "outer" ? x : mirrorAxis(q) - x);
