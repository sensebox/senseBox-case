import { supportsBosses } from "./mountingBosses.js";
import { assemblyObstacles, definition } from "./cutouts.js";
import { cornerDimensions } from "./corner.js";
// Only complete cells are removed. Skipping cells near features leaves their
// mounting pads connected to the surrounding ribs rather than isolated islands.
export function levelGridCells(q, p, wasm, bosses) {
  if (!q.printedLevel || !q.grid || q.grid === "solid") return [];
  const { CrossSection } = wasm,
    owned = [],
    keep = (o) => (owned.push(o), o),
    size = q.cellSize ?? 10,
    rib = q.ribWidth ?? 2,
    frame = Math.max(3, rib);
  const circle = (x, y, r) =>
    Array.from({ length: 32 }, (_, i) => [
      x + r * Math.cos((i * Math.PI) / 16),
      y + r * Math.sin((i * Math.PI) / 16),
    ]);
  try {
    let region = keep(keep(new CrossSection([q.outline])).offset(-frame));
    const protectedAreas = [
      ...q.holes.map((h) => circle(h.x, h.y, h.r + frame)),
      ...bosses.map((b) => circle(b.x, b.y, b.radius + b.flare + frame)),
      ...assemblyObstacles(q, p, cornerDimensions(p)).map((r) => [
        [r.x - frame, r.y - frame],
        [r.x + r.w + frame, r.y - frame],
        [r.x + r.w + frame, r.y + r.h + frame],
        [r.x - frame, r.y + r.h + frame],
      ]),
    ];
    const protectedSections = protectedAreas.map((a) => keep(new CrossSection([a])));
    // Preserve actual mounting holes, not the surrounding component/cutout area.
    const mountingOwners = new Set(
      (p.cutouts || [])
        .filter(
          (c) =>
            c.panel === q.id &&
            (definition(c.type)?.paths ||
              supportsBosses(c) ||
              ["skadis-mount", "keyhole-mount"].includes(c.type)),
        )
        .map((c) => c.id),
    );
    const replaced = new Set(bosses.map((b) => b.owner));
    for (const c of q.customCuts)
      if (mountingOwners.has(c.owner) && !replaced.has(c.owner))
        protectedSections.push(keep(keep(new CrossSection([c.points])).offset(Math.max(1.5, rib))));
    for (const area of protectedSections) region = keep(region.subtract(area));
    const cells = [],
      hex = q.grid === "honeycomb",
      radius = size / Math.sqrt(3),
      outer = (size + rib) / Math.sqrt(3),
      dx = hex ? 1.5 * outer : size + rib,
      dy = hex ? Math.sqrt(3) * outer : size + rib;
    if (Math.ceil(q.w / dx) * Math.ceil(q.h / dy) > 5000)
      throw new Error("Grid is too dense. Increase cell size or rib width.");
    for (let col = 0, x = frame + size / 2; x < q.w - frame; col++, x += dx)
      for (let y = frame + size / 2 + (hex && col % 2 ? dy / 2 : 0); y < q.h - frame; y += dy) {
        const points = hex
          ? Array.from({ length: 6 }, (_, i) => [
              x + radius * Math.cos((i * Math.PI) / 3),
              y + radius * Math.sin((i * Math.PI) / 3),
            ])
          : [
              [x - size / 2, y - size / 2],
              [x + size / 2, y - size / 2],
              [x + size / 2, y + size / 2],
              [x - size / 2, y + size / 2],
            ];
        const cell = new CrossSection([points]),
          outside = cell.subtract(region);
        if (outside.area() < 1e-6) cells.push(points);
        outside.delete();
        cell.delete();
      }
    return cells;
  } finally {
    owned.reverse().forEach((o) => o.delete());
  }
}
