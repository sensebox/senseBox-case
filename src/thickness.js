export const wallThickness = (p) =>
  p.fullPrint || p.printedPanels ? (p.printedWallThickness ?? 3) : p.thickness;
export const panelThickness = (p, q) =>
  q.printedLevel
    ? (q.printThickness ?? p.thickness)
    : q.axis
      ? p.divThickness
      : ["front", "back", "left", "right"].includes(q.id)
        ? wallThickness(p)
        : p.thickness;

export const levelThickness = (p, l) =>
  l.fabrication === "printed" ? (l.thickness ?? p.thickness) : p.thickness;

export function isPrintedPanel(p, q) {
  return q.level ? !!q.printedLevel : !!(p.fullPrint || p.printedPanels);
}
