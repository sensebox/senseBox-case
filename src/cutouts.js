import { circlePoints, rectPoints } from "./polygons.js";
import { holderDefinition, isHolder, holderFootprint } from "./mcuHolder.js";
import { enclosureFootprint, enclosureType, isEnclosure } from "./enclosures.js";
import { metricScrews } from "./threads.js";
import { svgHoleCentres } from "./svgContours.js";
import { supportDimensions } from "./levelSupports.js";
import { wallInterior, wallOutside } from "./corner.js";
import { panelThickness } from "./thickness.js";
import { mountsOutside } from "./mountSide.js";
import { caseDimensions } from "./caseDimensions.js";
import { pocketPanelMinimum } from "./inserts.js";
import catalog from "./cutout-catalog.json" with { type: "json" };
export { catalog };
export const outlets = [
  {
    id: "jst-ph4",
    name: "JST-PH 4-pin cable outlet",
    width: 9.8,
    height: 4.5,
    source: "https://www.jst-mfg.com/product/pdf/eng/ePH.pdf",
  },
  {
    id: "qwiic",
    name: "Qwiic / JST-SH 4-pin cable outlet",
    width: 7,
    height: 2.8,
    source: "https://www.jst-mfg.com/product/pdf/eng/eSH.pdf",
  },
];
export const extras = [
  { id: "ventilation", name: "Ventilation slots", width: 24, height: 2, count: 5, spacing: 4 },
  { id: "skadis-mount", name: "SKÅDIS screw mounting", width: 40, height: 4.5 },
  { id: "keyhole-mount", name: "Single nail mounting (keyhole)", width: 7, height: 14 },
  { id: "wall-mount", name: "Wall mounting holes", width: 30, height: 4 },
  { id: "engrave-text", name: "Engrave text", width: 30, height: 6, engrave: true },
  { id: "engrave-rect", name: "Engrave rectangle", width: 24, height: 12, engrave: true },
  { id: "engrave-ellipse", name: "Engrave ellipse / circle", width: 12, height: 12, engrave: true },
];
export function definition(id) {
  if (id === "custom-svg") return { id, name: "Imported SVG" };
  if (id === holderDefinition.id) return holderDefinition;
  if (enclosureType(id)) return enclosureType(id);
  return (
    catalog.patterns.find((x) => x.id === id) ||
    outlets.find((x) => x.id === id) ||
    extras.find((x) => x.id === id)
  );
}
export function cutoutSize(item) {
  const def = definition(item.type);
  if (isHolder(item)) return { w: holderDefinition.width, h: holderDefinition.height };
  if (isEnclosure(item)) {
    const e = enclosureType(item.type);
    return { w: e.width, h: e.height };
  }
  if (["custom-svg", "keyhole-mount"].includes(item.type)) return { w: item.width, h: item.height };
  if (item.type === "ventilation")
    return { w: item.width, h: item.height + (item.count - 1) * item.spacing };
  if (["wall-mount", "skadis-mount"].includes(item.type))
    return { w: item.width + item.height, h: item.height };
  if (def.engrave) return { w: item.width, h: item.height };
  return def.paths
    ? { w: def.width, h: def.height }
    : { w: item.width + 2 * item.clearance, h: item.height + 2 * item.clearance };
}
export function placedCuts(item, kerf = 0) {
  const def = definition(item.type);
  // The display enclosure uses blind magnet pockets (panel.pockets), not cuts.
  if (!def || def.attachment || def.engrave || item.svgEngrave || isEnclosure(item)) return [];
  const { w, h } = cutoutSize(item),
    angle = (item.rotation * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const place = ([x, y]) => [
    item.x + c * (x - w / 2) - s * (y - h / 2),
    item.y + s * (x - w / 2) + c * (y - h / 2),
  ];
  let shapes;
  if (item.type === "custom-svg")
    shapes = (item.contours || []).map((ring) => {
      let points = ring.map(([x, y]) => [x * w, y * h]);
      // Offset each edge inward by half the kerf, intersecting adjacent offset lines.
      if (kerf) {
        const sign = Math.sign(
          points.reduce((sum, a, i) => {
            const b = points[(i + 1) % points.length];
            return sum + a[0] * b[1] - a[1] * b[0];
          }, 0),
        );
        points = points.map((b, i) => {
          const a = points[(i + points.length - 1) % points.length],
            d = points[(i + 1) % points.length];
          const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]),
            l2 = Math.hypot(d[0] - b[0], d[1] - b[1]);
          const n1 = [(-(b[1] - a[1]) / l1) * sign, ((b[0] - a[0]) / l1) * sign],
            n2 = [(-(d[1] - b[1]) / l2) * sign, ((d[0] - b[0]) / l2) * sign],
            den = 1 + n1[0] * n2[0] + n1[1] * n2[1];
          return den > 1e-8
            ? [b[0] + ((n1[0] + n2[0]) * kerf) / 2 / den, b[1] + ((n1[1] + n2[1]) * kerf) / 2 / den]
            : b;
        });
      }
      return { d: "M" + points.map((v) => v.join(",")).join("L") + "Z", points, inner: "" };
    });
  else if (def.paths)
    shapes = def.paths.map((path) => {
      const scale = Math.max(0.01, 1 - kerf / (2 * path.radius));
      return {
        d: path.d,
        points: path.points.map(([x, y]) => [
          path.cx + (x - path.cx) * scale,
          path.cy + (y - path.cy) * scale,
        ]),
        inner: `translate(${path.cx} ${path.cy}) scale(${scale}) translate(${-path.cx} ${-path.cy})`,
      };
    });
  else if (item.type === "keyhole-mount") {
    const r = Math.max(0.01, (w - kerf) / 2),
      slot = Math.max(0.01, ((item.slotWidth ?? 3) - kerf) / 2);
    const cx = w / 2,
      cy = h - w / 2,
      top = (item.slotWidth ?? 3) / 2;
    const a = Math.acos(Math.min(0.999999, slot / r)),
      join = cy - r * Math.sin(a);
    const points = Array.from({ length: 81 }, (_, i) => {
      const t = -a + ((Math.PI + 2 * a) * i) / 80;
      return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
    });
    points.push([cx - slot, top]);
    for (let i = 1; i <= 32; i++) {
      const t = Math.PI + (Math.PI * i) / 32;
      points.push([cx + slot * Math.cos(t), top + slot * Math.sin(t)]);
    }
    shapes = [
      {
        d: `M${cx + slot},${join}A${r},${r} 0 1,1 ${cx - slot},${join}L${cx - slot},${top}A${slot},${slot} 0 0,1 ${cx + slot},${top}Z`,
        points,
        inner: "",
      },
    ];
  } else if (item.type === "ventilation")
    shapes = Array.from({ length: item.count }, (_, i) => {
      const x = kerf / 2,
        y = i * item.spacing + kerf / 2,
        points = [
          [x, y],
          [w - x, y],
          [w - x, y + item.height - kerf],
          [x, y + item.height - kerf],
        ];
      return { d: "M" + points.map((v) => v.join(",")).join("L") + "Z", points, inner: "" };
    });
  else if (["wall-mount", "skadis-mount"].includes(item.type))
    shapes = [item.height / 2, w - item.height / 2].map((cx) => {
      const cy = h / 2,
        r = (item.height - kerf) / 2;
      const points = circlePoints(cx, cy, r);
      return {
        d: `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`,
        points,
        inner: "",
      };
    });
  else {
    const x = kerf / 2,
      y = kerf / 2,
      r = w - kerf,
      b = h - kerf;
    const points = [
      [x, y],
      [x + r, y],
      [x + r, y + b],
      [x, y + b],
    ];
    shapes = [{ d: "M" + points.map((v) => v.join(",")).join("L") + "Z", points, inner: "" }];
  }
  const screw = metricScrews.find((s) => s.id === item.screwSize);
  if (screw && (def.paths || item.type === "wall-mount" || svgHoleCentres(item))) {
    const centres = def.paths
      ? def.paths.map((p) => [p.cx, p.cy])
      : item.type === "wall-mount"
        ? [
            [item.height / 2, h / 2],
            [w - item.height / 2, h / 2],
          ]
        : svgHoleCentres(item).map(([x, y]) => [x + w / 2, y + h / 2]);
    const r = Math.max(0.01, (screw.diameter + 0.3 - kerf) / 2);
    shapes = centres.map(([cx, cy]) => ({
      d: `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`,
      points: circlePoints(cx, cy, r),
      inner: "",
    }));
  }
  return shapes.map((sh, i) => ({
    owner: item.id,
    label: def.name,
    index: i,
    d: sh.d,
    transform: `translate(${item.x} ${item.y}) rotate(${item.rotation}) translate(${-w / 2} ${-h / 2}) ${sh.inner}`,
    points: sh.points.map(place),
  }));
}
export function cutMarkup(cuts) {
  return cuts.map((c) => `<path d="${c.d}" transform="${c.transform}"/>`).join("");
}
export function bounds(points) {
  return {
    x0: Math.min(...points.map((p) => p[0])),
    x1: Math.max(...points.map((p) => p[0])),
    y0: Math.min(...points.map((p) => p[1])),
    y1: Math.max(...points.map((p) => p[1])),
  };
}
function inside(pt, poly) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (
      a[1] > pt[1] !== b[1] > pt[1] &&
      pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      yes = !yes;
  }
  return yes;
}
function distance(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
    );
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function intersects(a, b, c, d) {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}
export function nearPolygons(a, b, margin = 0.5) {
  const ba = bounds(a),
    bb = bounds(b);
  if (
    ba.x1 + margin < bb.x0 ||
    bb.x1 + margin < ba.x0 ||
    ba.y1 + margin < bb.y0 ||
    bb.y1 + margin < ba.y0
  )
    return false;
  if (inside(a[0], b) || inside(b[0], a)) return true;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const a0 = a[i],
        a1 = a[(i + 1) % a.length],
        b0 = b[j],
        b1 = b[(j + 1) % b.length];
      if (
        intersects(a0, a1, b0, b1) ||
        distance(a0, b0, b1) < margin ||
        distance(b0, a0, a1) < margin
      )
        return true;
    }
  return false;
}
// Panel-local regions occupied by assembled walls and corner posts.
export function assemblyObstacles(q, p, cd) {
  const result = [];
  if (q.level) {
    const { edge, inner } = supportDimensions(p);
    for (let i = 0; i < 4; i++)
      result.push({
        x: i % 2 ? p.width - edge : inner,
        y: i > 1 ? p.depth - edge : inner,
        w: edge - inner,
        h: edge - inner,
        label: "corner ledge",
      });
  }
  if (["base", "lid"].includes(q.id)) {
    for (const id of ["front", "back", "left", "right"]) {
      const outside = wallOutside(p, id),
        inside = wallInterior(p, id),
        thickness = inside - outside;
      const horizontal = id === "front" || id === "back",
        length = horizontal ? q.w : q.h;
      const start = p.fullPrint ? 0 : cd.setback,
        span = length - 2 * start;
      const rect = horizontal
        ? { x: start, y: id === "front" ? outside : q.h - inside, w: span, h: thickness }
        : { x: id === "left" ? outside : q.w - inside, y: start, w: thickness, h: span };
      result.push({ ...rect, label: `${id} side panel` });
    }
    for (const x of [0, q.w - cd.footprint])
      for (const y of [0, q.h - cd.footprint])
        result.push({ x, y, w: cd.footprint, h: cd.footprint, label: "printed corner footprint" });
  } else if (["front", "back", "left", "right"].includes(q.id)) {
    const overlap = Math.max(0, cd.footprint - cd.setback);
    result.push(
      { x: 0, y: 0, w: overlap, h: q.h, label: "printed corner footprint" },
      { x: q.w - overlap, y: 0, w: overlap, h: q.h, label: "printed corner footprint" },
    );
  }
  return result
    .filter((r) => r.w > 0 && r.h > 0)
    .map((r) =>
      p.laserOnly && r.label === "printed corner footprint" ? { ...r, label: "finger joint" } : r,
    );
}
export function validateCutouts(q, p, cd) {
  const errors = [];
  const mounts = (p.cutouts || []).filter((c) => c.panel === q.id && isHolder(c));
  for (const [index, item] of mounts.entries()) {
    const footprint = holderFootprint(item);
    if (q.id !== "base") errors.push("MCU-S2 acrylic holders must be placed on the baseplate.");
    if (
      footprint.some(
        (pt) =>
          !inside(pt, q.outline) ||
          q.outline.some((a, j) => distance(pt, a, q.outline[(j + 1) % q.outline.length]) < 1),
      )
    )
      errors.push("MCU-S2 holder needs 1 mm clearance from the baseplate edge.");
    for (const obstacle of assemblyObstacles(q, p, cd))
      if (nearPolygons(footprint, rectPoints(obstacle), 1))
        errors.push(`MCU-S2 holder needs 1 mm clearance from the ${obstacle.label}.`);
    if (
      (q.customCuts || []).some((c) => nearPolygons(footprint, c.points, 1)) ||
      q.holes.some((c) => nearPolygons(footprint, circlePoints(c.x, c.y, c.r, 32), 1))
    )
      errors.push("MCU-S2 holder overlaps a baseplate hole or cutout.");
    if (mounts.slice(0, index).some((c) => nearPolygons(footprint, holderFootprint(c), 1)))
      errors.push("MCU-S2 holders need 1 mm clearance between their footprints.");
    if (p.height < holderDefinition.depth + 1)
      errors.push("Increase case height to clear the MCU-S2 holder.");
    if ((p.levels || []).some((l) => l.height < holderDefinition.depth + 1))
      errors.push("Raise the lowest level to clear the MCU-S2 holder.");
  }
  const attached = (p.cutouts || []).filter((c) => c.panel === q.id && isEnclosure(c));
  for (const [index, item] of attached.entries()) {
    const footprint = enclosureFootprint(item),
      e = enclosureType(item.type);
    if (q.axis || q.level) errors.push(`The ${e.short} must be on an outer panel, base or lid.`);
    if (
      footprint.some(
        (pt) =>
          !inside(pt, q.outline) ||
          q.outline.some((a, j) => distance(pt, a, q.outline[(j + 1) % q.outline.length]) < 0.5),
      )
    )
      errors.push(`${q.name}: the ${e.short} must fit on the panel.`);
    if (mountsOutside(item)) {
      // Corner posts wrap round the outside of the walls.
      if (!p.laserOnly && !["base", "lid"].includes(q.id))
        for (const obstacle of assemblyObstacles(q, p, cd).filter(
          (o) => o.label === "printed corner footprint",
        ))
          if (nearPolygons(footprint, rectPoints(obstacle), 0.5))
            errors.push(`${q.name}: move the ${e.short} clear of the printed corners.`);
    } else {
      for (const obstacle of assemblyObstacles(q, p, cd))
        if (nearPolygons(footprint, rectPoints(obstacle), 0.5))
          errors.push(`${q.name}: move the ${e.short} clear of the ${obstacle.label}.`);
      const inner = caseDimensions(p).inner,
        room = ["base", "lid"].includes(q.id)
          ? inner.height
          : ["front", "back"].includes(q.id)
            ? inner.depth
            : inner.width;
      if (room < e.depth + 1)
        errors.push(`${q.name}: the case is too shallow for the ${e.short} inside.`);
    }
    if (panelThickness(p, q) < pocketPanelMinimum(e.magnet))
      errors.push(
        `${q.name}: the panel must be at least ${pocketPanelMinimum(e.magnet)} mm thick for the ${e.short}'s magnet pockets.`,
      );
    if (attached.slice(0, index).some((c) => nearPolygons(footprint, enclosureFootprint(c), 0.5)))
      errors.push(`${q.name}: magnet enclosures overlap.`);
  }
  for (const item of (p.cutouts || []).filter(
    (c) => c.panel === q.id && c.type === "skadis-mount",
  )) {
    if (q.axis) errors.push("SKÅDIS mounting must be on an exterior panel.");
    if (item.width < 40 || item.width % 40 !== 0)
      errors.push("SKÅDIS hole spacing must be a multiple of 40 mm.");
    if (item.rotation % 90 !== 0)
      errors.push("SKÅDIS mounting rotation must be a multiple of 90°.");
    if (item.height < 3 || item.height > 4.8)
      errors.push("SKÅDIS screw hole diameter must be between 3 and 4.8 mm.");
  }
  const cuts = q.customCuts || [];
  const existing = [...q.holes.map((c) => circlePoints(c.x, c.y, c.r)), ...q.rects.map(rectPoints)];
  for (let i = 0; i < cuts.length; i++) {
    const cut = cuts[i];
    if (
      cut.points.some(
        (pt) =>
          !inside(pt, q.outline) ||
          q.outline.some((a, j) => distance(pt, a, q.outline[(j + 1) % q.outline.length]) < 1),
      )
    )
      errors.push(`${q.name}: ${cut.label} needs 1 mm clearance from the panel edge.`);
    if (existing.some((poly) => nearPolygons(cut.points, poly)))
      errors.push(
        `${q.name}: ${cut.label} overlaps or is too close to another hole or divider slot.`,
      );
    if (cuts.slice(0, i).some((other) => nearPolygons(cut.points, other.points)))
      errors.push(`${q.name}: added cutouts overlap or are too close together.`);
    for (const obstacle of assemblyObstacles(q, p, cd))
      if (nearPolygons(cut.points, rectPoints(obstacle), 1))
        errors.push(
          `${q.name}: ${cut.label} needs 1 mm clearance from the assembled ${obstacle.label}.`,
        );
  }
  return [...new Set(errors)];
}

