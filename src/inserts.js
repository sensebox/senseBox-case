import { printedThread } from "./threads.js";
// Dimensions in mm, transcribed from the user's insert sizing chart.
// d1: outside diameter; d3: receiving bore; length: insert length; wall: minimum wall.
export const inserts = [
  ["m2", "M2", 2, 3.6, 3.2, 4, 1.3],
  ["m2.5", "M2.5", 2.5, 4.6, 4, 5.7, 1.6],
  ["m3-short", "M3 Short", 3, 4.6, 4, 4, 1.6],
  ["m3-voron", "M3×5×4 Voron", 3, 5, 4.4, 4, 1.3],
  ["m3", "M3", 3, 4.6, 4, 5.7, 1.6],
  ["m4-short", "M4 Short", 4, 6.3, 5.6, 4, 2.1],
  ["m4", "M4", 4, 6.3, 5.6, 8.1, 2.1],
  ["m5-short", "M5 Short", 5, 7.1, 6.4, 5.8, 2.6],
  ["m5", "M5", 5, 7.1, 6.4, 9.5, 2.6],
  ["m6-short", "M6 Short", 6, 8.7, 8, 6.8, 3.3],
  ["m6", "M6", 6, 8.7, 8, 12.7, 3.3],
  ["m8", "M8", 8, 10.1, 9.6, 12.7, 4.5],
  ["m10", "M10", 10, 12.6, 12, 12.7, 6],
].map(([id, name, thread, d1, d3, length, wall]) => ({ id, name, thread, d1, d3, length, wall }));
// Disc magnets press into snap-fit pockets instead of using a screw. Each pocket
// is a tight press fit: 0.05 mm over the magnet diameter and 2.05 mm deep.
export const magnets = [
  {
    id: "magnet-6x2",
    name: "Snap-fit magnets 6 × 2 mm",
    magnet: true,
    diameter: 6,
    thickness: 2,
    d1: 6.05,
    d3: 6.05,
    length: 2,
    pocketDepth: 2.05,
    wall: 1.2,
  },
];
export const magnet6x2 = magnets[0];
/** Material left under a blind magnet pocket, in mm. */
export const POCKET_FLOOR = 0.6;
/** Thinnest panel that keeps that floor under a magnet pocket. */
export const pocketPanelMinimum = (magnet) => +(magnet.pocketDepth + POCKET_FLOOR).toFixed(2);
export const isMagnet = (insert) => !!insert?.magnet;
/** Diameter that sets a pocket's wall: printed threads use the major diameter, inserts the bore. */
export const pocketDiameter = (insert) => (insert.printed ? insert.d1 : insert.d3);
export const selectedInsert = (p) =>
  inserts.find((insert) => insert.id === p.insert) ||
  magnets.find((magnet) => magnet.id === p.insert) ||
  printedThread(p.insert, p.cornerScrewLength ?? 10, p.thickness, p.threadTolerance ?? 0.15);
/** Base and lid hole diameter: a screw clearance hole, or a press-fit hole for a magnet. */
export function screwDiameter(p) {
  const insert = selectedInsert(p);
  if (!insert) return p.hole;
  return insert.magnet ? insert.d3 : insert.thread + (p.screwClearance ?? 0.3);
}
