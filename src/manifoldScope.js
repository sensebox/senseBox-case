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
