import { createContext } from "react";

/** Shared between the lazily loaded 3D view and the editing overlay inside it. */
export const AssemblyContext = createContext({ thumbnails: {}, placeAtCentre: null });
