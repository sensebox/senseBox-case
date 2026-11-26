import { definition } from "./cutouts.js";
export const wallIds = ["front", "back", "left", "right"];
export function removableWalls(p) {
  if (!p.mixedWalls) return [];
  return wallIds.filter((panel) =>
    (p.cutouts || []).some(
      (c) => c.panel === panel && !c.svgEngrave && !definition(c.type)?.engrave,
    ),
  );
}
