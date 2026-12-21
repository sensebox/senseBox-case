import { getLanguage, t, tf } from "../i18n.js";
import { dividerSegments, panels } from "../model/geometry.js";
import { cornerDimensions, isPrintedPanel, panelThickness } from "../model/dimensions.js";
import { printsPanels, removableWalls } from "../model/fabrication.js";
import { inserts, screwDiameter, selectedInsert } from "../model/inserts.js";
import { printedThread } from "../model/threads.js";
import { activeLevels, supportDimensions } from "../model/levels.js";
import { outlineBounds } from "../model/polygons.js";
import { mountsOutside } from "../model/panelSides.js";
import { definition } from "../cutouts/cutouts.js";
import { boardModel } from "../cutouts/electronics.js";
import { enclosureType, isEnclosure } from "../cutouts/enclosures.js";
import { isHolder } from "../cutouts/mcuHolder.js";
import { bossSettings, mountingBosses } from "../cutouts/mountingBosses.js";

// Plans the assembly guide: which parts and fasteners a design needs and the
// order they go together in. Pure data; render.js draws it and document.js lays
// it out. Part ids are the `userData.partId`s that createModel assigns.

const WALLS = ["front", "back", "left", "right"];
const CORNERS = ["corner-0", "corner-1", "corner-2", "corner-3"];
// Outward directions in the 3D view: X right, Y up, the front of the case at +Z.
const OUT = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  base: [0, -1, 0],
  lid: [0, 1, 0],
};
const scale = (v, k) => v.map((n) => n * k);
/** A length in mm with at most one decimal, in the notation of the chosen language. */
export const mm = (v) => {
  const text = String(+v.toFixed(1));
  return getLanguage() === "de" ? text.replace(".", ",") : text;
};
const panelLabel = (q) =>
  q.level
    ? q.name
    : q.axis
      ? tf(q.axis === "x" ? "Divider X{0}" : "Divider Y{0}", q.index + 1)
      : t(
          { front: "Front wall", back: "Back wall", left: "Left wall", right: "Right wall" }[
            q.id
          ] || q.name,
        );

/** Components that are fitted as separate parts, rather than only being cut into a panel. */
export function fittedComponents(p) {
  const fusedHolders = printsPanels(p),
    ids = new Set(panels(p).map((q) => q.id));
  return (p.cutouts || []).filter(
    (c) =>
      ids.has(c.panel) &&
      (isHolder(c) ? !fusedHolders : isEnclosure(c) || !!definition(c.type)?.paths),
  );
}
const componentKey = (c) =>
  isHolder(c) ? "holder" : isEnclosure(c) ? c.type : "board:" + (boardModel(c)?.id ?? c.type);
const componentName = (c) => t(boardModel(c)?.name ?? definition(c.type).name);
const hasModel = (c) => isHolder(c) || isEnclosure(c) || !!boardModel(c);
const componentId = (c) => (isHolder(c) ? "holder-" : "board-") + c.id;

/** Every part of the case: {key, ids, name, detail, role, panel?}. Identical parts share an entry. */
export function guideParts(p) {
  const all = panels(p),
    removable = removableWalls(p),
    list = [];
  const size = (q) => {
    const b = outlineBounds(q);
    return `${mm(b.w)} × ${mm(b.h)} × ${mm(panelThickness(p, q))} mm`;
  };
  if (p.fullPrint)
    list.push({
      key: "body",
      ids: ["solid-body"],
      name: t("Case body"),
      detail: `${mm(p.width)} × ${mm(p.depth)} × ${mm(p.height + p.thickness)} mm`,
      role: "panels",
    });
  for (const q of all) {
    if (p.fullPrint && q.id !== "lid" && !removable.includes(q.id)) continue;
    list.push({
      key: q.id,
      ids: p.fullPrint && q.id === "lid" ? ["lid", "solid-lid"] : [q.id],
      panel: q.id,
      name: panelLabel(q),
      detail: size(q),
      role: q.level
        ? "levels"
        : q.axis
          ? "dividers"
          : q.id === "lid"
            ? "lid"
            : p.fullPrint
              ? "walls"
              : q.id === "base"
                ? "base"
                : "panels",
    });
  }
  if (!p.fullPrint && !p.laserOnly)
    list.push({
      key: "corner",
      ids: CORNERS,
      name: t("Printed corner"),
      detail: tf("{0} mm tall", mm(p.height)),
      role: "corners",
    });
  for (const c of fittedComponents(p)) {
    const key = componentKey(c),
      known = list.find((part) => part.key === key);
    if (known) known.ids.push(componentId(c));
    else
      list.push({
        key,
        ids: [componentId(c)],
        name: componentName(c),
        detail: t(isHolder(c) || isEnclosure(c) ? "3D printed" : "Electronics"),
        role: isHolder(c) || isEnclosure(c) ? "accessories" : "electronics",
        pictured: hasModel(c),
      });
  }
  return list
    .map((part) => ({ pictured: true, ...part, count: part.ids.length }))
    .map((part) => (part.key === "lid" ? { ...part, count: 1 } : part));
}

