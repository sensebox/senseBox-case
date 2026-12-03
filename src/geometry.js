import { circlePoints, rectPoints } from "./polygons.js";
import { loadReferenceCorner, readVertex, triangleCount, vertexOffset } from "./stl.js";
import { holders, holderFootprint } from "./mcuHolder.js";
import { metricScrews } from "./threads.js";
import { levelPanels, validateLevels } from "./levels.js";
import { fingerPanel } from "./fingerJoints.js";
import { baseOutline, outlineBounds } from "./baseplate.js";
import { isPrintedPanel, wallThickness, panelThickness } from "./thickness.js";
import { drawnFace, mirrorAxis } from "./panelFaces.js";
import { mountingBosses } from "./mountingBosses.js";
import { pocketPanelMinimum, selectedInsert, screwDiameter } from "./inserts.js";
import { enclosurePockets, isEnclosure } from "./enclosures.js";
import {
  nearPolygons,
  placedCuts,
  cutMarkup,
  validateCutouts,
  engravingMarkup,
  validateDecorations,
  definition,
} from "./cutouts.js";
import { cornerDimensions, transformCornerVertex, wallInterior } from "./corner.js";
export const defaults = {
  // The lid drawing shows its inner face (panelFaces.js). Projects saved before
  // that have no lidView and are migrated when opened (project.js).
  lidView: "inside",
  cornerScrewLength: 10,
  levelScrewLength: 10,
  threadTolerance: 0.15,
  levelInsert: "none",
  laserOnly: false,
  fingerWidth: 10,
  baseFront: 0,
  baseRight: 0,
  baseBack: 0,
  baseLeft: 0,
  cutouts: [],
  fullPrint: false,
  printedPanels: false,
  mixedWalls: false,
  printedWallThickness: 3,
  cornerHoleOffset: 0,
  insert: "none",
  screwClearance: 0.3,
  width: 115,
  depth: 50,
  height: 50,
  thickness: 3,
  cornerSize: 11,
  cornerClearance: 0,
  overlap: 8,
  chamfer: 4,
  hole: 3.2,
  inset: 4.5,
  kerf: 0,
  gap: 5,
  clearance: 0.2,
  divThickness: 3,
  divHeight: 40,
  nx: 1,
  ny: 0,
  xPositions: null,
  yPositions: null,
  lid: true,
  wallTabs: true,
  tabHeight: 4,
  tabInset: 5,
};
const f = (n) => +n.toFixed(4);
export function tabLevels(p) {
  return [p.tabInset, p.divHeight - p.tabInset - p.tabHeight];
}
export function divPositions(p, axis) {
  const inside = cornerDimensions(p).interior;
  const custom = p[axis + "Positions"];
  if (Array.isArray(custom))
    return custom
      .map((v) => inside + v * (p[axis === "x" ? "width" : "depth"] - 2 * inside))
      .sort((a, b) => a - b);
  let n = p[axis === "x" ? "nx" : "ny"];
  let len = p[axis === "x" ? "width" : "depth"] - 2 * inside;
  return Array.from({ length: n }, (_, i) => inside + (len * (i + 1)) / (n + 1));
}
export function dividerSegments(p) {
  const inside = cornerDimensions(p).interior;
  return ["x", "y"].flatMap((axis) =>
    divPositions(p, axis).map((at, index) => {
      const span = p[axis + "Spans"]?.[index],
        opposite = divPositions(p, axis === "x" ? "y" : "x");
      const start =
        span?.side === "end"
          ? opposite[span.target] + p.divThickness / 2
          : wallInterior(p, axis === "x" ? "front" : "left");
      const end =
        span?.side === "start"
          ? opposite[span.target] - p.divThickness / 2
          : p[axis === "x" ? "depth" : "width"] - wallInterior(p, axis === "x" ? "back" : "right");
      return {
        axis,
        at,
        index,
        start,
        end,
        startWall: span?.side !== "end",
        endWall: span?.side !== "start",
        span,
      };
    }),
  );
}
export function compartmentCount(p) {
  const segments = dividerSegments(p);
  return (
    1 +
    segments.length +
    segments
      .filter((a) => a.axis === "x")
      .reduce(
        (sum, a) =>
          sum +
          segments.filter(
            (b) =>
              b.axis === "y" && b.at > a.start && b.at < a.end && a.at > b.start && a.at < b.end,
          ).length,
        0,
      )
  );
}
export function panels(p) {
  let { width: w, depth: d, height: h, thickness: t, overlap: o, kerf: k } = p;
  const cd = cornerDimensions(p),
    inside = cd.interior;
  o = cd.setback;
  let data = [
    { id: "base", name: "Base", w, h: d, ch: p.laserOnly ? 0 : p.chamfer },
    { id: "lid", name: "Lid", w, h: d, ch: p.laserOnly ? 0 : p.chamfer },
    { id: "front", name: "Front", w: w - 2 * o, h },
    { id: "back", name: "Back", w: w - 2 * o, h },
    { id: "left", name: "Left", w: d - 2 * o, h },
    { id: "right", name: "Right", w: d - 2 * o, h },
  ].filter((x) => x.id !== "lid" || p.lid);
  const segments = dividerSegments(p);
  data.push(...levelPanels(p));
  segments.forEach((segment) => {
    const { axis, at, index, start, end, startWall, endWall } = segment;
    const leftTab = startWall ? (p.wallTabs ? wallThickness(p) : 0) : p.divThickness,
      rightTab = endWall ? (p.wallTabs ? wallThickness(p) : 0) : p.divThickness;
    data.push({
      ...segment,
      id: "d" + axis + index,
      name: `${axis.toUpperCase()} divider ${index + 1}`,
      w: end - start - p.clearance + leftTab + rightTab,
      h: p.divHeight,
      leftTab,
      rightTab,
      origin: start + p.clearance / 2 - leftTab,
    });
  });
  let y = 0;
  return data.map((q) => {
    q.x = p.gap;
    q.y = y + p.gap;
    y += q.h + p.gap;
    let holes = [];
    // Blind pockets: magnets under the corners, and for the display enclosures.
    q.pockets = (p.cutouts || [])
      .filter((c) => c.panel === q.id && isEnclosure(c))
      .flatMap(enclosurePockets);
    const magnet = !p.laserOnly && selectedInsert(p)?.magnet ? selectedInsert(p) : null;
    if (q.ch !== undefined)
      for (let x of [cd.screwInset, q.w - cd.screwInset])
        for (let yy of [cd.screwInset, q.h - cd.screwInset])
          if (!magnet) holes.push({ x, y: yy, r: screwDiameter(p) / 2 });
          // A fused printed body has no separate base to hold on with magnets.
          else if (!(p.fullPrint && q.id === "base"))
            q.pockets.push({
              x,
              y: yy,
              r: magnet.d3 / 2,
              depth: magnet.pocketDepth,
              face: "inner",
            });
    q.holes = q.level ? q.levelHoles : holes;
    // Export and 3D preview share this outline and these cutouts.
    q.rects = [];
    if (p.wallTabs && !q.axis) {
      const axis = ["front", "back"].includes(q.id)
        ? "x"
        : ["left", "right"].includes(q.id)
          ? "y"
          : null;
      if (axis)
        for (const { at } of segments.filter(
          (s) => s.axis === axis && (["front", "left"].includes(q.id) ? s.startWall : s.endWall),
        ))
          for (const yy of tabLevels(p))
            q.rects.push({
              x: at - o - (p.divThickness + p.clearance) / 2,
              y: h - p.divHeight + yy - p.clearance / 2,
              w: p.divThickness + p.clearance,
              h: p.tabHeight + p.clearance,
              r: 0,
              joint: true,
            });
    }
    if (q.axis)
      for (const source of segments.filter(
        (s) => s.axis !== q.axis && s.span?.target === q.index,
      )) {
        for (const yy of tabLevels(p))
          q.rects.push({
            x: source.at - q.origin - (p.divThickness + p.clearance) / 2,
            y: yy - p.clearance / 2,
            w: p.divThickness + p.clearance,
            h: p.tabHeight + p.clearance,
            r: 0,
            joint: true,
            internal: true,
          });
      }
    let slots = q.axis
      ? segments
          .filter(
            (s) =>
              s.axis !== q.axis && s.at > q.start && s.at < q.end && q.at > s.start && q.at < s.end,
          )
          .map((s) => s.at - q.origin)
      : [];
    let sw = p.divThickness + p.clearance - k,
      top = -k / 2,
      bot = q.h + k / 2,
      pts = [];
    if (q.axis) {
      const a = q.leftTab - k / 2,
        b = q.w - q.rightTab + k / 2;
      pts = [[a, top]];
      if (q.axis === "x")
        for (const v of slots)
          pts.push(
            [v - sw / 2, top],
            [v - sw / 2, q.h / 2 + p.clearance / 2 - k / 2],
            [v + sw / 2, q.h / 2 + p.clearance / 2 - k / 2],
            [v + sw / 2, top],
          );
      pts.push([b, top]);
      if (q.rightTab)
        for (const yy of tabLevels(p))
          pts.push(
            [b, yy - k / 2],
            [q.w + k / 2, yy - k / 2],
            [q.w + k / 2, yy + p.tabHeight + k / 2],
            [b, yy + p.tabHeight + k / 2],
          );
      pts.push([b, bot]);
      if (q.axis === "y")
        for (const v of slots.slice().reverse())
          pts.push(
            [v + sw / 2, bot],
            [v + sw / 2, q.h / 2 - p.clearance / 2 + k / 2],
            [v - sw / 2, q.h / 2 - p.clearance / 2 + k / 2],
            [v - sw / 2, bot],
          );
      pts.push([a, bot]);
      if (q.leftTab)
        for (const yy of tabLevels(p).slice().reverse())
          pts.push(
            [a, yy + p.tabHeight + k / 2],
            [-k / 2, yy + p.tabHeight + k / 2],
            [-k / 2, yy - k / 2],
            [a, yy - k / 2],
          );
    } else {
      let a = -k / 2,
        b = q.w + k / 2,
        c = q.ch || 0;
      pts = [
        [a + c, top],
        [b - c, top],
        [b, top + c],
        [b, bot - c],
        [b - c, bot],
        [a + c, bot],
        [a, bot - c],
        [a, top + c],
      ];
    }
    if (q.level) pts = q.levelOutline;
    q.coreOutline = pts;
    if (q.id === "base") pts = baseOutline(p, pts);
    q.outline = pts;
    if (p.laserOnly && !q.level) {
      fingerPanel(q, p);
      pts = q.outline;
    }
    q.path = "M" + pts.map((pt) => pt.map(f).join(",")).join("L") + "Z";
    q.extra = q.rects
      .map(
        (r) =>
          `<rect x="${f(r.x + k / 2)}" y="${f(r.y + k / 2)}" width="${f(r.w - k)}" height="${f(r.h - k)}" rx="${f(Math.max(0, r.r - k / 2))}"/>`,
      )
      .join("");
    q.customCuts = (p.cutouts || []).filter((c) => c.panel === q.id).flatMap((c) => placedCuts(c));
    q.customSVG = cutMarkup(
      (p.cutouts || []).filter((c) => c.panel === q.id).flatMap((c) => placedCuts(c, k)),
    );
    return q;
  });
}
export function panelMarkup(q, p) {
  return (
    `<path d="${q.path}"/>` +
    q.holes
      .map(
        (v) => `<circle cx="${f(v.x)}" cy="${f(v.y)}" r="${f(Math.max(0.01, v.r - p.kerf / 2))}"/>`,
      )
      .join("") +
    q.extra +
    (q.customSVG || "")
  );
}
/** Engraving of panel `q` that only lands correctly on one face, by face. */
function facedEngraving(q, p) {
  // Pockets that match their own mirror image fit from either face.
  const axis = mirrorAxis(q),
    symmetric = (k, all) =>
      all.some(
        (m) => Math.abs(m.x - (axis - k.x)) < 1e-6 && Math.abs(m.y - k.y) < 1e-6 && m.r === k.r,
      );
  const faces = new Set();
  for (const face of ["inner", "outer"]) {
    const pockets = (q.pockets || []).filter((k) => k.face === face);
    if (pockets.some((k) => !symmetric(k, pockets))) faces.add(face);
  }
  // Engraved shapes and text go on the outer face.
  if (
    (p.cutouts || []).some((c) => c.panel === q.id && (definition(c.type)?.engrave || c.svgEngrave))
  )
    faces.add("outer");
  return faces;
}
/**
 * Whether a laser-cut panel is exported mirrored. A laser engraves the face that
 * lies up, and each drawing shows one face (see panelFaces.js). A panel whose
 * engraving belongs on the other face is exported as seen from that face, so
 * that face goes up.
 */
