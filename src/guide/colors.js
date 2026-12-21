import { activeLevels } from "../model/levels.js";
import { dividerSegments } from "../model/geometry.js";
import { removableWalls } from "../model/fabrication.js";
import { enclosures } from "../cutouts/enclosures.js";
import { holders } from "../cutouts/mcuHolder.js";

// Material colours of the assembly guide, by the role a part plays in the case.
// They are saved with the project as `material.colors`.

export const defaultColors = {
  base: "#62a044",
  panels: "#62a044",
  walls: "#62a044",
  lid: "#62a044",
  dividers: "#ffdd35",
  levels: "#62a044",
  corners: "#00b4e4",
  accessories: "#3f86b5",
};
/** Electronics are not made from a material the user picks. */
export const BOARD_COLOR = "#23766b";

export const colorPresets = [
  ["#dcbc8c", "Birch plywood"],
  ["#a77f55", "MDF"],
  ["#f4f4f0", "White"],
  ["#9aa19b", "Grey"],
  ["#2b2d2f", "Black"],
  ["#62a044", "Green"],
  ["#00b4e4", "Blue"],
  ["#ffdd35", "Yellow"],
  ["#e07a1f", "Orange"],
  ["#c43d35", "Red"],
];

export const isColor = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export const guideColors = (material) => ({ ...defaultColors, ...material?.colors });

/** The `[role, label]` pairs that exist in design `p`. */
export function colorRoles(p) {
  const fused = !!p.fullPrint;
  return [
    // A fused body prints base and walls in one piece, so they share a colour.
    !fused && ["base", "Base"],
    ["panels", fused ? "Case body" : "Walls"],
    fused && removableWalls(p).length > 0 && ["walls", "Slide-in walls"],
    p.lid && ["lid", "Lid"],
    !fused && dividerSegments(p).length > 0 && ["dividers", "Dividers"],
    activeLevels(p).length > 0 && ["levels", "Levels"],
    !fused && !p.laserOnly && ["corners", "Printed corners"],
    (enclosures(p).length > 0 || (!fused && !p.printedPanels && holders(p).length > 0)) && [
      "accessories",
      "Holders and enclosures",
    ],
  ].filter(Boolean);
}