/** How the base and lid are held on the corner posts, or null for a glued case. */
function cornerFastening(p) {
  if (p.laserOnly) return null;
  const insert = selectedInsert(p),
    reach = p.thickness + cornerDimensions(p).endDepth,
    joints = 4 * ((p.lid ? 1 : 0) + (p.fullPrint ? 0 : 1));
  if (insert?.magnet) return { kind: "magnet", insert, joints };
  const screw = !insert
    ? tf("Screw for a Ø {0} mm hole, up to {1} mm long", mm(screwDiameter(p)), mm(reach))
    : insert.printed
      ? tf("M{0} screw, {1} mm long", insert.thread, mm(p.cornerScrewLength))
      : tf("M{0} screw, up to {1} mm long", insert.thread, mm(reach));
  return {
    kind: insert && !insert.printed ? "insert" : "screw",
    insert,
    joints,
    screw,
    diameter: insert?.thread ?? Math.max(2, p.hole - 0.2),
    length: insert?.printed ? p.cornerScrewLength : reach - 1,
  };
}

function levelFastening(p, q) {
  const insert =
    inserts.find((i) => i.id === p.levelInsert) ||
    printedThread(p.levelInsert, p.levelScrewLength ?? 10, panelThickness(p, q));
  const thickness = panelThickness(p, q);
  if (!insert)
    return {
      screw: tf("M3 screw for plastic, {0} mm long", mm(thickness + 2)),
      diameter: 3,
      length: thickness + 2,
    };
  return insert.printed
    ? {
        screw: tf("M{0} screw, {1} mm long", insert.thread, mm(p.levelScrewLength ?? 10)),
        diameter: insert.thread,
        length: p.levelScrewLength ?? 10,
      }
    : {
        insert,
        screw: tf(
          "M{0} screw, up to {1} mm long",
          insert.thread,
          mm(thickness + insert.length + 1),
        ),
        diameter: insert.thread,
        length: thickness + insert.length,
      };
}

const insertLabel = (insert) =>
  tf("Heat-set insert {0}, {1} mm long", t(insert.name), mm(insert.length));
const magnetName = (m) => tf("Magnet {0} × {1} mm", m.diameter, m.thickness);

/** Fasteners that hold component `c`, as `[label, count]` pairs. */
function componentHardware(p, c) {
  if (isHolder(c)) return [];
  if (isEnclosure(c)) {
    const e = enclosureType(c.type);
    return [[magnetName(e.magnet), 2 * e.magnets.length]];
  }
  const q = panels(p).find((x) => x.id === c.panel),
    d = definition(c.type),
    n = d.paths.length;
  const boss = isPrintedPanel(p, q) ? bossSettings(c) : null;
  if (boss) {
    const { insert } = boss;
    return [
      ...(insert.printed ? [] : [[insertLabel(insert), n]]),
      [
        insert.printed
          ? tf("M{0} screw, {1} mm long", insert.thread, mm(c.screwLength ?? 8))
          : tf(
              "M{0} screw, up to {1} mm long",
              insert.thread,
              mm((c.clampedThickness ?? 2) + boss.depth),
            ),
        n,
      ],
    ];
  }
  const standoff = c.standoff ?? 3,
    spacers = standoff > 0 ? [[tf("Spacer, {0} mm tall", mm(standoff)), n]] : [];
  if (c.screwSize)
    return [
      [tf("M{0} screw, {1} mm long", c.screwSize.slice(1), mm(c.screwLength ?? 8)), n],
      [tf("M{0} nut", c.screwSize.slice(1)), n],
      ...spacers,
    ];
  return [[tf("Screw and nut for a Ø {0} mm hole", mm(2 * d.paths[0].radius)), n], ...spacers];
}

