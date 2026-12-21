import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model/geometry.js";
import { applyFabricationMode, fabricationModes } from "../src/model/fabrication.js";
import { defaultMaterial } from "../src/model/material.js";
import { parseProject, serializeProject } from "../src/project/project.js";
import { assemblySteps, guideHardware, guideParts } from "../src/guide/steps.js";
import { colorRoles, defaultColors, guideColors } from "../src/guide/colors.js";
import { guideDocument } from "../src/guide/document.js";
import { guideMarkdown, markdownArchive } from "../src/guide/markdown.js";
import { strFromU8, unzipSync } from "fflate";
import { setLanguage } from "../src/i18n.js";
import de from "../src/locales/de.json" with { type: "json" };

const board = (panel, extra = {}) => ({
  id: "b-" + panel + (extra.mountSide ?? ""),
  type: "senseBox_25x25-holes",
  panel,
  x: 40,
  y: 25,
  rotation: 0,
  ...extra,
});
const oled = { ...board("lid"), id: "oled", type: "oled-magnet-enclosure" };
const variants = [
  {},
  { wallTabs: false },
  { nx: 0, ny: 0 },
  { nx: 1, ny: 1 },
  { nx: 1, ny: 1, wallTabs: false },
  { nx: 1, ny: 1, xSpans: [{ side: "start", target: 0 }] },
  { lid: false },
  { insert: "m3" },
  { insert: "magnet-6x2" },
];
const designs = fabricationModes.flatMap(({ id }) =>
  variants.map((v) => ({
    mode: id,
    p: applyFabricationMode(
      { ...defaults, width: 160, depth: 120, ...v, cutouts: [board("front"), board("base"), oled] },
      id,
    ),
  })),
);

test("every part is installed exactly once, in every case type", () => {
  for (const { mode, p } of designs) {
    const installed = [];
    const steps = assemblySteps(p);
    const last = steps.at(-1);
    for (const step of steps)
      if (!step.alone && step.id !== "dividers-join")
        installed.push(
          ...step.adds.flatMap((a) => a.ids).filter((id) => !step.placed.includes(id)),
        );
    const joined = steps.find((s) => s.id === "dividers-join");
    if (joined && steps.some((s) => s.id === "walls-tabs"))
      installed.push(...joined.adds.flatMap((a) => a.ids));
    const placed = new Set([...last.placed, ...last.adds.flatMap((a) => a.ids)]);
    assert.equal(new Set(installed).size, installed.length, mode);
    for (const part of guideParts(p))
      for (const id of part.ids) assert(placed.has(id), `${mode}: ${id} is never installed`);
  }
});

test("steps have unique ids, text and a part or fastener list", () => {
  for (const { mode, p } of designs) {
    const steps = assemblySteps(p);
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
    for (const s of steps) {
      assert(s.title && s.text.length, `${mode} ${s.id}`);
      assert(s.parts.length, `${mode} ${s.id} lists no parts`);
      assert(!/undefined|NaN|\{\d\}/.test(JSON.stringify(s)), `${mode} ${s.id}`);
    }
  }
});

test("dividers with wall tabs are joined to the walls before the corners close them in", () => {
  const ids = (p) => assemblySteps({ ...defaults, ...p }).map((s) => s.id);
  assert.deepEqual(ids({}), ["walls-tabs", "corners", "walls", "base", "lid"]);
  assert.deepEqual(ids({ wallTabs: false }), ["corners", "walls", "dividers", "lid"]);
});

test("corner fasteners match the fastening and the lid", () => {
  const total = (p, word) =>
    guideHardware(assemblySteps({ ...defaults, ...p }))
      .filter((h) => h.label.includes(word))
      .reduce((n, h) => n + h.count, 0);
  assert.equal(total({}, "crew"), 8);
  assert.equal(total({ lid: false }, "crew"), 4);
  assert.equal(total({ insert: "m3" }, "insert"), 8);
  assert.equal(total({ insert: "magnet-6x2" }, "Magnet"), 16);
  assert.equal(total({ insert: "magnet-6x2" }, "crew"), 0);
  assert.equal(total({ fullPrint: true, insert: "m3" }, "insert"), 4);
  assert.equal(total({ laserOnly: true }, "crew"), 0);
});

