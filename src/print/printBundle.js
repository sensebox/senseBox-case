import { zipSync, strToU8 } from "fflate";
import { asset } from "../assets.js";
import { validate, panels, cornerSTL } from "../model/geometry.js";
import { printedSTL } from "./printedCase.js";
import { cornerPrintOrientation } from "../model/levels.js";
import { needsGeneratedCorner, removableWalls } from "../model/fabrication.js";
import { holders, holderMesh } from "../cutouts/mcuHolder.js";
import { enclosureTypes, enclosures } from "../cutouts/enclosures.js";
import { serializeProject, projectFilename } from "../project/project.js";

const loadReference = async (file) => {
  const response = await fetch(asset("reference/sensebox-layouts/" + file));
  if (!response.ok) throw new Error(`Could not load ${file}. Please try again.`);
  return response.arrayBuffer();
};

export async function printBundle({
  p,
  name,
  material,
  printed,
  loadCorner = cornerSTL,
  loadAsset = loadReference,
}) {
  const errors = validate(p);
  if (errors.length) throw new Error("Resolve the dimension warnings before downloading.");
  const files = {},
    add = (filename, data) => {
      files[filename] = new Uint8Array(data);
    };
  const requireMesh = (data) => {
    if (!data) throw new Error("Printed parts are still generating. Please wait.");
    return printedSTL(data);
  };
  if (p.fullPrint) {
    add("printed/body.stl", requireMesh(printed?.body));
    if (p.lid) add("printed/lid.stl", requireMesh(printed?.lid));
  }
  const plates = panels(p).filter((q) =>
    p.printedPanels
      ? !q.level || q.printedLevel
      : q.printedLevel || removableWalls(p).includes(q.id),
  );
  for (const q of plates) add(`printed/${q.id}.stl`, requireMesh(printed?.panels?.[q.id]));
  if (!p.fullPrint && !p.laserOnly) {
    const corner = needsGeneratedCorner(p)
      ? requireMesh(printed?.levelCorner && cornerPrintOrientation(printed.levelCorner))
      : await loadCorner(p);
    for (let i = 1; i <= 4; i++) add(`printed/corner-${i}.stl`, corner);
  }
  if (!p.fullPrint && !p.printedPanels)
    for (const [i] of holders(p).entries())
      add(`printed/mcu-s2-holder-${i + 1}.stl`, printedSTL(holderMesh()));
  // Display enclosures print as supplied; their magnets need no extra parts.
  for (const e of enclosureTypes) {
    const placed = enclosures(p).filter((c) => c.type === e.id);
    if (!placed.length) continue;
    const shell = await loadAsset(e.file);
    for (const [i] of placed.entries()) add(`printed/${e.model}-${i + 1}.stl`, shell);
  }
  files[projectFilename(name)] = strToU8(serializeProject(name, p, material));
  return zipSync(files, { level: 6 });
}
