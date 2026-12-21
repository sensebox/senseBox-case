import { boardModels, prepareBoardGeometry } from "../cutouts/electronics.js";
import { enclosureTypes, prepareEnclosureGeometry } from "../cutouts/enclosures.js";

/** STL models of the boards and enclosures, with `prepare` to place their geometry on a panel. */
export const partModels = [
  ...boardModels.map((model) => ({ ...model, prepare: (g) => prepareBoardGeometry(g, model) })),
  ...enclosureTypes.map((e) => ({
    ...e,
    id: e.model,
    prepare: (g) => prepareEnclosureGeometry(g, e),
  })),
];
