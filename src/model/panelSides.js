import { outlineBounds } from "./polygons.js";

// Panel faces: which face a panel drawing shows, and which side of its panel
// a component sits on.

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

// Components with a body (board models, the display enclosure, printed mounting
// bosses) sit either inside the case or on the outside of their panel. Only the
// outer panels have an outside; dividers and levels are inside on both faces.

/** Component types of the magnet-mounted enclosures, which mount outside by default. */
export const ENCLOSURE_TYPES = [
  "oled-magnet-enclosure",
  "sensor-magnet-enclosure",
  "fan-magnet-clip",
];
export const OUTER_PANELS = ["base", "lid", "front", "back", "left", "right"];

export const canMountOutside = (c) => OUTER_PANELS.includes(c.panel);

/** Whether `c` sits on the outside of its panel (`c.mountSide`: "inside" | "outside"). */
export const mountsOutside = (c) =>
  canMountOutside(c) &&
  (c.mountSide ? c.mountSide === "outside" : ENCLOSURE_TYPES.includes(c.type));

/** +1 where the 3D panel frame's local +Z points into the case, -1 where it points out. */
export const interiorSide = (panelId) => (["lid", "back", "right"].includes(panelId) ? -1 : 1);

/** Direction along the 3D panel frame's local Z from the panel towards the component. */
export const mountDirection = (c) => interiorSide(c.panel) * (mountsOutside(c) ? -1 : 1);
