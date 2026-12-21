import { loadReferenceCorner } from "./meshes.js";
import { selectedInsert } from "../model/inserts.js";
import { createLevelCorner, levelsAvailable } from "../model/levels.js";
import { createPrintedPanels } from "./printedPanels.js";
import Module from "manifold-3d";
import wasmURL from "manifold-3d/manifold.wasm?url";
import { createPrintedCase } from "./printedCase.js";

const ready = Module({ locateFile: () => wasmURL }).then((wasm) => {
  wasm.setup();
  return wasm;
});
self.onmessage = async ({ data }) => {
  try {
    const wasm = await ready;
    const result = data.printedPanels
      ? createPrintedPanels(data, wasm)
      : data.fullPrint
        ? createPrintedCase(data, wasm)
        : {};
    if (
      (data.levels?.length && levelsAvailable(data)) ||
      (selectedInsert(data)?.printed && !data.fullPrint && !data.laserOnly)
    ) {
      const ids = (data.levels || [])
        .filter((l) => l.fabrication === "printed")
        .map((l) => "level-" + l.id);
      if (ids.length && !data.printedPanels)
        Object.assign(result, createPrintedPanels(data, wasm, ids));
      if (!data.fullPrint) {
        result.levelCorner = createLevelCorner(data, wasm, await loadReferenceCorner());
      }
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error.message || "Could not generate the printed case." });
  }
};
