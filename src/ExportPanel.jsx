import React from "react";
import { Download } from "lucide-react";
import { t } from "./i18n";
import BundleExport from "./BundleExport";
import PrintedExport from "./PrintedExport";
import MaterialExport from "./MaterialExport";
import DownloadCard from "./DownloadCard";
import { download, safeFilename } from "./download";
import { cornerSTL, svg } from "./geometry";
import { outlineBounds } from "./baseplate";
import { holderMesh, holders } from "./mcuHolder";
import { printedSTL } from "./printedCase";
import { cornerPrintOrientation, levelsAvailable } from "./levelSupports";
import { awaitsPrintedGeometry, needsGeneratedCorner, printsPanels } from "./fabrication";

/** Step 6: every fabrication download for the current design. */
export default function ExportPanel({
  p,
  name,
  material,
  setMaterial,
  parts,
  errors,
  printed,
  printError,
  busy,
  notify,
}) {
  const invalid = errors.length > 0;
  const printedLevels = printsPanels(p)
    ? []
    : levelsAvailable(p)
      ? (p.levels || []).filter((l) => l.fabrication === "printed")
      : [];
  const sheetParts = printsPanels(p) ? [] : parts.filter((q) => !q.printedLevel);

  async function exportCorner() {
    try {
      download(
        needsGeneratedCorner(p)
          ? printedSTL(cornerPrintOrientation(printed.levelCorner))
          : await cornerSTL(p),
        `corner-${p.height}mm.stl`,
        "model/stl",
      );
      notify("Corner STL downloaded. Print four copies; rotate each into position.");
    } catch {
      notify("Download failed. Please try again.");
    }
  }

  return (
    <section className="exports-screen" aria-label={t("Downloads")}>
      <div className="export-heading" id="exports">
        <div>
          <h2>{t("Ready for the workshop")}</h2>
          <p>
            {t(
              p.printedPanels
                ? "Print separate panels, install their inserts, then assemble the corners."
                : p.fullPrint
                  ? "Download the fused body and separate lid as STL files."
                  : "Choose a material size and download each cutting sheet at 1:1 scale.",
            )}
          </p>
        </div>
      </div>
      {invalid && (
        <div className="errors" role="alert">
          <strong>{t("Fix these problems before downloading:")}</strong>
          <ul>
            {errors.map((e) => (
              <li key={e}>{t(e)}</li>
            ))}
          </ul>
        </div>
      )}
      <BundleExport
        p={p}
        name={name}
        material={material}
        printed={printed}
        disabled={invalid || !!printError || (awaitsPrintedGeometry(p) && !printed)}
      />
      {printsPanels(p) ? (
        <PrintedExport
          p={p}
          name={name}
          printed={invalid ? null : printed}
          error={printError}
          busy={!invalid && busy}
        />
      ) : (
        <MaterialExport material={material} setMaterial={setMaterial} p={p} disabled={invalid} />
      )}
      {!p.fullPrint && !p.laserOnly && (
        <section className="material-export">
          <h2>{t("Printed corner")}</h2>
          {levelsAvailable(p) && !!p.levels?.length && (
            <p className="hint">
              {t(
                "Levels rest on integrated corner ledges. Shelf screw holes and ledge pockets follow the selected shelf insert. Without inserts, use M3 plastic-compatible screws, plate thickness + 2 mm long. Updated corner STLs are oriented lengthwise with the outer corner on the bed. Ledge slopes account for this orientation; no separate brackets are needed.",
              )}
            </p>
          )}
          <div className="downloads">
            <DownloadCard
              title={t("Printed corner")}
              detail={t("STL · print 4 copies")}
              disabled={invalid || (needsGeneratedCorner(p) && !printed?.levelCorner)}
              onClick={exportCorner}
            />
          </div>
        </section>
      )}
      {holders(p).length > 0 && !printsPanels(p) && (
        <section className="material-export">
          <h2>{t("MCU-S2 acrylic plate holder")}</h2>
          <p>
            {t(
              "Print one pair of rails per holder placement and attach them to the baseplate. The reference has no fixing holes. Preserve the rail spacing shown in the assembly and leave room to slide in the acrylic plate.",
            )}
          </p>
          <div className="downloads">
            <DownloadCard
              title={t("Download holder rails · STL")}
              detail={t("STL · one pair of rails per holder")}
              onClick={() =>
                download(printedSTL(holderMesh()), "MCUs2_Acryl_holder.stl", "model/stl")
              }
            />
          </div>
        </section>
      )}
      {printedLevels.length > 0 && (
        <section className="material-export">
          <h2>{t("Printed level plates")}</h2>
          <p>{t("Print each plate flat, with insert bosses facing up.")}</p>
          <div className="downloads">
            {printedLevels.map((l) => {
              const mesh = printed?.panels?.["level-" + l.id];
              return (
                <DownloadCard
                  key={l.id}
                  title={l.name || t("Printed level plate")}
                  detail={t("STL · print flat · bosses facing up")}
                  disabled={invalid || !mesh}
                  onClick={() =>
                    download(printedSTL(mesh), safeFilename(l.name, "level") + ".stl", "model/stl")
                  }
                />
              );
            })}
          </div>
          {printError && <p role="alert">{t(printError)}</p>}
        </section>
      )}
      {sheetParts.length > 0 && (
        <details className="part-list">
          <summary>
            {t("Individual panel downloads ")}
            <span>
              {sheetParts.length}
              {t(" parts")}
            </span>
          </summary>
          {sheetParts.map((q) => {
            const b = outlineBounds(q);
            return (
              <div key={q.id}>
                <span>{q.level ? q.name : t(q.name)}</span>
                <span>
                  {b.w.toFixed(1)} × {b.h.toFixed(1)} × {q.axis ? p.divThickness : p.thickness} mm
                </span>
                <button
                  type="button"
                  className="icon-button"
                  disabled={invalid}
                  onClick={() => download(svg(p, q.id), q.id + ".svg", "image/svg+xml")}
                  aria-label={t("Download " + q.name)}
                >
                  <Download size={16} />
                </button>
              </div>
            );
          })}
        </details>
      )}
      <p className="note">
        {t(
          "3D shows nominal dimensions, including the cutouts and divider joints. Test one corner with a small panel offcut before fabricating the full set.",
        )}
      </p>
    </section>
  );
}