const sumHardware = (pairs) => {
  const totals = new Map();
  for (const [label, count] of pairs)
    if (count > 0) totals.set(label, (totals.get(label) || 0) + count);
  return [...totals].map(([label, count]) => ({ label, count }));
};

/** Tools for the whole job. */
export function guideTools(p) {
  const steps = assemblySteps(p),
    uses = (test) => steps.some((s) => s.hardware.some((h) => test(h.label)));
  const heat = inserts.some((i) => uses((label) => label === insertLabel(i)));
  return [
    (cornerFastening(p)?.screw || steps.some((s) => s.hardware.length)) &&
      !onlyMagnets(p, steps) &&
      t("Screwdriver that fits your screws"),
    heat && t("Soldering iron for the heat-set inserts"),
    p.laserOnly
      ? t("Glue for your sheet material")
      : fittedComponents(p).some(isHolder) && t("Glue for the holder rails"),
    p.laserOnly && t("Clamps or masking tape"),
    !printsPanels(p) && t("Fine sandpaper for tight joints"),
    printsPanels(p) && t("Deburring tool or knife for printed edges"),
  ].filter(Boolean);
}
function onlyMagnets(p, steps) {
  const screwless =
    (p.laserOnly || cornerFastening(p).kind === "magnet") && !activeLevels(p).length;
  return (
    screwless &&
    !fittedComponents(p).some((c) => !isHolder(c) && !isEnclosure(c)) &&
    steps.length > 0
  );
}

/** Total hardware of all steps. */
export const guideHardware = (steps) =>
  sumHardware(steps.flatMap((s) => s.hardware.map((h) => [h.label, h.count])));

/**
 * The assembly steps of design `p`. Each step has a `title`, `text` paragraphs,
 * the parts it adds (`adds`: {ids, offset}, offset being where the part comes
 * from in mm), the part ids already in place (`placed`), `hardware`, drawn
 * `fasteners` and optionally:
 * - `focus`: {panel, side}: show one loose panel lying on the table,
 * - `view`: "back" or "below" to look from another side.
 */
