// Binary STL helpers. Layout: 80-byte header, uint32 triangle count, then
// 50 bytes per triangle (normal, three vertices, attribute count).
const HEADER = 84,
  TRIANGLE = 50;

export const triangleCount = (view) => view.getUint32(80, true);

/** Offset of vertex `j` (0–2) of triangle `i`. */
export const vertexOffset = (i, j) => HEADER + i * TRIANGLE + 12 + j * 12;

export function readVertex(view, i, j) {
  const at = vertexOffset(i, j);
  return [view.getFloat32(at, true), view.getFloat32(at + 4, true), view.getFloat32(at + 8, true)];
}

/** Parse a binary STL into an array of triangles, each `[[x,y,z] × 3]`. */
export function readTriangles(buffer) {
  const view = new DataView(buffer);
  return Array.from({ length: triangleCount(view) }, (_, i) =>
    [0, 1, 2].map((j) => readVertex(view, i, j)),
  );
}

export const REFERENCE_CORNER_URL = "/reference/corner.stl";
let referenceCorner;
/**
 * Fetch the reference corner once per thread. Resolves to a fresh copy on
 * every call because callers transform the bytes in place.
 */
export async function loadReferenceCorner() {
  referenceCorner ??= fetch(REFERENCE_CORNER_URL).then((response) => {
    if (!response.ok) throw new Error("Could not load corner STL.");
    return response.arrayBuffer();
  });
  try {
    return (await referenceCorner).slice(0);
  } catch (error) {
    referenceCorner = undefined; // allow a retry after a network failure
    throw error;
  }
}
