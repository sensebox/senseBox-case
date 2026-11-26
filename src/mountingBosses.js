import { isPrintedPanel } from "./thickness.js";
import { printedThread } from "./threads.js";
import { svgHoleCentres } from "./svgContours.js";
import { inserts } from "./inserts.js";
import { definition, cutoutSize } from "./cutouts.js";
export const supportsBosses = (c) =>
  !!definition(c.type)?.paths || c.type === "wall-mount" || !!svgHoleCentres(c);
export function bossSettings(c) {
  const insert =
    inserts.find((i) => i.id === c.mountInsert) ||
    printedThread(
      c.mountInsert,
      c.screwLength ?? 8,
      c.clampedThickness ?? 2,
      c.threadTolerance ?? 0.15,
    );
  if (!insert || !supportsBosses(c)) return null;
  return {
    insert,
    height: c.bossHeight ?? insert.length + 2,
    flare: c.bossFlare ?? 2,
    depth: insert.length + 1,
    radius: (insert.printed ? insert.d1 : insert.d3) / 2 + insert.wall,
  };
}
export function mountingBosses(p, q) {
  if (!isPrintedPanel(p, q)) return [];
  return (p.cutouts || [])
    .filter((c) => c.panel === q.id)
    .flatMap((c) => {
      const settings = bossSettings(c);
      if (!settings) return [];
      const d = definition(c.type),
        size = cutoutSize(c),
        a = (c.rotation * Math.PI) / 180;
      const centres =
        c.type === "custom-svg"
          ? svgHoleCentres(c)
          : d.paths
            ? d.paths.map((path) => [path.cx - size.w / 2, path.cy - size.h / 2])
            : [
                [-c.width / 2, 0],
                [c.width / 2, 0],
              ];
      return centres.map(([x, y]) => ({
        ...settings,
        owner: c.id,
        x: c.x + x * Math.cos(a) - y * Math.sin(a),
        y: c.y + x * Math.sin(a) + y * Math.cos(a),
      }));
    });
}
