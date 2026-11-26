import { activeLevels, supportDimensions } from "./levelSupports.js";
import { levelThickness } from "./thickness.js";
import { bossSettings } from "./mountingBosses.js";
export function levelBossHeight(p, level) {
  if (level.fabrication !== "printed") return 0;
  return Math.max(
    0,
    ...(p.cutouts || [])
      .filter((c) => c.panel === "level-" + level.id)
      .map((c) => bossSettings(c)?.height || 0),
  );
}
// Preserve existing heights where possible; raise later plates and the lid only
// when needed, maintaining space for both mounts and integrated corner ledges.
export function fitLevelMounts(p) {
  const ordered = activeLevels(p)
      .slice()
      .sort((a, b) => a.height - b.height),
    updates = new Map(),
    ledge = supportDimensions(p).height;
  let next = 0,
    height = p.height;
  for (const level of ordered) {
    const at = Math.max(level.height, next),
      thickness = levelThickness(p, level),
      boss = levelBossHeight(p, level);
    updates.set(level.id, at);
    next = Math.ceil((at + thickness + Math.max(ledge, boss) + 1) * 10) / 10;
    height = Math.max(height, at + thickness + (p.lid ? boss : 0) + 1);
  }
  return {
    ...p,
    height: Math.ceil(height * 10) / 10,
    levels: (p.levels || []).map((l) => ({ ...l, height: updates.get(l.id) ?? l.height })),
  };
}
