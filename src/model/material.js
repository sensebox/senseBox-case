import { engravingMarkup } from "../cutouts/cutouts.js";
import { panels, panelMarkup } from "./geometry.js";

export const sheetSizes = {
  A0: [841, 1189],
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
};
export const defaultMaterial = { size: "A4", width: 210, height: 297, margin: 5, rotate: true };

// Greedy rectangular packing: split each free rectangle into disjoint spaces.
// Bounds include kerf; the extra gap is reserved on the right and bottom.
export function materialLayout(p, material) {
  const { width, height, margin, rotate } = material;
  const errors = [];
  if (
    ![width, height, margin, p.gap, p.kerf].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    margin < 0 ||
    p.gap < 0 ||
    p.kerf < 0 ||
    2 * margin >= Math.min(width, height)
  ) {
    return {
      groups: [],
      errors: [
        "Enter positive sheet dimensions and an edge margin smaller than half the shortest side.",
      ],
      sheetCount: 0,
      stockArea: 0,
    };
  }
  const groups = [];
  for (const part of panels(p).filter((q) => !q.printedLevel)) {
    const thickness = part.axis ? p.divThickness : p.thickness;
    let group = groups.find((g) => g.thickness === thickness);
    if (!group) {
      group = { thickness, sheets: [], boundsArea: 0 };
      groups.push(group);
    }
    const xs = part.outline.map((v) => v[0]),
      ys = part.outline.map((v) => v[1]);
    const minX = Math.min(...xs),
      minY = Math.min(...ys);
    const w = Math.max(...xs) - minX,
      h = Math.max(...ys) - minY;
    (group.pending ||= []).push({ part, minX, minY, w, h });
    group.boundsArea += w * h;
  }
  for (const group of groups) {
    group.pending.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
    for (const item of group.pending) {
      const variants = [{ w: item.w, h: item.h, rotated: false }];
      if (rotate) variants.push({ w: item.h, h: item.w, rotated: true });
      const fits = (v, r) => v.w + p.gap <= r.w + 1e-8 && v.h + p.gap <= r.h + 1e-8;
      const empty = {
        x: margin,
        y: margin,
        w: width - 2 * margin + p.gap,
        h: height - 2 * margin + p.gap,
      };
      if (!variants.some((v) => fits(v, empty))) {
        errors.push(
          `${item.part.name} (${item.w.toFixed(1)} × ${item.h.toFixed(1)} mm) does not fit the sheet with its edge margins.`,
        );
        continue;
      }
      let best;
      const search = () =>
        group.sheets.forEach((sheet) =>
          sheet.free.forEach((r, index) =>
            variants.forEach((v) => {
              if (!fits(v, r)) return;
              const score = r.w * r.h - (v.w + p.gap) * (v.h + p.gap);
              if (!best || score < best.score) best = { sheet, r, index, v, score };
            }),
          ),
        );
      search();
      if (!best) {
        group.sheets.push({ parts: [], free: [empty] });
        search();
      }
      const { sheet, r, index, v } = best;
      const usedW = v.w + p.gap,
        usedH = v.h + p.gap;
      sheet.free.splice(index, 1);
      if (r.w > usedW) sheet.free.push({ x: r.x + usedW, y: r.y, w: r.w - usedW, h: usedH });
      if (r.h > usedH) sheet.free.push({ x: r.x, y: r.y + usedH, w: r.w, h: r.h - usedH });
      const transform = v.rotated
        ? `translate(${r.x + item.h} ${r.y}) rotate(90) translate(${-item.minX} ${-item.minY})`
        : `translate(${r.x - item.minX} ${r.y - item.minY})`;
      sheet.parts.push({ ...item, x: r.x, y: r.y, width: v.w, height: v.h, transform });
    }
    delete group.pending;
    group.stockArea = group.sheets.length * width * height;
    group.utilization = group.stockArea ? (group.boundsArea / group.stockArea) * 100 : 0;
  }
  const sheetCount = groups.reduce((sum, g) => sum + g.sheets.length, 0);
  return { groups, errors, sheetCount, stockArea: sheetCount * width * height };
}

export function sheetMarkup(p, sheet, engrave = false) {
  return sheet.parts
    .map(
      ({ part, transform }) =>
        `<g id="${part.id}" transform="${transform}">${engrave ? engravingMarkup(part, p) : panelMarkup(part, p)}</g>`,
    )
    .join("");
}

export function sheetSVG(p, material, sheet) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${material.width}mm" height="${material.height}mm" viewBox="0 0 ${material.width} ${material.height}"><title>Case Lab — millimetres; red cut</title><g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.05">${sheetMarkup(p, sheet)}</g><g id="ENGRAVE" fill="none" stroke="#0000ff" stroke-width="0.1">${sheetMarkup(p, sheet, true)}</g></svg>`;
}
