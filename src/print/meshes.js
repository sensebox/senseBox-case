// Mesh helpers shared by the browser and the printing worker.
import { asset } from "../assets.js";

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

export const REFERENCE_CORNER_URL = asset("reference/corner.stl");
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

// Manifold objects live in WASM memory and must be deleted explicitly.
// `withManifolds` hands the callback a `keep` function that registers each
// temporary object and deletes them all (newest first) when the callback ends.
export function withManifolds(fn) {
  const owned = [];
  const keep = (o) => (owned.push(o), o);
  try {
    return fn(keep);
  } finally {
    for (const o of owned.reverse()) o.delete();
  }
}

/**
 * A Manifold solid as flat `positions` / `indices` arrays plus its volume.
 * Throws `invalid` when it is not a watertight solid and `disconnected` when
 * it falls apart into several pieces.
 */
export function solidMesh(solid, { invalid, disconnected = invalid }) {
  if (solid.status() !== "NoError" || solid.isEmpty()) throw new Error(invalid);
  const pieces = solid.decompose(),
    connected = pieces.length === 1;
  pieces.forEach((piece) => piece.delete());
  if (!connected) throw new Error(disconnected);
  const mesh = solid.getMesh(),
    positions = new Float32Array(mesh.numVert * 3);
  for (let i = 0; i < mesh.numVert; i++)
    positions.set(mesh.vertProperties.subarray(i * mesh.numProp, i * mesh.numProp + 3), i * 3);
  return { positions, indices: new Uint32Array(mesh.triVerts), volume: solid.volume() };
}
