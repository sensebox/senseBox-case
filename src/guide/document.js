import { getLanguage, t, tf } from "../i18n.js";
import { caseDimensions } from "../model/dimensions.js";
import { fabricationMode, fabricationModes } from "../model/fabrication.js";
import { colorRoles } from "./colors.js";
import { guideHardware, guideTools, mm } from "./steps.js";

// Lays the assembly guide out as one self-contained HTML file: A4 pages on
// paper, and a readable page on any screen.

export const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const h = escapeHTML;
const chunk = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );

const STYLE = `
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: #e6ebe2; color: #2d2f2c; font: 10.5pt/1.5 Lato, system-ui, sans-serif; }
h1, h2, h3 { font-family: "Brix Slab", Georgia, serif; line-height: 1.15; margin: 0; text-wrap: balance; }
p, ul { margin: 0; }
img { display: block; max-width: 100%; }
.page { position: relative; display: flex; flex-direction: column; width: 210mm; min-height: 297mm; margin: 8mm auto; padding: 14mm 15mm 18mm; background: #fff; box-shadow: 0 2px 14px #1a2e1026; }
.page-foot { position: absolute; left: 15mm; right: 15mm; bottom: 8mm; display: flex; justify-content: space-between; gap: 8mm; font-size: 8pt; color: #5d6659; }
.page-foot span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cover { padding-top: 16mm; background: linear-gradient(#edf5e8 0 236mm, #fff 236mm); }
.cover .logo { height: 11mm; align-self: flex-start; }
.cover h1 { margin-top: 15mm; font-size: 34pt; overflow-wrap: anywhere; }
.cover .kicker { margin-top: 3mm; font-size: 14pt; color: #36572b; }
.cover .hero { flex: 1; display: grid; place-items: center; min-height: 0; }
.cover .hero img { width: 172mm; max-height: 129mm; object-fit: contain; mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent); }
.facts { display: grid; grid-template-columns: 1.1fr 1.5fr 0.6fr; gap: 8mm; margin-top: 8mm; }
.facts dt { font-size: 8.5pt; color: #5d6659; }
.facts dd { margin: 0; font: 700 12pt/1.3 "Brix Slab", Georgia, serif; }
.colors { display: flex; flex-wrap: wrap; gap: 2mm 7mm; margin: 6mm 0 4mm; padding: 0; list-style: none; font-size: 9.5pt; }
.colors li { display: flex; align-items: center; gap: 2mm; }
.swatch { flex: none; width: 4.5mm; height: 4.5mm; border: 0.25mm solid #0003; border-radius: 50%; }
.page h2 { font-size: 21pt; }
.lead { margin: 2mm 0 6mm; max-width: 130mm; color: #5d6659; }
.parts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; }
.part { min-width: 0; break-inside: avoid; }
.part figure { position: relative; display: grid; place-items: center; height: 31mm; margin: 0 0 1.5mm; border-radius: 2.5mm; background: #f3f6f0; }
.part img { width: 38mm; height: 29mm; object-fit: contain; }
.count { position: absolute; top: 1.5mm; left: 2mm; font: 700 11pt "Brix Slab", Georgia, serif; }
.part strong, .part span { display: block; overflow-wrap: anywhere; }
.part strong { font-size: 9.5pt; line-height: 1.25; }
.part div > span { font-size: 8pt; color: #5d6659; }
.lists { display: grid; grid-template-columns: 3fr 2fr; gap: 10mm; margin-top: 9mm; break-inside: avoid; }
.lists h3, .needs h3 { margin-bottom: 2mm; font-size: 12pt; }
.lists ul { padding: 0; list-style: none; }
.lists li { display: flex; gap: 3mm; padding: 1.4mm 0; border-top: 0.2mm solid #dde4d8; font-size: 9.5pt; }
.lists li b { flex: none; min-width: 9mm; }
.step { flex: none; display: grid; grid-template-columns: 62mm 1fr; gap: 6mm; min-height: 126mm; break-inside: avoid; }
.step + .step { margin-top: 5mm; padding-top: 6mm; border-top: 0.3mm solid #cbd5c5; }
.number { display: block; font: 700 34pt/1 "Brix Slab", Georgia, serif; color: #62a044; }
.step h2 { margin: 1mm 0 3mm; font-size: 16pt; overflow-wrap: anywhere; }
.step-text p + p { margin-top: 2mm; }
.needs { margin-top: 5mm; font-size: 9pt; line-height: 1.35; }
.needs h3 { font-size: 10pt; }
.needs ul { padding: 0; list-style: none; }
.needs li { display: flex; align-items: center; gap: 2mm; min-height: 8mm; overflow-wrap: anywhere; }
.needs img, .needs i { flex: none; width: 11mm; height: 8mm; object-fit: contain; }
.needs b { flex: none; min-width: 7mm; }
.picture { display: grid; place-items: center; align-self: stretch; border-radius: 3mm; background: #f3f6f0; min-height: 0; overflow: hidden; }
.picture img { width: 112mm; height: 112mm; object-fit: contain; }
@media print { body { background: none; } .page { margin: 0; box-shadow: none; break-after: page; } .page:last-child { break-after: auto; } }
@media screen and (max-width: 820px) {
  .page { width: auto; min-height: 0; margin: 0 0 12px; padding: 24px 18px 48px; }
  .page-foot { left: 18px; right: 18px; bottom: 14px; }
  .cover { background: #edf5e8; }
  .cover h1 { margin-top: 28px; font-size: 26pt; }
  .facts, .lists, .step { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .step { min-height: 0; }
  .picture { order: -1; }
  .picture img, .cover .hero img { width: 100%; height: auto; }
  .parts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}`;

