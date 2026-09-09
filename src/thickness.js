export const wallThickness=p=>(p.fullPrint||p.printedPanels)?(p.printedWallThickness??3):p.thickness;
export const panelThickness=(p,q)=>q.axis?p.divThickness:['front','back','left','right'].includes(q.id)?wallThickness(p):p.thickness;
