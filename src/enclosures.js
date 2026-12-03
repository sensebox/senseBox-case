import { placePoint, rectPoints } from "./polygons.js";
import { magnet6x2 } from "./inserts.js";
import { ENCLOSURE_TYPES, mountsOutside } from "./mountSide.js";

/**
 * Printed enclosures that hold on to a panel with snap-fit magnets: one magnet
 * in each of the enclosure's pockets and one in each matching blind pocket in
 * the panel. They sit on the outside of a panel by default, or inside the case.
 *
 * `magnets` are the pocket centres relative to the footprint centre, in the
 * frame prepareEnclosureGeometry gives the STL: magnet face at Z = 0, footprint
 * `width` × `height` centred on the origin, the enclosure extending `depth` up.
 * Most STLs already have their magnet face at Z = 0; `standing` ones have it at
 * STL Y = `depth`, the top end, and are turned to stand upright on the panel.
 * `origin` is the STL X and Y (Z for standing ones) of the footprint's corner
 * where that is not (0, 0).
 */
export const enclosureTypes = [
  {
    // OLED-Gehaeuse.stl: 48 × 30 × 11.11 mm. Ø 6.15 × 2 mm magnet pockets at
    // (4, 5.75) and (44, 25.75), on one diagonal. The Ø 4.5 mm recesses on the
    // other diagonal are not for magnets.
    id: ENCLOSURE_TYPES[0],
    name: "OLED display enclosure",
    hint: "Printed 48 × 30 × 11.1 mm enclosure for the OLED display. It holds on with two 6 × 2 mm magnets: press one into each of its two snap-fit pockets and one into each matching Ø 6.05 × 2.05 mm pocket in the panel, with opposite poles facing. The panel pockets do not go through the plate. The enclosure STL is included in the print download.",
    short: "OLED enclosure",
    model: "oled-enclosure",
    file: "OLED-Gehaeuse.stl",
    width: 48,
    height: 30,
    depth: 11.11,
    magnet: magnet6x2,
    magnets: [
      [-20, -9.25],
      [20, 10.75],
    ],
  },
  {
    // Sensor-Halter.stl: 28 × 29 × 8.9 mm (STL Z −0.48 to 8.42), for 25 × 25 mm
    // senseBox sensors. Its two Ø 6.15 × 2 mm magnet pockets are in the end face
    // at STL Y = 29, at (X, Z) = (6, 4) and (22, 4). The holder stands on that
    // end, 29 mm tall.
    id: ENCLOSURE_TYPES[1],
    name: "Sensor enclosure 25 × 25",
    hint: "Printed 28 × 9 × 29 mm holder for a 25 × 25 mm senseBox sensor. It stands upright on the panel, 29 mm tall, and holds on with two 6 × 2 mm magnets in its top end: press one into each of its two snap-fit pockets and one into each matching Ø 6.05 × 2.05 mm pocket in the panel, with opposite poles facing. The panel pockets do not go through the plate. The holder STL is included in the print download.",
    short: "sensor enclosure",
    model: "sensor-enclosure",
    file: "Sensor-Halter.stl",
    width: 28,
    height: 8.9,
    depth: 29,
    standing: true,
    origin: [0, -0.48],
    magnet: magnet6x2,
    magnets: [
      [-8, 0.03],
      [8, 0.03],
    ],
  },
  {
    // Luefter-Clip.stl: 30 × 13 × 31 mm (STL X −2 to 28), a clip that holds a
    // small fan upright. Its two Ø 6.15 × 2 mm magnet pockets are in its base at
    // STL Z = 0, at (5, 6.5) and (21, 6.5).
    id: ENCLOSURE_TYPES[2],
    name: "Fan clip",
    hint: "Printed 30 × 13 × 31 mm clip that holds a small fan upright on the panel. It holds on with two 6 × 2 mm magnets in its base: press one into each of its two snap-fit pockets and one into each matching Ø 6.05 × 2.05 mm pocket in the panel, with opposite poles facing. The panel pockets do not go through the plate. The clip STL is included in the print download.",
    short: "fan clip",
    model: "fan-clip",
    file: "Luefter-Clip.stl",
    width: 30,
    height: 13,
    depth: 31,
    origin: [-2, 0],
    magnet: magnet6x2,
    magnets: [
      [-8, 0],
      [8, 0],
    ],
  },
];
/** The OLED enclosure, kept by name for callers that need that one. */
export const enclosureDefinition = enclosureTypes[0];
export const enclosureType = (id) => enclosureTypes.find((e) => e.id === id);
export const isEnclosure = (c) => !!enclosureType(c.type);
export const enclosures = (p) => (p.cutouts || []).filter(isEnclosure);
/** "4 × 2 mm magnets" style label for an enclosure type. */
export const magnetLabel = (e) => `${e.magnet.diameter} × ${e.magnet.thickness} mm magnets`;

/**
 * Whether the STL's X axis is reversed for enclosure `c`. Each panel's SVG
 * coordinates are seen from inside or outside depending on the panel and the
 * side the enclosure is on; it is flipped where needed so it is never mirrored.
 * model3d.js derives the same sign from the panel frame, and a test checks
 * that they agree.
 */
export const enclosureMirror = (c) =>
  (["base", "front", "right"].includes(c.panel) ? -1 : 1) * (mountsOutside(c) ? 1 : -1);

/** Outline of a placed enclosure on its panel. */
export function enclosureFootprint(c) {
  const { width: w, height: h } = enclosureType(c.type);
  return rectPoints({ x: -w / 2, y: -h / 2, w, h }).map((v) => placePoint(v, c, c.rotation));
}

/** Blind magnet pockets in the panel, opening on the enclosure's side, in panel coordinates. */
export function enclosurePockets(c) {
  const e = enclosureType(c.type),
    sx = enclosureMirror(c),
    face = mountsOutside(c) ? "outer" : "inner";
  return e.magnets.map(([x, y]) => {
    const [cx, cy] = placePoint([sx * x, y], c, c.rotation);
    return {
      x: cx,
      y: cy,
      r: e.magnet.d3 / 2,
      depth: e.magnet.pocketDepth,
      face,
      owner: c.id,
    };
  });
}

/** Where STL point [x, y, z] of enclosure `e` lands after prepareEnclosureGeometry. */
export function preparedPoint(e, [x, y, z]) {
  const [ox, oy] = e.origin || [0, 0];
  return e.standing
    ? [x - ox - e.width / 2, z - oy - e.height / 2, e.depth - y]
    : [x - ox - e.width / 2, y - oy - e.height / 2, z];
}

/**
 * Centre a loaded enclosure STL on its footprint with the magnet face at Z = 0
 * and the enclosure extending towards +Z. The geometry is not mirrored.
 */
export function prepareEnclosureGeometry(geometry, e = enclosureDefinition) {
  // A quarter turn about X takes STL (x, y, z) to (x, z, -y): the top end at
  // STL Y = depth becomes the magnet face, and the enclosure stands upright.
  if (e.standing) geometry.rotateX(-Math.PI / 2);
  const [ox, oy] = e.origin || [0, 0];
  geometry.translate(-ox - e.width / 2, -oy - e.height / 2, e.standing ? e.depth : 0);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.userData.handedness = 1;
  return geometry;
}
