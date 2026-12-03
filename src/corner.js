import { removableWalls } from "./mixedWalls.js";
import { wallThickness } from "./thickness.js";
import { pocketDiameter, selectedInsert } from "./inserts.js";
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
