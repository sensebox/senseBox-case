import { levelThickness } from "./thickness.js";
import { supportDimensions, supportHoles, activeLevels } from "./levelSupports.js";
import { cornerDimensions, wallInterior } from "./corner.js";
function offsetOutline(points, kerf) {
  if (!kerf) return points;
  return points.map((b, i) => {
    const a = points[(i + points.length - 1) % points.length],
      c = points[(i + 1) % points.length];
    const normal = (v, u) => {
      const len = Math.hypot(u[0] - v[0], u[1] - v[1]);
      return [(u[1] - v[1]) / len, -(u[0] - v[0]) / len];
    };
    const n = normal(a, b),
      m = normal(b, c),
      den = 1 + n[0] * m[0] + n[1] * m[1];
    return [b[0] + ((n[0] + m[0]) * kerf) / 2 / den, b[1] + ((n[1] + m[1]) * kerf) / 2 / den];
  });
}
export function levelPanels(p) {
  const cd = cornerDimensions(p),
    gap = Math.max(0.2, p.clearance),
    end = cd.footprint + gap,
    arm = 6.5 * cd.scale + cd.delta + gap,
    elbow = 8 * cd.scale + cd.delta + (Math.SQRT2 - 1) * gap;
  const wall = cd.interior + gap;
  // Trace the actual inner arms and diagonal of the reference corner, offset
  // by the assembly clearance; mirror the same profile to all four corners.
  const corner = [
    [end, wall],
    [end, arm],
    [elbow, arm],
    [arm, elbow],
    [arm, end],
    [wall, end],
  ];
  const outline = [
    ...corner.slice().reverse(),
    ...corner.map(([x, y]) => [p.width - x, y]),
    ...corner
      .slice()
      .reverse()
      .map(([x, y]) => [p.width - x, p.depth - y]),
    ...corner.map(([x, y]) => [x, p.depth - y]),
  ];
  return activeLevels(p).map((level, i) => ({
    id: "level-" + level.id,
    name: level.name || `Level ${i + 1}`,
    level: true,
    printThickness: level.thickness,
    grid: level.grid || "solid",
    cellSize: level.cellSize ?? 10,
    ribWidth: level.ribWidth ?? 2,
    printedLevel: level.fabrication === "printed",
    elevation: level.height,
    w: p.width,
    h: p.depth,
    levelHoles: supportHoles(p),
    levelOutline: offsetOutline(outline, level.fabrication === "printed" ? 0 : p.kerf),
  }));
}
export function validateLevels(p, segments) {
  const levels = activeLevels(p),
    errors = [],
    d = supportDimensions(p);
  if (!levels.length) return errors;
  if (p.laserOnly)
    errors.push(
      "Corner-mounted levels need printed corners. Choose a fabrication method with printed parts or remove the levels.",
    );
  if (p.width <= 2 * d.edge + 2 || p.depth <= 2 * d.edge + 2)
    errors.push("Increase case width or depth to fit the corner ledges.");
  for (const l of levels) {
    if (
      l.fabrication === "printed" &&
      (!Number.isFinite(levelThickness(p, l)) ||
        levelThickness(p, l) < 0.8 ||
        levelThickness(p, l) > 20 ||
        !["solid", "square", "honeycomb"].includes(l.grid || "solid") ||
        (l.cellSize ?? 10) < 6 ||
        (l.cellSize ?? 10) > 50 ||
        (l.ribWidth ?? 2) < 1 ||
        (l.ribWidth ?? 2) > 8)
    )
      errors.push(`${l.name}: use thickness 0.8–20 mm, cells 6–50 mm and ribs 1–8 mm.`);
    if (
      !Number.isFinite(l.height) ||
      l.height < d.height + 1 ||
      l.height + levelThickness(p, l) + 1 > p.height
    )
      errors.push(
        `${l.name}: leave at least ${(d.height + 1).toFixed(1)} mm below the level for its 45° ledge and 1 mm above it below the lid.`,
      );
    if (segments.length && p.divHeight >= l.height - 1)
      errors.push(
        `${l.name}: lower the vertical dividers below this level, leaving 1 mm clearance.`,
      );
  }
  const ordered = levels.slice().sort((a, b) => a.height - b.height),
    heights = ordered.map((l) => l.height);
  for (let i = 1; i < heights.length; i++)
    if (heights[i] - heights[i - 1] < levelThickness(p, ordered[i - 1]) + d.height + 1)
      errors.push(
        `Levels need at least ${(d.height + 1).toFixed(1)} mm between plates for their 45° ledges.`,
      );
  for (const l of levels)
    if (p.divHeight > l.height - d.height)
      for (const segment of segments)
        for (let i = 0; i < 4; i++) {
          const x = i % 2 ? p.width - d.edge : d.inner,
            y = i > 1 ? p.depth - d.edge : d.inner,
            size = d.edge - d.inner;
          const sx = segment.axis === "x" ? segment.at - p.divThickness / 2 : segment.start,
            sy = segment.axis === "x" ? segment.start : segment.at - p.divThickness / 2;
          const sw = segment.axis === "x" ? p.divThickness : segment.end - segment.start,
            sh = segment.axis === "x" ? segment.end - segment.start : p.divThickness;
          if (sx < x + size + 1 && sx + sw > x - 1 && sy < y + size + 1 && sy + sh > y - 1)
            errors.push(
              "A divider overlaps a corner ledge. Lower it or move it away from the corners.",
            );
        }
  return [...new Set(errors)];
}
