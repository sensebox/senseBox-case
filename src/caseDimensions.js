import { wallInterior } from "./corner.js";

/** Limits for the stored width / depth (outer) and height (inner) values, in mm. */
export const DIMENSION_LIMITS = {
  width: [40, 800],
  depth: [40, 600],
  height: [16, 500],
};

// The stored height is the wall height above the base, below an optional lid.
// Interior sizes measure between wall faces, excluding local obstructions.
export function dimensionOffsets(p) {
  return {
    width: wallInterior(p, "left") + wallInterior(p, "right"),
    depth: wallInterior(p, "front") + wallInterior(p, "back"),
    height: p.thickness * (p.lid ? 2 : 1),
  };
}
export function caseDimensions(p) {
  const offsets = dimensionOffsets(p);
  return {
    outer: { width: p.width, depth: p.depth, height: p.height + offsets.height },
    inner: { width: p.width - offsets.width, depth: p.depth - offsets.depth, height: p.height },
  };
}
export function setCaseDimension(p, mode, axis, value) {
  const offsets = dimensionOffsets(p);
  const stored =
    axis === "height"
      ? value - (mode === "outer" ? offsets.height : 0)
      : value + (mode === "inner" ? offsets[axis] : 0);
  return { ...p, [axis]: Number(stored.toFixed(6)) };
}

// Retain the selected envelope when changing panel thickness or adding a lid.
export function updateDimensionParameter(p, mode, key, value) {
  const dimensions = caseDimensions(p)[mode];
  let next = { ...p, [key]: value };
  for (const axis of ["width", "depth", "height"])
    next = setCaseDimension(next, mode, axis, dimensions[axis]);
  return next;
}
