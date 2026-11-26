export function viewParts(model) {
  const parts = [];
  model.traverse((o) => {
    if (o.userData.partId) {
      const ownMesh = (child) =>
        child.isMesh || child.children.some((c) => !c.userData.partId && ownMesh(c));
      if (ownMesh(o)) parts.push({ id: o.userData.partId, name: o.name });
    }
  });
  return parts;
}
export function applyPartVisibility(model, states, ghost = false) {
  model.traverse((o) => {
    if (o.userData.partId) o.visible = states[o.userData.partId] !== "hidden";
    let part = o,
      ghosted = ghost;
    while (part && part !== model) {
      if (part.userData.partId && states[part.userData.partId] === "ghost") ghosted = true;
      part = part.parent;
    }
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      const original = (m.userData.visibilityOriginal ??= {
        opacity: m.opacity,
        transparent: m.transparent,
        depthWrite: m.depthWrite,
      });
      m.opacity = ghosted ? Math.min(original.opacity, 0.2) : original.opacity;
      m.transparent = ghosted || original.transparent;
      m.depthWrite = ghosted ? false : original.depthWrite;
      m.needsUpdate = true;
    }
  });
}
export function hitPart(intersections, model) {
  for (const hit of intersections) {
    if (!hit.object.isMesh) continue;
    let o = hit.object,
      part = null,
      visible = true;
    while (o && o !== model) {
      if (!o.visible) visible = false;
      if (!part && o.userData.partId) part = o.userData.partId;
      o = o.parent;
    }
    if (visible && part) return part;
  }
  return null;
}