test("levels go in from the bottom up, after the walls", () => {
  const p = {
    ...defaults,
    nx: 0,
    height: 100,
    levels: [
      { id: "top", name: "Top", height: 70 },
      { id: "low", name: "Low", height: 35 },
    ],
  };
  assert.deepEqual(
    assemblySteps(p).map((s) => s.id),
    ["corners", "walls", "level-low", "level-top", "lid"],
  );
});

test("material colours are saved with the project and validated", () => {
  const material = { ...defaultMaterial, colors: { panels: "#dcbc8c" } };
  const parsed = parseProject(serializeProject("Case", defaults, material)).material;
  assert.deepEqual(parsed.colors, { panels: "#dcbc8c" });
  assert.deepEqual(guideColors(parsed), { ...defaultColors, panels: "#dcbc8c" });
  assert(!("colors" in parseProject(serializeProject("Case", defaults, defaultMaterial)).material));
  for (const colors of [{ panels: "red;}" }, { other: "#ffffff" }, [], "x"])
    assert.throws(() =>
      parseProject(serializeProject("Case", defaults, { ...defaultMaterial, colors })),
    );
  for (const { p } of designs)
    for (const [role, label] of colorRoles(p)) {
      assert(role in defaultColors);
      assert(de[label], label);
    }
});

test("the document is complete in both languages and escapes project names", () => {
  for (const lang of ["en", "de"]) {
    setLanguage(lang);
    for (const { p } of designs) {
      const steps = assemblySteps(p),
        parts = guideParts(p);
      const images = {
        cover: "data:cover",
        steps: Object.fromEntries(steps.map((s) => [s.id, "data:" + s.id])),
        parts: {},
      };
      const html = guideDocument({
        p,
        name: "<script>x</script>",
        steps,
        parts,
        colors: guideColors(),
        images,
      });
      assert(!html.includes("<script>"));
      assert(!/undefined|NaN/.test(html));
      for (const s of steps) assert(html.includes(`src="data:${s.id}"`), s.id);
    }
  }
  setLanguage("en");
});

test("the base has its own colour unless it is fused to the walls", () => {
  for (const { p } of designs) {
    const roles = colorRoles(p).map(([role]) => role),
      part = (key) => guideParts(p).find((x) => x.key === key);
    assert.equal(roles.includes("base"), !p.fullPrint);
    if (p.fullPrint) continue;
    assert.equal(part("base").role, "base");
    assert.equal(part("front").role, "panels");
  }
});

test("the Markdown archive holds every picture it links to and escapes names", async () => {
  for (const { p } of designs) {
    const steps = assemblySteps(p),
      parts = guideParts(p);
    const data = {
      p,
      name: "A|B <img> [x](y)",
      steps,
      parts,
      colors: guideColors(),
      images: {
        cover: "cover",
        steps: Object.fromEntries(steps.map((s) => [s.id, s.id])),
        parts: Object.fromEntries(parts.map((x) => [x.key, x.key])),
      },
    };
    const { text } = guideMarkdown(data);
    assert(text.startsWith("# A\\|B \\<img\\> \\[x\\](y)\n"));
    assert(!/undefined|NaN/.test(text));
    const zip = unzipSync(await markdownArchive(data, "guide", async (url) => Buffer.from(url)));
    assert.equal(strFromU8(zip["guide/README.md"]), text);
    const links = [...text.matchAll(/\]\((images\/[^)]+)\)/g)].map((m) => "guide/" + m[1]);
    assert.equal(links.length, 1 + steps.length + parts.length);
    assert.deepEqual(Object.keys(zip).sort(), ["guide/README.md", ...links].sort());
  }
});