export function assemblySteps(p) {
  const all = panels({ ...p, kerf: 0 }),
    byId = (id) => all.find((q) => q.id === id),
    segments = p.fullPrint ? [] : dividerSegments(p),
    dividerId = (s) => "d" + s.axis + s.index,
    components = fittedComponents(p),
    fastening = cornerFastening(p),
    removable = removableWalls(p);
  const far = Math.min(90, Math.max(24, 0.32 * Math.max(p.width, p.depth, p.height)));
  const steps = [],
    placed = new Set();
  const add = ({ hardware = [], adds = [], fasteners = [], keep = true, ...step }) => {
    steps.push({
      ...step,
      adds,
      fasteners,
      hardware: sumHardware(hardware),
      placed: step.alone ? [] : [...placed],
    });
    if (keep) adds.forEach((a) => a.ids.forEach((id) => placed.add(id)));
  };
  // Components already fitted to a loose panel travel with it.
  const withComponents = (id) => [
    id,
    ...components.filter((c) => c.panel === id && !attachedLast(c)).map(componentId),
  ];
  const attachedLast = (c) => isEnclosure(c) && mountsOutside(c);
  const screws = (q, y, direction, f = fastening) =>
    f?.screw
      ? q.holes.map((h) => ({
          kind: "screw",
          at: [h.x, y, -h.y],
          direction,
          distance: far * 1.5,
          diameter: f.diameter,
          length: f.length,
        }))
      : [];

  // ---- Preparation ----
  const inset = cornerDimensions(p).screwInset,
    levelPlates = all.filter((q) => q.level).sort((a, b) => a.elevation - b.elevation),
    levelInsert = levelPlates.length ? levelFastening(p, levelPlates[0]).insert : null;
  const endFasteners = (corners, insert) =>
    corners.flatMap((i) => {
      const x = i % 2 ? p.width - inset : inset,
        z = -(i > 1 ? p.depth - inset : inset),
        item = {
          kind: insert.magnet ? "magnet" : "insert",
          diameter: insert.magnet ? insert.diameter : insert.d1,
          length: insert.magnet ? insert.thickness : insert.length,
          distance: 14,
        };
      return [
        p.lid && { ...item, at: [x, p.height, z], direction: [0, -1, 0] },
        !p.fullPrint && { ...item, at: [x, 0, z], direction: [0, 1, 0] },
      ].filter(Boolean);
    });
  const prepares = fastening && fastening.kind !== "screw" && fastening.joints > 0;
  if (prepares || levelInsert) {
    const insert = prepares ? fastening.insert : null,
      magnet = insert?.magnet;
    const text = [];
    if (magnet)
      text.push(
        t("Press one magnet into every corner pocket until it is flush."),
        t(
          p.fullPrint
            ? "Press the matching magnets into the inside of the lid. Check first that each pair attracts."
            : "Press the matching magnets into the inside of the base and lid. Check first that each pair attracts.",
        ),
      );
    const heatText = [
      t(
        "Set each insert on its bore and press it in slowly with a hot soldering iron until it is flush.",
      ),
      t("Keep the insert straight and let the plastic cool before you continue."),
    ];
    if (insert && !magnet) text.push(...heatText);
    if (levelInsert && (!insert || magnet)) text.push(...heatText);
    if (levelInsert)
      text.push(t("Set the inserts for the levels into the ledges of the corners, from above."));
    if (!p.fullPrint) text.push(t("The picture shows one corner. Prepare all four."));
    add({
      id: "prepare",
      title: t(magnet ? "Press in the magnets" : "Set the threaded inserts"),
      text,
      alone: true,
      keep: false,
      adds: [{ ids: p.fullPrint ? ["solid-body"] : ["corner-0"], count: p.fullPrint ? 1 : 4 }],
      fasteners: [
        ...(insert ? endFasteners(p.fullPrint ? [0, 1, 2, 3] : [0], insert) : []),
        ...(levelInsert
          ? levelPlates.map((q) => ({
              kind: "insert",
              at: [q.holes[0].x, q.elevation, -q.holes[0].y],
              direction: [0, -1, 0],
              distance: 10,
              diameter: levelInsert.d1,
              length: levelInsert.length,
            }))
          : []),
      ],
      hardware: [
        ...(insert
          ? [
              [
                magnet ? magnetName(insert) : insertLabel(insert),
                fastening.joints * (magnet ? 2 : 1),
              ],
            ]
          : []),
        ...(levelInsert ? [[insertLabel(levelInsert), 4 * levelPlates.length]] : []),
      ],
    });
  }

  // ---- Components on loose panels ----
  const componentText = (list) => {
    const text = [],
      boards = list.filter((c) => !isHolder(c) && !isEnclosure(c)),
      q = byId(list[0].panel),
      onBosses = (c) => isPrintedPanel(p, q) && bossSettings(c);
    if (boards.some((c) => onBosses(c) && !bossSettings(c).insert.printed))
      text.push(t("Set the heat-set inserts into the printed bosses first."));
    if (boards.some(onBosses)) text.push(t("Screw the boards onto the printed bosses."));
    if (boards.some((c) => !onBosses(c) && (c.standoff ?? 3) > 0))
      text.push(t("Put a spacer between board and panel at every hole, then screw the board on."));
    else if (boards.some((c) => !onBosses(c))) text.push(t("Screw the boards onto the panel."));
    if (boards.length) text.push(t("Tighten the screws by hand only."));
    if (list.some(isHolder))
      text.push(
        t(
          "Glue the holder rails to the base at the spacing shown, so that the acrylic plate still slides in.",
        ),
      );
    if (list.some(isEnclosure))
      text.push(
        t(
          "Press one magnet into each pocket of the panel and of the enclosure, with opposite poles facing, and snap the enclosure on.",
        ),
      );
    return text;
  };
  const looseParts = all.filter((q) => !p.fullPrint || q.id === "lid" || removable.includes(q.id));
  const sides = (list) =>
    [false, true]
      .map((outside) => ({ outside, list: list.filter((c) => mountsOutside(c) === outside) }))
      .filter((group) => group.list.length);
  for (const q of looseParts)
    for (const { outside, list } of sides(
      components.filter((c) => c.panel === q.id && !attachedLast(c)),
    )) {
      const shell = p.fullPrint && q.id === "lid" ? ["lid", "solid-lid"] : [q.id];
      const outer = WALLS.includes(q.id) || ["base", "lid"].includes(q.id);
      const earlier = outside
        ? components.filter((c) => c.panel === q.id && !attachedLast(c) && !mountsOutside(c))
        : [];
      add({
        id: `components-${q.id}-${outside ? "outside" : "inside"}`,
        title: tf("Fit the components: {0}", panelLabel(q)),
        text: [
          ...(outer
            ? [
                t(
                  outside
                    ? "Work on the outer face of the panel."
                    : "Work on the inner face of the panel.",
                ),
              ]
            : []),
          ...componentText(list),
        ],
        alone: true,
        keep: false,
        focus: { panel: q.id, outside },
        adds: [
          { ids: [...shell, ...earlier.map(componentId)], count: 1 },
          ...list.map((c) => ({ ids: [componentId(c)], component: c, lift: far * 0.6 })),
        ],
        hardware: list.flatMap((c) => componentHardware(p, c)),
      });
    }

  const closing = [t("Connect all cables and test the electronics before you close the case.")];
  const closeLid = () => {
    if (!p.lid) return;
    const kind = fastening?.kind;
    add({
      id: "lid",
      title: t("Close the lid"),
      text: [
        ...(components.length ? closing : []),
        t(
          p.laserOnly
            ? "Push the lid onto the wall tabs. Leave it unglued so that you can open the case again."
            : kind === "magnet"
              ? "Place the lid on the corners. The magnets pull it into position."
              : "Place the lid on the corners and fasten it with four screws from above.",
        ),
      ],
      adds: [
        {
          ids: [...withComponents("lid"), ...(p.fullPrint ? ["solid-lid"] : [])],
          offset: [0, far, 0],
        },
      ],
      fasteners: screws(byId("lid"), p.height + p.thickness, [0, -1, 0]),
      hardware: fastening?.screw ? [[fastening.screw, 4]] : [],
    });
  };

  if (p.fullPrint) {
    // ---- Fused body ----
    const fixed = all.filter((q) => q.id !== "lid" && !removable.includes(q.id)).map((q) => q.id);
    // The panels of the body are only anchors that carry its components.
    const bodyIds = ["solid-body", ...fixed];
    const inBody = components.filter((c) => fixed.includes(c.panel) && !attachedLast(c));
    let bodyShown = false;
    const showBody = () => {
      const part = bodyShown ? [] : [{ ids: bodyIds, count: 1 }];
      bodyShown = true;
      return part;
    };
    for (const { outside, list } of sides(inBody))
      add({
        id: "components-body-" + (outside ? "outside" : "inside"),
        title: t(outside ? "Fit the outer components" : "Fit the components in the body"),
        text: list.reduce((text, c) => [...new Set([...text, ...componentText([c])])], []),
        adds: [
          ...showBody(),
          ...list.map((c) => ({
            ids: [componentId(c)],
            component: c,
            offset: outside ? scale(OUT[c.panel], far * 0.6) : [0, p.height + far * 0.4, 0],
          })),
        ],
        hardware: list.flatMap((c) => componentHardware(p, c)),
      });
    if (removable.length)
      add({
        id: "walls",
        title: t("Slide in the walls"),
        text: [
          t("Slide each wall down into the grooves of the corner posts until it touches the base."),
          t("If a wall is tight, sand its edges lightly. Do not force it."),
        ],
        adds: [
          ...showBody(),
          ...removable.map((id) => ({
            ids: withComponents(id),
            offset: [0, p.height * 0.7 + far * 0.5, 0],
          })),
        ],
      });
    if (!bodyShown) bodyIds.forEach((id) => placed.add(id));
  } else {
    // ---- Separate panels ----
    const crossing = segments.filter((s) => !s.span),
      partial = segments.filter((s) => s.span),
      joined =
        (crossing.some((s) => s.axis === "x") && crossing.some((s) => s.axis === "y")) ||
        partial.length > 0;
    const tabbed = p.wallTabs && segments.length > 0;
    const dividerAdds = (offset) =>
      segments.map((s) => ({ ids: withComponents(dividerId(s)), offset }));
    if (joined) {
      const lower = crossing.some((s) => s.axis === "x") ? "x" : "y";
      add({
        id: "dividers-join",
        title: t("Join the dividers"),
        text: [
          ...(crossing.some((s) => s.axis !== lower)
            ? [t("Lower the crossing dividers into the slots until all top edges are level.")]
            : []),
          ...(partial.length
            ? [t("Push the tabs of the short dividers into the slots of the long ones.")]
            : []),
          ...(p.laserOnly ? [t("Fit everything dry first, then glue the joints.")] : []),
        ],
        adds: [
          ...crossing
            .filter((s) => s.axis === lower)
            .map((s) => ({ ids: withComponents(dividerId(s)) })),
          ...crossing
            .filter((s) => s.axis !== lower)
            .map((s) => ({
              ids: withComponents(dividerId(s)),
              offset: [0, p.divHeight * 0.6 + far * 0.4, 0],
            })),
          ...partial.map((s) => {
            const out =
              s.axis === "x" ? (s.startWall ? "front" : "back") : s.startWall ? "left" : "right";
            return { ids: withComponents(dividerId(s)), offset: scale(OUT[out], far) };
          }),
        ],
        // Without wall tabs the joined dividers are put aside until the walls stand.
        keep: tabbed,
      });
    }
    const touched = WALLS.filter((id) =>
      segments.some(
        (s) =>
          (id === "front" && s.axis === "x" && s.startWall) ||
          (id === "back" && s.axis === "x" && s.endWall) ||
          (id === "left" && s.axis === "y" && s.startWall) ||
          (id === "right" && s.axis === "y" && s.endWall),
      ),
    );
    const others = WALLS.filter((id) => !tabbed || !touched.includes(id));
    if (tabbed)
      add({
        id: "walls-tabs",
        title: t("Attach the walls to the dividers"),
        text: [
          t(
            "Push the walls onto the divider tabs from outside. The walls stand on the same surface as the dividers.",
          ),
          ...(p.laserOnly ? [t("Glue the joints and hold them together with tape.")] : []),
        ],
        adds: [
          ...(joined ? [] : dividerAdds()),
          ...touched.map((id) => ({ ids: withComponents(id), offset: scale(OUT[id], far) })),
        ],
      });
    const baseScrews = screws(byId("base"), -p.thickness, [0, 1, 0]),
      screwHardware = fastening?.screw ? [[fastening.screw, 4]] : [];
    const slideText = [
      t("Slide each wall down into the corner grooves until it touches the base."),
      t("If a wall is tight, sand its edges lightly. Do not force it."),
    ];
    const baseText = p.laserOnly
      ? t("Glue the wall tabs into the slots of the base.")
      : fastening.kind === "magnet"
        ? t("The magnets pull the base into position.")
        : t("Fasten the base with four screws from below.");
    if (p.laserOnly) {
      if (tabbed) {
        if (others.length)
          add({
            id: "walls",
            title: t("Close the walls"),
            text: [
              t("Push the remaining walls on from the side so that the fingers interlock."),
              t("Glue the joints and check that the corners are square."),
            ],
            adds: others.map((id) => ({ ids: withComponents(id), offset: scale(OUT[id], far) })),
          });
        add({
          id: "base",
          title: t("Attach the base"),
          text: [t("Lift the frame onto the base."), baseText],
          adds: [{ ids: withComponents("base"), offset: [0, -far, 0] }],
        });
      } else
        add({
          id: "walls",
          title: t("Set the walls on the base"),
          text: [
            t("Join the four walls so that the fingers interlock, then push them into the base."),
            baseText,
            t("Glue the joints and check that the corners are square."),
          ],
          adds: [
            { ids: withComponents("base") },
            ...WALLS.map((id) => ({
              ids: withComponents(id),
              offset: OUT[id].map((n, i) => (i === 1 ? far * 0.6 : n * far * 0.7)),
            })),
          ],
        });
    } else if (tabbed) {
      add({
        id: "corners",
        title: t("Slide on the corners"),
        text: [
          t(
            "Slide a corner down over the edges of the walls at each corner, with the chamfered side facing out.",
          ),
          ...(levelPlates.length
            ? [t("All ledges for the levels face inwards and slope downwards.")]
            : []),
        ],
        adds: CORNERS.map((id) => ({ ids: [id], offset: [0, p.height * 0.6 + far * 0.5, 0] })),
      });
      if (others.length)
        add({
          id: "walls",
          title: t("Slide in the remaining walls"),
          text: [
            t(
              "Slide the remaining walls down into the free corner grooves until all edges are level.",
            ),
            t("If a wall is tight, sand its edges lightly. Do not force it."),
          ],
          adds: others.map((id) => ({
            ids: withComponents(id),
            offset: [0, p.height * 0.6 + far * 0.5, 0],
          })),
        });
      add({
        id: "base",
        title: t("Attach the base"),
        text: [t("Place the frame on the base and line up the corner holes."), baseText],
        adds: [{ ids: withComponents("base"), offset: [0, -far, 0] }],
        fasteners: baseScrews,
        hardware: screwHardware,
      });
    } else {
      add({
        id: "corners",
        title: t("Fix the corners to the base"),
        text: [
          t("Place the four corners on the base with the chamfered side facing out."),
          baseText,
          ...(levelPlates.length
            ? [t("All ledges for the levels face inwards and slope downwards.")]
            : []),
        ],
        adds: [
          { ids: withComponents("base") },
          ...CORNERS.map((id) => ({ ids: [id], offset: [0, far, 0] })),
        ],
        fasteners: baseScrews.map((f) => ({ ...f, distance: far * 0.7 })),
        hardware: screwHardware,
      });
      add({
        id: "walls",
        title: t("Slide in the walls"),
        text: slideText,
        adds: WALLS.map((id) => ({
          ids: withComponents(id),
          offset: [0, p.height * 0.6 + far * 0.5, 0],
        })),
      });
    }
    if (segments.length && !tabbed)
      add({
        id: "dividers",
        title: t("Insert the dividers"),
        text: [
          t("Lower the dividers into the case until they stand on the base."),
          t(
            "They are not attached to the walls. Fix them with a drop of glue if they should stay in place.",
          ),
        ],
        adds: dividerAdds([0, p.height * 0.8 + far * 0.5, 0]),
      });
    for (const q of levelPlates) {
      const f = levelFastening(p, q);
      add({
        id: q.id,
        title: tf("Insert the level: {0}", q.name),
        text: [
          t("Lower the plate onto the corner ledges."),
          t("Fasten it to the ledges with four screws from above."),
        ],
        adds: [{ ids: withComponents(q.id), offset: [0, p.height - q.elevation + far * 0.5, 0] }],
        fasteners: screws(q, q.elevation + panelThickness(p, q), [0, -1, 0], f).map((s) => ({
          ...s,
          distance: p.height - q.elevation + far,
        })),
        hardware: [[f.screw, 4]],
      });
    }
  }
  closeLid();

  // ---- Magnetic enclosures on the outside ----
  const last = components.filter(attachedLast),
    viewOf = (c) =>
      ["back", "left"].includes(c.panel) ? "back" : c.panel === "base" ? "below" : undefined;
  for (const view of [undefined, "back", "below"]) {
    const list = last.filter((c) => viewOf(c) === view);
    if (!list.length) continue;
    add({
      id: "enclosures-" + (view ?? "front"),
      title: t(
        view === "back"
          ? "Snap on the enclosures at the back"
          : view === "below"
            ? "Snap on the enclosures below"
            : "Snap on the enclosures",
      ),
      text: componentText(list),
      view,
      adds: list.map((c) => ({
        ids: [componentId(c)],
        component: c,
        offset: scale(OUT[c.panel], far * 0.7),
      })),
      hardware: list.flatMap((c) => componentHardware(p, c)),
    });
  }

  // Name the parts each step adds, counting identical ones together.
  const parts = guideParts(p);
  return steps.map((step) => {
    const used = new Map();
    for (const a of step.adds) {
      const own = a.component
        ? parts.find((x) => x.key === componentKey(a.component))
        : parts.find((x) => a.ids.some((id) => x.ids.includes(id) && x.role !== "electronics"));
      if (own) used.set(own.key, (used.get(own.key) || 0) + (a.count ?? 1));
    }
    return { ...step, parts: [...used].map(([key, count]) => ({ key, count })) };
  });
}