export function engravesOtherFace(q, p) {
  const faces = facedEngraving(q, p);
  return faces.size === 1 && !faces.has(drawnFace(q));
}
export function svg(p, selected) {
  let all = panels(p).filter((q) => !q.printedLevel);
  if (selected)
    all = all.filter((q) => q.id === selected).map((q) => ({ ...q, x: p.gap, y: p.gap }));
  let cursor = p.gap;
  all = all.map((q) => {
    const b = outlineBounds(q);
    const placed = { ...q, x: p.gap - b.x, y: cursor - b.y };
    cursor += b.h + p.gap;
    return placed;
  });
  let w = Math.max(...all.map((q) => outlineBounds(q).w)) + 2 * p.gap,
    h = cursor;
  // Panels worked from their other face are mirrored about their own centre.
  const place = (q) =>
    engravesOtherFace(q, p)
      ? `translate(${f(q.x + mirrorAxis(q))} ${q.y}) scale(-1 1)`
      : `translate(${q.x} ${q.y})`;
  const note = (q) => {
    const face = engravesOtherFace(q, p)
      ? drawnFace(q) === "inner"
        ? "outer"
        : "inner"
      : drawnFace(q);
    return `<title>${q.name}: seen from ${face === "inner" ? "inside" : "outside"}. Lay the sheet ${face} face up.</title>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}"><title>Case Lab — millimetres; red cut, blue engrave</title><g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.05">${all.map((q) => `<g id="${q.id}" transform="${place(q)}">${note(q)}${panelMarkup(q, p)}</g>`).join("")}</g><g id="ENGRAVE" fill="none" stroke="#0000ff" stroke-width="0.1">${all.map((q) => `<g transform="${place(q)}">${engravingMarkup(q, p, engravesOtherFace(q, p))}</g>`).join("")}</g></svg>`;
}
export function validate(p) {
  if (p.fullPrint || p.printedPanels) p = { ...p, kerf: 0 };
  const cd = cornerDimensions(p);
  let e = [];
  if (
    p.laserOnly &&
    (!Number.isFinite(p.fingerWidth) ||
      p.fingerWidth < 2 * p.thickness ||
      p.clearance >= p.thickness ||
      p.width < 10 * p.thickness ||
      p.depth < 10 * p.thickness)
  )
    e.push(
      "Finger joints need a target width of at least twice the sheet thickness, clearance smaller than the sheet thickness, and case width/depth of at least ten sheet thicknesses.",
    );
  if (!p.laserOnly && p.cornerHoleOffset) {
    const radius = cd.bore / 2,
      inset = cd.screwInset;
    const innerLimit = p.fullPrint && !p.mixedWalls ? cd.footprint : 8 * cd.scale + cd.delta;
    const chamfer = p.fullPrint ? p.chamfer : 4 * cd.scale;
    if (
      !Number.isFinite(p.cornerHoleOffset) ||
      p.cornerHoleOffset < 0 ||
      inset - radius < 1 ||
      innerLimit - inset - radius < 1 ||
      (2 * inset - chamfer) / Math.SQRT2 - radius < 1
    )
      e.push(
        "Corner hole offset leaves less than 1 mm of material around the pocket. Reduce the offset or increase reference body size.",
      );
  }
  if (
    (p.fullPrint || p.printedPanels) &&
    (!Number.isFinite(p.printedWallThickness) ||
      p.printedWallThickness < 0.6 ||
      p.printedWallThickness > 12)
  )
    e.push("Printed wall thickness must be between 0.6 and 12 mm.");
  if (!p.laserOnly && !p.fullPrint && selectedInsert(p) && p.height < 2 * cd.endDepth + 2)
    e.push(
      `Increase body height to at least ${(2 * cd.endDepth + 2).toFixed(1)} mm for the selected insert pockets and 2 mm between them.`,
    );
  if (p.width <= 2 * cd.footprint + 10 || p.depth <= 2 * cd.footprint + 10)
    e.push("Increase width or depth: corners need at least 10 mm between them.");
  if (p.height < 16) e.push("Corner height must be at least 16 mm to preserve its end features.");
  if (!p.laserOnly && (cd.setback >= cd.footprint || cd.setback < cd.interior))
    e.push(
      "Panel overlap must be at least the panel thickness and less than the corner footprint.",
    );
  if (p.divHeight > p.height || p.divHeight < 5)
    e.push("Divider height must be between 5 mm and the body height.");
  const magnet = !p.laserOnly && selectedInsert(p)?.magnet ? selectedInsert(p) : null;
  if (magnet && p.thickness < pocketPanelMinimum(magnet))
    e.push(
      `Base and lid must be at least ${pocketPanelMinimum(magnet)} mm thick for the ${magnet.diameter} × ${magnet.thickness} mm magnet pockets.`,
    );
  if (p.kerf >= Math.min(screwDiameter(p), p.divThickness))
    e.push("Kerf must be smaller than holes and divider thickness.");
  if (!p.laserOnly && p.chamfer > Math.min(p.width, p.depth) / 2) e.push("Chamfer is too large.");
  for (let axis of ["x", "y"]) {
    let pos = divPositions(p, axis),
      length = p[axis === "x" ? "width" : "depth"];
    if (
      pos.some(
        (v, i) =>
          !Number.isFinite(v) ||
          v - p.divThickness / 2 < cd.interior ||
          v + p.divThickness / 2 > length - cd.interior,
      )
    )
      e.push("A divider is outside the usable interior. Move it away from the wall.");
    if (pos.some((v, i) => i > 0 && v - pos[i - 1] <= p.divThickness + p.clearance + 1))
      e.push("Dividers are too closely spaced. Leave at least 1 mm between joints.");
  }
  if (!p.fullPrint && ((p.wallTabs && p.nx + p.ny > 0) || dividerSegments(p).some((s) => s.span))) {
    if (
      p.tabInset < 1 ||
      p.tabHeight < 1 ||
      2 * (p.tabInset + p.tabHeight) + p.clearance >= p.divHeight
    )
      e.push(
        "Tabs need at least 1 mm end margins and space between them. Reduce tab height or increase divider height.",
      );
    if (p.wallTabs && p.clearance >= wallThickness(p))
      e.push("End clearance must be smaller than the wall thickness for tab engagement.");
    if (p.wallTabs)
      for (const axis of ["x", "y"])
        for (const at of divPositions(p, axis))
          if (
            Math.min(at, p[axis === "x" ? "width" : "depth"] - at) <
            cd.footprint + (p.divThickness + p.clearance) / 2 + 1
          )
            e.push(
              "A divider attachment is too close to a printed corner. Use fewer dividers or enlarge the case.",
            );
  }
  for (const c of p.cutouts || []) {
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.rotation))
      e.push("Cutout positions must be finite numbers.");
    if (
      c.width !== undefined &&
      (!Number.isFinite(c.width) ||
        !Number.isFinite(c.height) ||
        c.width <= p.kerf ||
        c.height <= p.kerf)
    )
      e.push("Cable outlet dimensions must exceed laser kerf.");
  }
  for (const segment of dividerSegments(p)) {
    for (const holder of holders(p)) {
      const x = segment.axis === "x" ? segment.at - p.divThickness / 2 : segment.start,
        y = segment.axis === "x" ? segment.start : segment.at - p.divThickness / 2;
      const w = segment.axis === "x" ? p.divThickness : segment.end - segment.start,
        h = segment.axis === "x" ? segment.end - segment.start : p.divThickness;
      if (nearPolygons(holderFootprint(holder), rectPoints({ x, y, w, h }), 1))
        e.push("Move the MCU-S2 holder or divider to leave 1 mm clearance.");
    }

    const span = segment.span;
    if (!p.fullPrint && span && p.clearance >= p.divThickness)
      e.push("End clearance must be smaller than divider thickness for internal tab engagement.");
    if (span) {
      const target = dividerSegments(p).find(
        (s) => s.axis !== segment.axis && s.index === span.target,
      );
      if (!["start", "end"].includes(span.side) || !target || target.span)
        e.push("Partial dividers must end at an existing full-length perpendicular divider.");
    }
    if (
      !Number.isFinite(segment.end - segment.start) ||
      segment.end - segment.start <= p.clearance + 2
    )
      e.push("A partial divider is too short. Move its supporting divider or enlarge the case.");
  }
  if (
    p.threadTolerance < 0 ||
    p.threadTolerance > 0.4 ||
    ![p.cornerScrewLength, p.levelScrewLength].every((v) => Number.isFinite(v) && v >= 4 && v <= 40)
  )
    e.push("Use screw lengths from 4 to 40 mm and a radial thread allowance from 0 to 0.4 mm.");
  if (selectedInsert(p)?.printed && !p.laserOnly && p.cornerScrewLength <= p.thickness + 1)
    e.push("Corner screws must extend at least 1 mm beyond the plate into the printed threads.");
  if (
    p.levelInsert?.startsWith("thread:") &&
    p.levels?.some(
      (l) =>
        p.levelScrewLength <=
        (l.fabrication === "printed" ? (l.thickness ?? p.thickness) : p.thickness) + 1,
    )
  )
    e.push("Shelf screws must extend at least 1 mm beyond each plate into the printed threads.");
  e.push(...validateLevels(p, dividerSegments(p)));
  let ps = panels(p);
  if (p.fullPrint)
    ps = ps.map((q) => {
      const result = { ...q, rects: [], holes: q.id === "base" ? [] : q.holes };
      if (q.axis) {
        const left = q.start - q.origin - (q.startWall ? 0 : p.divThickness / 2),
          right = q.end - q.origin + (q.endWall ? 0 : p.divThickness / 2);
        result.outline = [
          [left, 0],
          [right, 0],
          [right, q.h],
          [left, q.h],
        ];
      }
      return result;
    });
  for (const q of ps) {
    for (const c of (p.cutouts || []).filter((c) => c.panel === q.id)) {
      if (
        (c.screwLength !== undefined &&
          (!Number.isFinite(c.screwLength) || c.screwLength < 4 || c.screwLength > 40)) ||
        (c.clampedThickness !== undefined &&
          (!Number.isFinite(c.clampedThickness) ||
            c.clampedThickness < 0 ||
            c.clampedThickness > 20)) ||
        (c.threadTolerance !== undefined &&
          (!Number.isFinite(c.threadTolerance) || c.threadTolerance < 0 || c.threadTolerance > 0.4))
      )
        e.push(`${q.name}: check screw length, clamped thickness and thread allowance.`);
      if (
        c.mountInsert?.startsWith("thread:") &&
        (c.screwLength ?? 8) <= (c.clampedThickness ?? 2) + 1
      )
        e.push(
          `${q.name}: screw length must provide at least 1 mm of thread engagement beyond the mounted part.`,
        );
      const screw = metricScrews.find((s) => s.id === c.screwSize);
      if (
        screw &&
        (!c.mountInsert || c.mountInsert === "none") &&
        (c.screwLength ?? 8) <
          panelThickness(p, q) + (c.clampedThickness ?? 2) + screw.diameter * 0.8 + screw.pitch
      )
        e.push(`${q.name}: choose a longer screw to clear the plate, mounted part and nut.`);
    }
    const bosses = mountingBosses(p, q);
    const footprints = bosses.map((b) => ({
      owner: b.owner,
      label: "Insert boss",
      points: circlePoints(b.x, b.y, b.radius + b.flare),
    }));
    const replaced = new Set(bosses.map((b) => b.owner));
    e.push(
      ...validateCutouts(
        bosses.length
          ? {
              ...q,
              customCuts: [...q.customCuts.filter((c) => !replaced.has(c.owner)), ...footprints],
            }
          : q,
        p,
        cd,
      ),
      ...validateDecorations(q, p),
    );
    if (!isPrintedPanel(p, q) && facedEngraving(q, p).size > 1)
      e.push(
        `${q.name}: this panel needs engraving on both faces, which a laser cannot do in one pass. Mount its enclosures on one side; engraved text and shapes count as outside.`,
      );
    for (const boss of bosses) {
      if (
        !Number.isFinite(boss.height) ||
        boss.height < boss.depth + 1 ||
        !Number.isFinite(boss.flare) ||
        boss.flare < 0
      )
        e.push(
          `${q.name}: insert bosses need at least 1 mm beneath the pocket and a non-negative base flare.`,
        );
      const space = q.level
        ? Math.min(
            p.lid ? p.height : Infinity,
            ...(p.levels || []).filter((l) => l.height > q.elevation).map((l) => l.height),
          ) -
          q.elevation -
          panelThickness(p, q)
        : q.axis
          ? p[q.axis === "x" ? "width" : "depth"] - cd.interior - q.at - p.divThickness / 2
          : ["front", "back"].includes(q.id)
            ? p.depth - 2 * cd.interior
            : ["left", "right"].includes(q.id)
              ? p.width - 2 * cd.interior
              : p.height;
      if (boss.height > space - 1 + 1e-6)
        e.push(
          q.level
            ? `${q.name}: mounting boss is ${boss.height.toFixed(1)} mm high; only ${Math.max(0, space - 1).toFixed(1)} mm is available with 1 mm clearance. Lower this level, shorten the boss/screw, or use Fit levels and case to mounts.`
            : `${q.name}: insert boss is too tall for the available interior space.`,
        );
    }
    const rects = q.rects || [];
    if (q.axis && rects.length)
      e.push(
        ...validateCutouts(
          {
            ...q,
            holes: [],
            rects: [],
            customCuts: rects.map((r) => ({
              label: "Divider connection slot",
              points: rectPoints(r),
            })),
          },
          p,
          cd,
        ),
      );
    for (const r of rects.filter((r) => r.joint)) {
      if (r.x < 1 || r.y < 1 || r.x + r.w > q.w - 1 || r.y + r.h > q.h - 1)
        e.push(`${q.name}: a wall slot needs at least 1 mm of material to the panel edge.`);
      for (const c of q.holes) {
        let dx = c.x - Math.max(r.x, Math.min(c.x, r.x + r.w)),
          dy = c.y - Math.max(r.y, Math.min(c.y, r.y + r.h));
        if (Math.hypot(dx, dy) < c.r + 0.5)
          e.push(
            `${q.name}: a wall slot overlaps or is too close to a reference hole. Disable reference cutouts or adjust tab placement.`,
          );
      }
      for (const b of rects.filter((b) => !b.joint))
        if (
          r.x < b.x + b.w + 0.5 &&
          r.x + r.w > b.x - 0.5 &&
          r.y < b.y + b.h + 0.5 &&
          r.y + r.h > b.y - 0.5
        )
          e.push(
            `${q.name}: a wall slot intersects a reference cutout. Disable reference cutouts or adjust tab placement.`,
          );
    }
  }
  if (
    ps.some((q) =>
      q.holes.some((c) => c.x - c.r < 0 || c.y - c.r < 0 || c.x + c.r > q.w || c.y + c.r > q.h),
    )
  )
    e.push("A cutout falls outside a panel. Increase dimensions or disable reference cutouts.");
  return [...new Set(e)];
}
export async function cornerSTL(p) {
  const bytes = await loadReferenceCorner(),
    view = new DataView(bytes);
  for (let i = 0; i < triangleCount(view); i++) {
    const vs = [0, 1, 2].map((j) => {
      const v = transformCornerVertex(p, readVertex(view, i, j)),
        at = vertexOffset(i, j);
      v.forEach((value, k) => view.setFloat32(at + k * 4, value, true));
      return v;
    });
    const a = vs[1].map((v, k) => v - vs[0][k]),
      b = vs[2].map((v, k) => v - vs[0][k]),
      n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      l = Math.hypot(...n);
    n.forEach((v, k) => view.setFloat32(vertexOffset(i, 0) - 12 + k * 4, v / l, true));
  }
  return bytes;
}
