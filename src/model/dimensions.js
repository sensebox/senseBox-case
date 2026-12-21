import { removableWalls } from "./fabrication.js";
import { pocketDiameter, selectedInsert } from "./inserts.js";

// Sizes of the case: printed corners, wall and panel thickness, and the outer
// and inner case dimensions shown to the user.

// Original profile: 3 mm slots from 1.75 to 4.75; 4 mm screw bores.
export function cornerDimensions(p) {
  if (p.laserOnly)
    return {
      scale: 1,
      slot: p.thickness,
      delta: 0,
      endDepth: 0,
      bore: 0,
      footprint: 2 * p.thickness,
      setback: p.thickness,
      screwInset: 0,
      wallOffset: p.thickness,
      interior: 2 * p.thickness,
    };
  const insert = selectedInsert(p),
    slot = wallThickness(p) + (p.cornerClearance || 0);
  // Existing bores already fit the configured body. Only a larger receiving
  // bore may require growth; insert outside diameter and length never drive it.
  const baseScale = p.cornerSize / 11;
  const radius = insert ? pocketDiameter(insert) / 2 + insert.wall : 0;
  const needsFit = insert && pocketDiameter(insert) > 4 * baseScale;
  const scale = Math.max(
      baseScale,
      needsFit ? Math.max((radius - slot / 2) / 2, (radius * Math.SQRT2 - slot) / 2) : 0,
    ),
    delta = slot - 3 * scale;
  const endDepth = insert ? (insert.pocketDepth ?? insert.length + 1) : 7;
  const wallOffset = p.fullPrint && !p.mixedWalls ? 0 : 1.75 * scale + (p.cornerClearance || 0) / 2;
  return {
    scale,
    slot,
    delta,
    endDepth,
    bore: insert ? insert.d3 : 4 * scale,
    footprint: 11 * scale + delta,
    setback: (insert ? p.overlap * scale : p.overlap) + delta,
    screwInset: (insert ? 4.5 * scale : p.inset) + delta / 2 + (p.cornerHoleOffset || 0),
    wallOffset,
    interior: wallOffset + wallThickness(p),
  };
}
export function transformCornerVertex(p, [x, y, z]) {
  const { scale, delta, slot, bore, endDepth, screwInset } = cornerDimensions(p);
  // Bore vertices are the 2 mm radius rings at each end. Translate their
  // centres without stretching the circular cross section as thickness changes.
  if (Math.abs(Math.hypot(x - 4.5, y - 4.5) - 2) < 0.0001) {
    x =
      ((x - 4.5) * bore) / 4 +
      (selectedInsert(p) || p.cornerHoleOffset ? screwInset : 4.5 * scale + delta / 2);
    y =
      ((y - 4.5) * bore) / 4 +
      (selectedInsert(p) || p.cornerHoleOffset ? screwInset : 4.5 * scale + delta / 2);
  } else {
    const map = (v) =>
      v <= 1.75
        ? v * scale
        : v >= 4.75
          ? v * scale + delta
          : 1.75 * scale + ((v - 1.75) * slot) / 3;
    x = map(x);
    y = map(y);
  }
  z =
    z <= 7
      ? (z * endDepth) / 7
      : z >= 43
        ? p.height - ((50 - z) * endDepth) / 7
        : endDepth + ((z - 7) * (p.height - 2 * endDepth)) / 36;
  return [x, y, z];
}

// Fused walls are flush with the base; slide-in walls keep their rail inset.
export function wallInterior(p, id) {
  return p.fullPrint && !removableWalls(p).includes(id)
    ? wallThickness(p)
    : cornerDimensions(p).interior;
}
export function wallOutside(p, id) {
  return p.fullPrint && !removableWalls(p).includes(id) ? 0 : cornerDimensions(p).wallOffset;
}

// ---- Wall and panel thickness ----

export const wallThickness = (p) =>
  p.fullPrint || p.printedPanels ? (p.printedWallThickness ?? 3) : p.thickness;
export const panelThickness = (p, q) =>
  q.printedLevel
    ? (q.printThickness ?? p.thickness)
    : q.axis
      ? p.divThickness
      : ["front", "back", "left", "right"].includes(q.id)
        ? wallThickness(p)
        : p.thickness;

export const levelThickness = (p, l) =>
  l.fabrication === "printed" ? (l.thickness ?? p.thickness) : p.thickness;

export function isPrintedPanel(p, q) {
  return q.level ? !!q.printedLevel : !!(p.fullPrint || p.printedPanels);
}

// ---- Outer and inner case dimensions ----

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