const escapeXML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c],
  );
/** Blind pockets, drawn as filled areas to engrave to the pocket depth. */
const pocketMarkup = (q) =>
  (q.pockets || [])
    .map(
      (c) =>
        `<circle cx="${+c.x.toFixed(3)}" cy="${+c.y.toFixed(3)}" r="${c.r}" fill="#0000ff"><title>Pocket ${c.depth} mm deep, ${c.face} face</title></circle>`,
    )
    .join("");
/**
 * Engrave layer of panel `q`. `mirrored` is set when the panel is exported
 * mirrored (seen from its other face); engraved text and shapes are flipped back
 * so they still read correctly on the outer face.
 */
export function engravingMarkup(q, p, mirrored = false) {
  return (
    pocketMarkup(q) +
    (p.cutouts || [])
      .filter((item) => item.panel === q.id && (definition(item.type)?.engrave || item.svgEngrave))
      .map((item) => {
        const { width: w, height: h } = item;
        const shape =
          item.type === "custom-svg"
            ? item.contours
                .map(
                  (r) =>
                    '<path d="M' +
                    r.map(([x, y]) => `${(x - 0.5) * w},${(y - 0.5) * h}`).join("L") +
                    'Z"/>',
                )
                .join("")
            : item.type === "engrave-text"
              ? `<text x="${-w / 2}" y="${h * 0.3}" font-family="sans-serif" font-size="${h * 0.8}" textLength="${w}" lengthAdjust="spacingAndGlyphs" fill="#0000ff" stroke="none">${escapeXML(item.text || "Text")}</text>`
              : item.type === "engrave-ellipse"
                ? `<ellipse cx="0" cy="0" rx="${w / 2}" ry="${h / 2}"/>`
                : `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}"/>`;
        const glyph = mirrored ? `<g transform="scale(-1 1)">${shape}</g>` : shape;
        return `<g transform="translate(${item.x} ${item.y}) rotate(${item.rotation})">${glyph}</g>`;
      })
      .join("")
  );
}
export function validateDecorations(q, p) {
  const errors = [];
  for (const item of (p.cutouts || []).filter((item) => item.panel === q.id)) {
    if (
      item.type === "keyhole-mount" &&
      (!Number.isFinite(item.slotWidth ?? 3) ||
        (item.slotWidth ?? 3) < 1 ||
        item.width < (item.slotWidth ?? 3) + 1 ||
        item.height < item.width + 1)
    )
      errors.push(
        `${q.name}: keyhole head opening must be at least 1 mm wider than the slot, and total height at least 1 mm larger than the head opening.`,
      );
    if (
      item.type === "ventilation" &&
      (!Number.isInteger(item.count) ||
        item.count < 1 ||
        item.count > 50 ||
        !Number.isFinite(item.spacing) ||
        item.spacing < item.height + 1)
    )
      errors.push(
        `${q.name}: ventilation slots need a count from 1 to 50 and at least 1 mm between slots.`,
      );
    if (["wall-mount", "skadis-mount"].includes(item.type) && item.width < item.height + 1)
      errors.push(`${q.name}: mounting holes need at least 1 mm between them.`);
    if (!definition(item.type)?.engrave && !item.svgEngrave) continue;
    const a = (item.rotation * Math.PI) / 180;
    const points = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => [
      item.x + ((x * item.width) / 2) * Math.cos(a) - ((y * item.height) / 2) * Math.sin(a),
      item.y + ((x * item.width) / 2) * Math.sin(a) + ((y * item.height) / 2) * Math.cos(a),
    ]);
    if (points.some((pt) => !inside(pt, q.outline)))
      errors.push(`${q.name}: engraving must stay inside the panel.`);
    if (item.type === "engrave-text" && !(item.text || "").trim())
      errors.push(`${q.name}: enter text to engrave.`);
  }
  return errors;
}