/**
 * The complete guide as an HTML string. `images` comes from renderGuide and
 * `assets` holds data URLs for the fonts and logo: {logo, heading, body}.
 */
export function guideDocument({ p, name, steps, parts, colors, images, assets = {} }) {
  const lang = getLanguage(),
    outer = caseDimensions(p).outer,
    mode = fabricationModes.find((m) => m.id === fabricationMode(p)),
    hardware = guideHardware(steps),
    tools = guideTools(p);
  const dimensions = ["width", "depth", "height"].map((k) => mm(outer[k])).join(" × ");
  const image = (src, alt) => (src ? `<img src="${h(src)}" alt="${h(alt)}">` : "");
  const face = (family, src, weight) =>
    src
      ? `@font-face{font-family:"${family}";src:url("${src}") format("woff2");font-weight:${weight}}`
      : "";

  const partCard = (part) =>
    `<div class="part"><figure>${image(images.parts[part.key], part.name)}<span class="count">${part.count}×</span></figure><div><strong>${h(part.name)}</strong><span>${h(part.detail)}</span></div></div>`;
  const list = (title, items) =>
    items.length ? `<section><h3>${h(title)}</h3><ul>${items.join("")}</ul></section>` : "";
  const lists = `<div class="lists">${list(
    t("Fasteners"),
    hardware.map((x) => `<li><b>${x.count}×</b><span>${h(x.label)}</span></li>`),
  )}${list(
    t("Tools"),
    tools.map((x) => `<li>${h(x)}</li>`),
  )}</div>`;

  const stepBlock = (step, index) => {
    const needs = [
      ...step.parts.map(({ key, count }) => {
        const part = parts.find((x) => x.key === key);
        return `<li>${image(images.parts[key], "") || "<i></i>"}<b>${count}×</b><span>${h(part.name)}</span></li>`;
      }),
      ...step.hardware.map((x) => `<li><i></i><b>${x.count}×</b><span>${h(x.label)}</span></li>`),
    ];
    return `<section class="step"><div class="step-text"><span class="number">${index + 1}</span><h2>${h(step.title)}</h2>${step.text
      .map((x) => `<p>${h(x)}</p>`)
      .join(
        "",
      )}<div class="needs"><h3>${h(t("You need"))}</h3><ul>${needs.join("")}</ul></div></div><div class="picture">${image(
      images.steps[step.id],
      tf("Step {0}: {1}", index + 1, step.title),
    )}</div></section>`;
  };

  // The first parts page leaves room for the fastener and tool lists.
  const listRows = Math.max(hardware.length, tools.length);
  const cards = chunk(parts, 16),
    lastRows = Math.ceil((cards.at(-1)?.length || 0) / 4),
    separate = lastRows * 48 + listRows * 9 > 215;
  const pages = [
    ...cards.map(
      (group, i) =>
        `${i ? "" : `<h2>${h(t("Parts and tools"))}</h2><p class="lead">${h(t("Lay everything out and check that it is complete before you start."))}</p>`}<div class="parts">${group.map(partCard).join("")}</div>${i === cards.length - 1 && !separate ? lists : ""}`,
    ),
    ...(separate ? [lists] : []),
    ...chunk(steps.map(stepBlock), 2).map((group) => group.join("")),
  ];
  const total = pages.length + 1;
  const foot = (n) =>
    `<footer class="page-foot"><span>${h(name)}</span><span>${n} / ${total}</span></footer>`;

  const cover = `<article class="page cover">${
    assets.logo ? `<img class="logo" src="${h(assets.logo)}" alt="senseBox">` : ""
  }<h1>${h(name)}</h1><p class="kicker">${h(t("Assembly guide"))}</p><div class="hero">${image(
    images.cover,
    t("The finished case"),
  )}</div><dl class="facts"><div><dt>${h(t("Outer dimensions"))}</dt><dd>${dimensions} mm</dd></div><div><dt>${h(
    t("Fabrication method"),
  )}</dt><dd>${h(t(mode.label))}</dd></div><div><dt>${h(t("Steps"))}</dt><dd>${steps.length}</dd></div></dl><ul class="colors">${colorRoles(
    p,
  )
    .map(
      ([role, label]) =>
        `<li><span class="swatch" style="background:${h(colors[role])}"></span>${h(t(label))}</li>`,
    )
    .join("")}</ul>${foot(1)}</article>`;

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(
    name,
  )} – ${h(t("Assembly guide"))}</title><style>${face("Brix Slab", assets.heading, "400 900")}${face(
    "Lato",
    assets.body,
    "400",
  )}${STYLE}</style></head><body>${cover}${pages
    .map((content, i) => `<article class="page">${content}${foot(i + 2)}</article>`)
    .join("")}</body></html>`;
}
