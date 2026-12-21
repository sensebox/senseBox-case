import { printedThread, metricScrews } from "../model/threads.js";
import { validateCustomShapes } from "../cutouts/customCutout.js";
import { validateSVGContours } from "../cutouts/svgContours.js";
import { boardModels } from "../cutouts/electronics.js";
import { defaults, panels } from "../model/geometry.js";
import { mirrorAxis } from "../model/panelSides.js";
import { defaultMaterial, sheetSizes } from "../model/material.js";
import { definition } from "../cutouts/cutouts.js";
import { inserts, magnets } from "../model/inserts.js";
import { defaultColors, isColor } from "../guide/colors.js";

const fail = () => {
  throw new Error("Invalid project file. Choose a senseBox:case project JSON file.");
};
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const number = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 100000;
export function projectFilename(name) {
  return safeFilename(name, "Untitled case") + ".sensebox.json";
}
export function serializeProject(name, design, material) {
  return JSON.stringify(
    { format: "sensebox-case", version: 1, name: name.trim() || "Untitled case", design, material },
    null,
    2,
  );
}
/**
 * Older projects drew the lid as seen from outside; it is now drawn as seen
 * from inside. Mirror its components left to right, with their rotation
 * reversed, so every part stays where it was on the real lid.
 */
function migrateLidView(design) {
  design.lidView = "inside";
  if (!design.cutouts.some((c) => c.panel === "lid")) return;
  const axis = mirrorAxis(panels({ ...design, lid: true }).find((q) => q.id === "lid"));
  design.cutouts = design.cutouts.map((c) =>
    c.panel === "lid"
      ? { ...c, x: +(axis - c.x).toFixed(6), rotation: (360 - (c.rotation || 0)) % 360 }
      : c,
  );
}
export function parseProject(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail();
  }
  if (!object(data) || data.format !== "sensebox-case") fail();
  if (data.version !== 1)
    throw new Error("Unsupported project version. This app supports version 1 project files.");
  if (
    typeof data.name !== "string" ||
    data.name.length > 200 ||
    !object(data.design) ||
    !object(data.material)
  )
    fail();
  const design = { ...defaults },
    material = { ...defaultMaterial };
  for (const [key, value] of Object.entries(defaults)) {
    if (!(key in data.design) || ["cutouts", "xPositions", "yPositions"].includes(key)) continue;
    const incoming = data.design[key];
    if (typeof value === "number" ? !number(incoming) : typeof incoming !== typeof value) fail();
    design[key] = incoming;
  }
  if (design.laserOnly && (design.fullPrint || design.printedPanels || design.mixedWalls)) fail();
  if (design.fullPrint && design.printedPanels) fail();
  if (design.mixedWalls && (!design.fullPrint || design.printedPanels)) fail();
  if (
    design.levelInsert !== "none" &&
    !inserts.some((i) => i.id === design.levelInsert) &&
    !printedThread(design.levelInsert)
  )
    fail();
  if (
    design.insert !== "none" &&
    !inserts.some((i) => i.id === design.insert) &&
    !magnets.some((m) => m.id === design.insert) &&
    !printedThread(design.insert)
  )
    fail();
  for (const key of [
    "width",
    "depth",
    "height",
    "thickness",
    "printedWallThickness",
    "cornerSize",
    "divThickness",
    "divHeight",
  ])
    if (design[key] <= 0) fail();
  for (const axis of ["x", "y"]) {
    const count = design[axis === "x" ? "nx" : "ny"];
    if (!Number.isInteger(count) || count < 0 || count > 12) fail();
    const positions = data.design[axis + "Positions"] ?? null;
    if (
      positions !== null &&
      (!Array.isArray(positions) || positions.length !== count || !positions.every(number))
    )
      fail();
    design[axis + "Positions"] = positions;
    const spans = data.design[axis + "Spans"] ?? [];
    if (!Array.isArray(spans) || spans.length > 12) fail();
    design[axis + "Spans"] = spans.map((span) => {
      if (span === null) return null;
      if (
        !object(span) ||
        !["start", "end"].includes(span.side) ||
        !Number.isInteger(span.target) ||
        span.target < 0 ||
        span.target > 11
      )
        fail();
      return { side: span.side, target: span.target };
    });
  }
  for (const side of ["Front", "Right", "Back", "Left"])
    if (design["base" + side] < 0 || design["base" + side] > 200) fail();
  const profiles = data.design.baseProfiles ?? {};
  if (!object(profiles)) fail();
  if (data.design.baseProfiles !== undefined) design.baseProfiles = {};
  for (const side of ["front", "right", "back", "left"])
    if (side in profiles) {
      const values = profiles[side];
      if (
        !Array.isArray(values) ||
        values.length !== 5 ||
        values.some((v) => !number(v) || v < 0 || v > 1)
      )
        fail();
      design.baseProfiles[side] = [...values];
    }
  if ("levels" in data.design) {
    if (!Array.isArray(data.design.levels) || data.design.levels.length > 12) fail();
    const ids = new Set();
    design.levels = data.design.levels.map((level) => {
      if (
        !object(level) ||
        typeof level.id !== "string" ||
        !/^[a-zA-Z0-9-]{1,80}$/.test(level.id) ||
        ids.has(level.id) ||
        !number(level.height) ||
        typeof level.name !== "string" ||
        level.name.length > 80
      )
        fail();
      if (level.fabrication !== undefined && !["laser", "printed"].includes(level.fabrication))
        fail();
      const options = {};
      for (const [key, min, max] of [
        ["thickness", 0.8, 20],
        ["cellSize", 6, 50],
        ["ribWidth", 1, 8],
      ])
        if (key in level) {
          if (!number(level[key]) || level[key] < min || level[key] > max) fail();
          options[key] = level[key];
        }
      if ("grid" in level) {
        if (!["solid", "square", "honeycomb"].includes(level.grid)) fail();
        options.grid = level.grid;
      }
      ids.add(level.id);
      return {
        ...options,
        id: level.id,
        name: level.name,
        height: level.height,
        ...(level.fabrication ? { fabrication: level.fabrication } : {}),
      };
    });
  }
  const cutouts = data.design.cutouts ?? [];
  if (!Array.isArray(cutouts) || cutouts.length > 1000) fail();
  const ids = new Set();
  design.cutouts = cutouts.map((c) => {
    if (
      !object(c) ||
      typeof c.id !== "string" ||
      c.id.length > 200 ||
      ids.has(c.id) ||
      typeof c.type !== "string" ||
      !definition(c.type) ||
      typeof c.panel !== "string" ||
      !/^(base|lid|front|back|left|right|d[xy]\d{1,2}|level-[a-zA-Z0-9-]{1,80})$/.test(c.panel)
    )
      fail();
    ids.add(c.id);
    const clean = { id: c.id, type: c.type, panel: c.panel };
    for (const key of ["x", "y", "rotation"]) {
      if (!number(c[key])) fail();
      clean[key] = c[key];
    }
    for (const key of [
      "width",
      "height",
      "slotWidth",
      "clearance",
      "count",
      "spacing",
      "standoff",
      "bossHeight",
      "bossFlare",
      "modelRotationX",
      "modelRotationY",
      "modelRotationZ",
      "screwLength",
      "clampedThickness",
      "threadTolerance",
    ])
      if (key in c) {
        if (!number(c[key])) fail();
        clean[key] = c[key];
      }
    if (
      !definition(c.type).paths &&
      (!number(c.width) ||
        !number(c.height) ||
        c.width <= 0 ||
        c.height <= 0 ||
        !number(c.clearance))
    )
      fail();
    if (
      c.type === "ventilation" &&
      (!Number.isInteger(c.count) || c.count < 1 || c.count > 50 || !number(c.spacing))
    )
      fail();
    if (c.type === "custom-svg") {
      try {
        validateSVGContours(c.contours);
      } catch {
        fail();
      }
      clean.contours = c.contours.map((r) => r.map((v) => [...v]));
      if ("customShapes" in c) {
        try {
          clean.customShapes = validateCustomShapes(c.customShapes);
        } catch {
          fail();
        }
      }
      if ("name" in c) {
        if (typeof c.name !== "string" || c.name.length > 200) fail();
        clean.name = c.name;
      }
      if ("svgEngrave" in c) {
        if (typeof c.svgEngrave !== "boolean") fail();
        clean.svgEngrave = c.svgEngrave;
      }
    }
    if ("screwSize" in c) {
      if (!metricScrews.some((s) => s.id === c.screwSize)) fail();
      clean.screwSize = c.screwSize;
    }
    if ("mountInsert" in c) {
      if (
        c.mountInsert !== "none" &&
        !inserts.some((i) => i.id === c.mountInsert) &&
        !printedThread(c.mountInsert)
      )
        fail();
      clean.mountInsert = c.mountInsert;
    }
    if ("model" in c) {
      if (!boardModels.some((m) => m.id === c.model && m.pattern === c.type)) fail();
      clean.model = c.model;
    }
    if ("mountSide" in c) {
      if (!["inside", "outside"].includes(c.mountSide)) fail();
      clean.mountSide = c.mountSide;
    }
    if ("showModel" in c) {
      if (typeof c.showModel !== "boolean") fail();
      clean.showModel = c.showModel;
    }
    if ("text" in c) {
      if (typeof c.text !== "string" || c.text.length > 200) fail();
      clean.text = c.text;
    }
    return clean;
  });
  for (const key of ["width", "height", "margin"]) {
    if (!number(data.material[key])) fail();
    material[key] = data.material[key];
  }
  if (
    material.width <= 0 ||
    material.height <= 0 ||
    material.margin < 0 ||
    typeof data.material.rotate !== "boolean" ||
    !(data.material.size === "custom" || Object.hasOwn(sheetSizes, data.material.size))
  )
    fail();
  material.rotate = data.material.rotate;
  material.size = data.material.size;
  if ("colors" in data.material) {
    if (!object(data.material.colors)) fail();
    material.colors = {};
    for (const [role, color] of Object.entries(data.material.colors)) {
      if (!Object.hasOwn(defaultColors, role) || !isColor(color)) fail();
      material.colors[role] = color;
    }
  }
  // Saved files without lidView, or with an older value, drew the lid from outside.
  if (data.design.lidView !== "inside") migrateLidView(design);
  return { name: data.name.trim() || "Untitled case", design, material };
}

// ---- Saving files ----

/** Trigger a browser download for in-memory data. */
export function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Make a user-entered name safe to use as a file name. */
export function safeFilename(name, fallback = "case") {
  return (
    String(name ?? "")
      .trim()
      .replace(/[^\p{L}\p{N}._ -]/gu, "_")
      .slice(0, 100) || fallback
  );
}
