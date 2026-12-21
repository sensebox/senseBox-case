import { assemblySteps, guideParts } from "./steps.js";
import { renderGuide } from "./render.js";
import { guideDocument } from "./document.js";
import { guideColors } from "./colors.js";
import { asset } from "../assets.js";

const dataURL = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load the guide’s fonts and logo. Please try again.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};
let assets;
const loadAssets = () =>
  (assets ??= Promise.all(
    ["sensebox-logo.svg", "brix-slab-bold.woff2", "lato-regular.woff2"].map((file) =>
      dataURL(asset("brand/" + file)),
    ),
  ).then(
    ([logo, heading, body]) => ({ logo, heading, body }),
    (error) => {
      assets = undefined; // allow a retry after a network failure
      throw error;
    },
  ));

/**
 * Build the guide for design `p`. Resolves to null when aborted, otherwise to
 * {html, data}: the self-contained document, and the content it was made from
 * for other formats (see markdown.js).
 */
export async function createGuide({ p, name, material, mesh, printed, signal }) {
  const steps = assemblySteps(p),
    parts = guideParts(p),
    colors = guideColors(material);
  const [files, images] = await Promise.all([
    loadAssets(),
    renderGuide({ p, steps, parts, colors, mesh, printed, signal }),
  ]);
  if (!images) return null;
  const data = { p, name, steps, parts, colors, images };
  return { html: guideDocument({ ...data, assets: files }), data };
}
