import { placePoint, rectPoints } from "../model/polygons.js";
import mesh from "./mcu-holder-mesh.json" with { type: "json" };

// Exact reference STL vertices, centred in XY with the rail bottoms at Z = 0.
export const holderDefinition = {
  id: "mcu-s2-acrylic-holder",
  name: "MCU-S2 acrylic plate holder",
  width: 76,
  height: 83.5,
  depth: 8.013045310974121,
  attachment: true,
};
export const isHolder = (c) => c.type === holderDefinition.id;
export const holders = (p) => (p.cutouts || []).filter(isHolder);
export const holderMesh = () => ({
  name: holderDefinition.name,
  positions: new Float32Array(mesh.positions),
  indices: new Uint32Array(mesh.indices),
});
export function holderFootprint(c) {
  return rectPoints({ x: -38, y: -41.75, w: 76, h: 83.5 }).map((v) => placePoint(v, c, c.rotation));
}
export function placedHolders(p, wasm, z, keep) {
  if (!holders(p).length) return [];
  const data = holderMesh(),
    solid = keep(
      new wasm.Manifold(
        new wasm.Mesh({ numProp: 3, vertProperties: data.positions, triVerts: data.indices }),
      ),
    );
  if (solid.status() !== "NoError") throw new Error("Could not read MCU-S2 holder geometry.");
  return holders(p).map((c) =>
    keep(keep(solid.rotate([0, 0, c.rotation])).translate([c.x, c.y, z])),
  );
}
