import { useState } from "react";
import { alignShapes, centerShapes } from "../cutouts/shapeEditing.js";
import { holderDefinition } from "../cutouts/mcuHolder.js";
import { enclosureType } from "../cutouts/enclosures.js";
import { printedThread } from "../model/threads.js";
import { bossSettings } from "../cutouts/mountingBosses.js";
import { definition, extras } from "../cutouts/cutouts.js";
import { boardModels } from "../cutouts/electronics.js";

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Arrow-key nudge distance: Shift for 10 mm, Alt for 0.1 mm, otherwise 1 mm. */
export const nudgeDistance = (e) => (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);

/**
 * Whether a component of `type` may sit on panel `q`: the holder needs the base,
 * and the magnet enclosures need an outer panel.
 */
export function fitsPanel(type, q) {
  if (type === holderDefinition.id) return q.id === "base";
  if (enclosureType(type)) return !q.axis && !q.level;
  return true;
}

/**
 * The placement record for a new component of `type`, or null if it cannot go
 * on panel `q`. `model` picks one of several board models sharing a hole pattern.
 */
export function newComponent(type, q, at, model) {
  if (!fitsPanel(type, q)) return null;
  const d = definition(type);
  if (!d) return null;
  const item = { id: crypto.randomUUID(), type, panel: q.id, ...at, rotation: 0 };
  if (boardModels.some((m) => m.id === model && m.pattern === type)) item.model = model;
  if (!d.paths)
    Object.assign(item, {
      width: d.width,
      height: d.height,
      clearance: extras.includes(d) || d.attachment || enclosureType(type) ? 0 : 0.3,
      ...(type === "keyhole-mount" ? { slotWidth: 3 } : {}),
      ...(d.count ? { count: d.count, spacing: d.spacing } : {}),
      ...(d.engrave ? { text: "senseBox" } : {}),
    });
  return item;
}

/**
 * Selection and editing actions for placed components, shared by the 2D panel
 * editor and the 3D view. Selection holds component ids across all panels.
 */
export function useComponentEditing(p, setP) {
  const [selected, setSelected] = useState([]);
  const cutouts = p.cutouts || [];
  const setCutouts = (fn) => setP((s) => ({ ...s, cutouts: fn(s.cutouts || []) }));

  function update(id, patch) {
    setCutouts((list) =>
      list.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        // Keep automatically sized bosses in step with printed-thread engagement.
        const thread = printedThread(
          next.mountInsert,
          next.screwLength ?? 8,
          next.clampedThickness ?? 2,
          next.threadTolerance ?? 0.15,
        );
        if (thread && ["screwLength", "clampedThickness", "mountInsert"].some((k) => k in patch)) {
          const previous = bossSettings(c),
            automatic =
              !c.bossHeight || (previous && Math.abs(c.bossHeight - (previous.depth + 1)) < 1e-6);
          next.bossHeight = automatic
            ? thread.depth + 1
            : Math.max(next.bossHeight || 0, thread.depth + 1);
        }
        return next;
      }),
    );
  }
  // New components go to the requested spot (default: panel centre), stepping
  // aside from anything already placed there.
  function freeSpot(q, at = { x: q.w / 2, y: q.h / 2 }) {
    const taken = cutouts.filter((c) => c.panel === q.id);
    let { x, y } = at;
    for (let i = 0; i < 10 && taken.some((c) => Math.hypot(c.x - x, c.y - y) < 1); i++) {
      x += 10;
      y += 10;
    }
    return { x: +x.toFixed(2), y: +y.toFixed(2) };
  }
  function insert(item) {
    setCutouts((list) => [...list, item]);
    setSelected([item.id]);
    return item;
  }
  function add(q, type, at, model) {
    const item = newComponent(type, q, freeSpot(q, at), model);
    return item ? insert(item) : null;
  }
  async function importFile(q, file) {
    if (file.size > 500000) throw new Error("SVG is too large (maximum 500 KB).");
    const { importSVG } = await import("../cutouts/svgImport.js");
    const imported = importSVG(await file.text());
    return insert({
      ...imported,
      id: crypto.randomUUID(),
      name: file.name.slice(0, 200),
      panel: q.id,
      ...freeSpot(q),
      rotation: 0,
    });
  }
  function duplicate(c) {
    return insert({ ...c, id: crypto.randomUUID(), x: c.x + 5, y: c.y + 5 });
  }
  function removeIds(ids) {
    setCutouts((list) => list.filter((item) => !ids.includes(item.id)));
    setSelected((current) => current.filter((id) => !ids.includes(id)));
  }
  const remove = (c) => removeIds([c.id]);
  function select(id, extend = false) {
    setSelected((ids) =>
      id === null
        ? []
        : extend
          ? ids.includes(id)
            ? ids.filter((value) => value !== id)
            : [...ids, id]
          : [id],
    );
  }
  const align = (ids, axis) => setCutouts((list) => alignShapes(list, ids, axis));
  const center = (q, ids, axis) =>
    setCutouts((list) => centerShapes(list, ids, { x: q.w / 2, y: q.h / 2 }, axis));
  // Turn components about their centres; Skadis mounts stay at quarter turns anyway.
  function rotate(ids, degrees) {
    setCutouts((list) =>
      list.map((c) =>
        ids.includes(c.id)
          ? { ...c, rotation: ((Math.round((c.rotation || 0) + degrees) % 360) + 360) % 360 }
          : c,
      ),
    );
  }
  function nudge(ids, dx, dy) {
    setCutouts((list) =>
      list.map((c) =>
        ids.includes(c.id) ? { ...c, x: +(c.x + dx).toFixed(2), y: +(c.y + dy).toFixed(2) } : c,
      ),
    );
  }

  /**
   * Keyboard shortcuts for the selected components among `items`. Returns true
   * when the key was handled. Escape clears the selection.
   */
  function handleKey(e, items) {
    const cmd = e.metaKey || e.ctrlKey,
      key = e.key.toLowerCase(),
      chosen = items.filter((c) => selected.includes(c.id)),
      ids = chosen.map((c) => c.id);
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
      return true;
    };
    if (cmd && key === "a") {
      setSelected(items.map((c) => c.id));
      return handled();
    }
    if (!chosen.length) return false;
    if (e.key === "Escape") {
      setSelected([]);
      return handled();
    }
    if (["Delete", "Backspace"].includes(e.key)) {
      removeIds(ids);
      return handled();
    }
    if (cmd && key === "d") {
      const copies = chosen.map((c) => ({ ...c, id: crypto.randomUUID(), x: c.x + 5, y: c.y + 5 }));
      setCutouts((list) => [...list, ...copies]);
      setSelected(copies.map((c) => c.id));
      return handled();
    }
    if (key === "r" && !cmd && !e.altKey) {
      rotate(ids, e.shiftKey ? -90 : 90);
      return handled();
    }
    const direction = ARROWS[e.key];
    if (!direction) return false;
    const distance = nudgeDistance(e);
    nudge(ids, direction[0] * distance, direction[1] * distance);
    return handled();
  }

  return {
    selected,
    setSelected,
    select,
    update,
    add,
    insert,
    importFile,
    duplicate,
    remove,
    removeIds,
    align,
    center,
    rotate,
    nudge,
    handleKey,
  };
}
