import { strToU8, zipSync } from "fflate";
import { t, tf } from "../i18n.js";
import { caseDimensions } from "../model/dimensions.js";
import { fabricationMode, fabricationModes } from "../model/fabrication.js";
import { colorRoles } from "./colors.js";
import { guideHardware, guideTools, mm } from "./steps.js";

// The assembly guide as a Markdown file with its pictures beside it.

/** Keep text literal inside Markdown: no markup, links, HTML or table breaks. */
export const escapeMarkdown = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/[\\`*_[\]<>#|~&!]/g, "\\$&");
const md = escapeMarkdown;
const slug = (key) => key.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
const number = (n) => String(n).padStart(2, "0");

/**
 * Build the guide from the data createGuide collects. Returns {text, files}:
 * the Markdown and a map from each picture's relative path to its data URL.
 */
export function guideMarkdown({ p, name, steps, parts, colors, images }) {
  const files = {},
    picture = (path, url, alt) => {
      if (!url) return "";
      files[path] = url;
      return `![${md(alt)}](${path})`;
    };
  const outer = caseDimensions(p).outer,
    mode = fabricationModes.find((m) => m.id === fabricationMode(p)),
    dimensions = ["width", "depth", "height"].map((k) => mm(outer[k])).join(" × "),
    hardware = guideHardware(steps),
    tools = guideTools(p);
  // Numbered names stay unique even when two part keys reduce to the same slug.
  const pictures = new Map(
    parts.map((part, i) => [
      part.key,
      picture(
        `images/part-${number(i + 1)}-${slug(part.key)}.png`,
        images.parts[part.key],
        part.name,
      ),
    ]),
  );
  const list = (items) => items.map((x) => `- ${x}`).join("\n");
  const counted = (items) => list(items.map((x) => `${x.count} × ${md(x.label)}`));
  const blocks = [
    `# ${md(name)}`,
    `**${md(t("Assembly guide"))}**`,
    picture("images/cover.png", images.cover, t("The finished case")),
    list([
      `${md(t("Outer dimensions"))}: ${dimensions} mm`,
      `${md(t("Fabrication method"))}: ${md(t(mode.label))}`,
      ...colorRoles(p).map(([role, label]) => `${md(t(label))}: \`${colors[role]}\``),
    ]),
    `## ${md(t("Parts and tools"))}`,
    md(t("Lay everything out and check that it is complete before you start.")),
    [
      `| ${[t("Picture"), t("Quantity"), t("Part"), t("Details")].map(md).join(" | ")} |`,
      "| --- | ---: | --- | --- |",
      ...parts.map(
        (part) =>
          `| ${pictures.get(part.key)} | ${part.count} | ${md(part.name)} | ${md(part.detail)} |`,
      ),
    ].join("\n"),
    ...(hardware.length ? [`### ${md(t("Fasteners"))}`, counted(hardware)] : []),
    ...(tools.length ? [`### ${md(t("Tools"))}`, list(tools.map(md))] : []),
    ...steps.flatMap((step, i) => {
      const title = tf("Step {0}: {1}", i + 1, step.title);
      return [
        `## ${md(title)}`,
        picture(`images/step-${number(i + 1)}-${slug(step.id)}.png`, images.steps[step.id], title),
        ...step.text.map(md),
        `**${md(t("You need"))}**`,
        counted([
          ...step.parts.map(({ key, count }) => ({
            count,
            label: parts.find((x) => x.key === key).name,
          })),
          ...step.hardware,
        ]),
      ];
    }),
  ];
  return { text: blocks.filter(Boolean).join("\n\n") + "\n", files };
}

/**
 * Put a transparent picture on the guide's light background, so that shadows
 * and dark parts stay visible in Markdown viewers with a dark theme.
 */
async function pictureBytes(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.fillStyle = "#f3f6f0";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not create the ZIP file. Please try again.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** ZIP with `<folder>/README.md` and `<folder>/images/`. */
export async function markdownArchive(data, folder, toBytes = pictureBytes) {
  const { text, files } = guideMarkdown(data);
  const entries = { [`${folder}/README.md`]: strToU8(text) };
  for (const [path, url] of Object.entries(files))
    // PNGs are compressed already; store them as they are.
    entries[`${folder}/${path}`] = [await toBytes(url), { level: 0 }];
  return zipSync(entries);
}
