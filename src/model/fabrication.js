import { levelsAvailable } from "./levels.js";
import { selectedInsert } from "./inserts.js";
import { holders } from "../cutouts/mcuHolder.js";
import { enclosures } from "../cutouts/enclosures.js";
import { definition } from "../cutouts/cutouts.js";

// A design stores its fabrication method as four flags. These helpers are the
// single place that maps between those flags and the five user-facing methods.
export const fabricationModes = [
  {
    id: "hybrid",
    label: "Laser-cut panels + printed corners",
    description:
      "Sheet panels slide into four 3D printed corners and are screwed together. Easy to open again.",
    tools: ["Laser cutter", "3D printer"],
  },
  {
    id: "laser",
    label: "Laser-cut only — finger joints",
    description: "Every part is cut from sheet material and glued with interlocking finger joints.",
    tools: ["Laser cutter"],
  },
  {
    id: "panels",
    label: "3D printed panels + slide-in corners",
    description:
      "Every panel is printed flat and slides into printed corners. No laser cutter needed.",
    tools: ["3D printer"],
  },
  {
    id: "mixed",
    label: "Fused body + slide-in walls with cutouts",
    description:
      "One printed body; walls with openings print separately and slide in, so they are easy to change.",
    tools: ["3D printer"],
  },
  {
    id: "printed",
    label: "Fully 3D printed body + separate lid",
    description:
      "Base, walls and dividers print as one solid body with a separate lid. Fewest parts.",
    tools: ["3D printer"],
  },
];

export function fabricationMode(p) {
  if (p.laserOnly) return "laser";
  if (p.mixedWalls) return "mixed";
  if (p.fullPrint) return "printed";
  if (p.printedPanels) return "panels";
  return "hybrid";
}

export function applyFabricationMode(p, mode) {
  const slideIn = mode === "panels" || mode === "mixed";
  return {
    ...p,
    laserOnly: mode === "laser",
    fullPrint: mode === "printed" || mode === "mixed",
    mixedWalls: mode === "mixed",
    printedPanels: mode === "panels",
    // Printed slide-in walls need a little play in the corner grooves.
    ...(slideIn && p.cornerClearance === 0 ? { cornerClearance: 0.2 } : {}),
  };
}

/** Walls, base and lid are 3D printed rather than cut from sheet material. */
export const printsPanels = (p) => !!(p.fullPrint || p.printedPanels);

/** Corners must be generated (not just scaled) because of shelf ledges or printed threads. */
export const needsGeneratedCorner = (p) =>
  !p.fullPrint &&
  !p.laserOnly &&
  !!((levelsAvailable(p) && p.levels?.length) || selectedInsert(p)?.printed);

/** The design has parts that the Manifold worker must build before export. */
export const needsPrintedGeometry = (p) =>
  !p.laserOnly &&
  !!(p.fullPrint || p.printedPanels || p.levels?.length || selectedInsert(p)?.printed);

/** Export is blocked until worker output exists for the parts that need it. */
export const awaitsPrintedGeometry = (p) =>
  printsPanels(p) ||
  (levelsAvailable(p) && !!p.levels?.length) ||
  (!p.laserOnly && !!selectedInsert(p)?.printed);

/** Part counts shown under the viewer. */
export function partSummary(p, parts) {
  const shells = enclosures(p).length;
  if (p.fullPrint)
    return {
      sheet: null,
      printed: (p.lid ? 2 : 1) + removableWalls(p).length + shells,
    };
  const holderParts = p.printedPanels ? 0 : holders(p).length * 2;
  if (p.printedPanels)
    return {
      sheet: null,
      printed: parts.filter((q) => !q.level || q.printedLevel).length + 4 + shells,
    };
  return {
    sheet: parts.filter((q) => !q.printedLevel).length,
    printed:
      holderParts + shells + (p.laserOnly ? 0 : 4 + parts.filter((q) => q.printedLevel).length),
  };
}

const wallIds = ["front", "back", "left", "right"];
/** Walls that print as separate slide-in panels in the fused-body method. */
export function removableWalls(p) {
  if (!p.mixedWalls) return [];
  return wallIds.filter((panel) =>
    (p.cutouts || []).some(
      (c) => c.panel === panel && !c.svgEngrave && !definition(c.type)?.engrave,
    ),
  );
}
