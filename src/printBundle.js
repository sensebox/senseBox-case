import { zipSync, strToU8 } from "fflate";
import { validate, panels, cornerSTL } from "./geometry.js";
import { printedSTL } from "./printedCase.js";
import { cornerPrintOrientation, levelsAvailable } from "./levelSupports.js";
import { selectedInsert } from "./inserts.js";
import { removableWalls } from "./mixedWalls.js";
import { holders, holderMesh } from "./mcuHolder.js";
import { serializeProject, projectFilename } from "./project.js";

export async function printBundle({ p, name, material, printed, loadCorner = cornerSTL }) {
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
    const generated = (levelsAvailable(p) && p.levels?.length) || selectedInsert(p)?.printed;
    const corner = generated
      ? requireMesh(printed?.levelCorner && cornerPrintOrientation(printed.levelCorner))
      : await loadCorner(p);
    for (let i = 1; i <= 4; i++) add(`printed/corner-${i}.stl`, corner);
  }
  if (!p.fullPrint && !p.printedPanels)
    for (const [i] of holders(p).entries())
      add(`printed/mcu-s2-holder-${i + 1}.stl`, printedSTL(holderMesh()));
  files[projectFilename(name)] = strToU8(serializeProject(name, p, material));
  return zipSync(files, { level: 6 });
}
