import { useState, useMemo } from "react";
import { Download, Layers } from "lucide-react";
import { t } from "../i18n.js";
import {
  DownloadCard,
  partName,
  MeasureField,
  IconButton,
  Button,
  SelectField,
  Toggle,
} from "./controls.jsx";
import { download, safeFilename } from "../project/project.js";
import { cornerSTL, svg, panels } from "../model/geometry.js";
import { outlineBounds } from "../model/polygons.js";
import { holderMesh, holders } from "../cutouts/mcuHolder.js";
import { printedSTL } from "../print/printedCase.js";
import { cornerPrintOrientation, levelsAvailable } from "../model/levels.js";
import {
  awaitsPrintedGeometry,
  needsGeneratedCorner,
  printsPanels,
  removableWalls,
} from "../model/fabrication.js";
import { enclosures } from "../cutouts/enclosures.js";
import { GuideExport } from "./GuideExport.jsx";
import { printBundle } from "../print/printBundle.js";
import { materialLayout, sheetMarkup, sheetSizes, sheetSVG } from "../model/material.js";

/** Step 6: every fabrication download for the current design. */
export function ExportPanel({
  p,
  name,
  material,
  setMaterial,
  parts,
  errors,
  mesh,
  printed,
  printError,
  busy,
  notify,
}) {
  const invalid = errors.length > 0;
  const printsPending = !!printError || (awaitsPrintedGeometry(p) && !printed);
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
        disabled={invalid || printsPending}
      />
      <GuideExport
        p={p}
        name={name}
        material={material}
        setMaterial={setMaterial}
        mesh={mesh}
        printed={printed}
        disabled={
          invalid ||
          printsPending ||
          // The scaled reference corner is drawn from its STL, which loads on start.
          (!p.fullPrint && !p.laserOnly && !needsGeneratedCorner(p) && !mesh?.length)
        }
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
                <IconButton
                  icon={Download}
                  label={t("Download " + q.name)}
                  disabled={invalid}
                  onClick={() => download(svg(p, q.id), q.id + ".svg", "image/svg+xml")}
                />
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

export function BundleExport({ p, name, material, printed, disabled }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      const archive = await printBundle({ p, name, material, printed });
      download(archive, safeFilename(name) + "-print.zip", "application/zip");
    } catch (e) {
      setError(e.message || "Could not create the ZIP file. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="bundle-export">
      <div>
        <h2>{t("Everything for your next print")}</h2>
        <p>
          {t(
            p.laserOnly && !holders(p).length && !enclosures(p).length
              ? "This design has no printed parts. The ZIP contains your editable project file."
              : "All printed parts, including four corners where needed, plus your editable project file.",
          )}
        </p>
      </div>
      <Button
        icon={Download}
        iconSize={18}
        className="primary-button"
        disabled={disabled || busy}
        onClick={save}
      >
        {t(busy ? "Preparing ZIP…" : "Download printed parts + project (.zip)")}
      </Button>
      {error && (
        <p className="project-error" role="alert">
          {t(error)}
        </p>
      )}
    </section>
  );
}

export function PrintedExport({ p, name, printed, error, busy }) {
  const filename = safeFilename(name);
  const laserLevels = panels(p).filter((q) => q.level && !q.printedLevel);
  const stl = (data, id) => download(printedSTL(data), `${filename}-${id}.stl`, "model/stl");
  if (p.printedPanels)
    return (
      <section className="material-export">
        <h2>{t("Printed panels + slide-in corners")}</h2>
        <p>
          {t(
            "Print each panel flat with its bosses facing up. Install the inserts before assembling the dividers and sliding the walls into the corner grooves. Secure the base and lid with screws.",
          )}
        </p>
        <p className="hint">
          {t(
            "Printed wall thickness matches the corner grooves; base/lid thickness is independent. Groove clearance defaults to 0.2 mm when this mode is first selected; adjust it in Assembly & fit after a fit test. Tabs and divider joints are retained. Download the corner below and print four copies. SVG engraving is not included in STLs.",
          )}
        </p>
        {busy && <p role="status">{t("Generating printed panels…")}</p>}
        {error && (
          <div className="errors" role="alert">
            <p>{t(error)}</p>
          </div>
        )}
        <div className="downloads">
          {printed?.panels ? (
            Object.entries(printed.panels).map(([id, data]) => (
              <DownloadCard
                key={id}
                title={partName(id, data.name)}
                detail={t("STL · flat on the print bed")}
                disabled={busy}
                onClick={() => stl(data, id)}
              />
            ))
          ) : (
            <p className="hint">{t("Panel downloads available after generation")}</p>
          )}
        </div>
        {laserLevels.length > 0 && (
          <>
            <h3>{t("Laser-cut level plates")}</h3>
            <div className="downloads">
              {laserLevels.map((q) => (
                <DownloadCard
                  key={q.id}
                  icon={Layers}
                  title={q.name}
                  detail={`${t("SVG · laser-cut plate")} · ${p.thickness} mm`}
                  disabled={!printed || busy || !!error}
                  onClick={() =>
                    download(svg(p, q.id), filename + "-" + q.id + ".svg", "image/svg+xml")
                  }
                />
              ))}
            </div>
          </>
        )}
      </section>
    );
  return (
    <section className="material-export" aria-labelledby="printed-heading">
      <h2 id="printed-heading">
        {t(p.mixedWalls ? "Fused body + removable walls" : "Fully printed case")}
      </h2>
      <p>
        {t("One fused body with integrated ")}
        {t(p.mixedWalls ? "uncut walls" : "walls")}
        {t(", corners and dividers")}
        {t(p.lid ? ", plus a separate screw-on lid" : "; lid is disabled")}
        {t(". No laser cutter is required.")}
      </p>
      {p.mixedWalls && (
        <>
          <p className="hint">
            {t("Removable walls: ")}
            {t(removableWalls(p).join(", ") || "none — no side-wall cutouts")}
            {t(
              ". Walls with through-cutouts or insert patterns automatically become separate parts; engraving alone does not detach a wall. Base and dividers stay fused.",
            )}
          </p>
          <p className="hint">
            {t(
              "Print removable walls flat and install their inserts first. Slide them down into the body’s top-entry corner grooves, then secure the lid to retain them. Groove clearance is adjustable in Assembly & fit (0.2 mm by default). Without a lid, the walls are not retained vertically. Check that components and bosses can pass the dividers during insertion.",
            )}
          </p>
        </>
      )}
      <p className="hint">
        {t(
          "Panel thickness sets the base and lid thickness. Straight walls use the printed wall thickness; the corner posts remain thicker for screw support. Cutouts stay at their configured positions; laser kerf, assembly tabs and slots are omitted. Mounting patterns can have tapered insert bosses configured in Components. SVG engraving objects are not included in these STLs.",
        )}
      </p>
      <p className="hint">
        {t(
          "Print the body base-down and the lid flat. Check bridges and supports around side cutouts in your slicer. Lid holes match your selected screws; top corner pockets follow the insert setting. Without an insert preset, pockets use the original bore diameter.",
        )}
      </p>
      {busy && <p role="status">{t("Generating the printed solids…")}</p>}
      {error && (
        <div className="errors" role="alert">
          <p>{t(error)}</p>
        </div>
      )}
      <div className="downloads">
        <DownloadCard
          title={t("Download case body")}
          detail={t("STL · one connected solid · base on Z = 0")}
          disabled={!printed || busy}
          onClick={() => stl(printed.body, "body")}
        />
        {p.lid && (
          <DownloadCard
            title={t("Download lid")}
            detail={t("STL · separate part · flat on Z = 0")}
            disabled={!printed?.lid || busy}
            onClick={() => stl(printed.lid, "lid")}
          />
        )}
        {Object.entries(printed?.panels || {}).map(([id, data]) => (
          <DownloadCard
            key={id}
            title={partName(id, data.name)}
            detail={t("STL · slide-in panel · print flat")}
            disabled={busy}
            onClick={() => stl(data, id)}
          />
        ))}
      </div>
    </section>
  );
}

const area = (value) => (value / 1e6).toFixed(4);
export function MaterialExport({ p, disabled, material, setMaterial }) {
  const layout = useMemo(() => materialLayout(p, material), [p, material]);
  const update = (key, value) => setMaterial((m) => ({ ...m, [key]: value }));
  return (
    <section className="material-export" aria-labelledby="material-heading">
      <h2 id="material-heading">{t("Material & SVG sheets")}</h2>
      <div className="material-controls">
        <SelectField
          label={t("Sheet size")}
          value={material.size}
          onChange={(value) => {
            const size = value,
              dimensions = sheetSizes[size];
            setMaterial((m) => ({
              ...m,
              size,
              ...(dimensions ? { width: dimensions[0], height: dimensions[1] } : {}),
            }));
          }}
        >
          {Object.entries(sheetSizes).map(([name, [w, h]]) => (
            <option key={name} value={name}>
              {name} · {w} × {h} mm
            </option>
          ))}
          <option value="custom">{t("Custom")}</option>
        </SelectField>
        {material.size === "custom" &&
          [
            ["width", "Sheet width"],
            ["height", "Sheet height"],
          ].map(([key, label]) => (
            <MeasureField
              key={key}
              label={label}
              min="1"
              step="1"
              value={material[key]}
              onValueChange={(value) => update(key, value)}
            />
          ))}
        <MeasureField
          label="Edge margin"
          min="0"
          step="0.5"
          value={material.margin}
          onValueChange={(value) => update("margin", value)}
        />
        <Toggle checked={material.rotate} onChange={(checked) => update("rotate", checked)}>
          {t(" Allow 90° rotation")}
        </Toggle>
      </div>
      <p className="hint">
        {t("Parts use ")}
        {p.gap}
        {t(
          " mm spacing (adjust in Review & export), with kerf included. Disable rotation for directional material. Sheets are separated by thickness.",
        )}
      </p>
      {layout.errors.length > 0 ? (
        <div className="errors" role="alert">
          {layout.errors.map((error) => (
            <p key={error}>{t(error)}</p>
          ))}
          <p>
            {t(
              "Choose a larger sheet or reduce the case dimensions. Sheet exports are disabled until every part fits.",
            )}
          </p>
        </div>
      ) : (
        <>
          <p className="material-total">
            <strong>
              {layout.sheetCount}
              {t(" sheets needed · ")}
              {area(layout.stockArea)}
              {t(" m² of stock")}
            </strong>
          </p>
          {layout.groups.map((group) => (
            <p key={group.thickness}>
              {group.thickness}
              {t(" mm material: ")}
              {group.sheets.length} × {material.width} × {material.height}
              {t(" mm = ")}
              {area(group.stockArea)}
              {t(" m². Part bounding area: ")}
              {area(group.boundsArea)}
              {t(" m² (")}
              {group.utilization.toFixed(1)}
              {t("% of stock).")}
            </p>
          ))}
        </>
      )}
      <p className="hint">
        {t(
          "Estimate from rectangular packing, not a guaranteed minimum. Bounding area includes kerf and excludes spacing; holes and chamfers are not subtracted. Stock area includes margins and unused material.",
        )}
      </p>
      <div className="material-sheets">
        {layout.groups.flatMap((group) =>
          group.sheets.map((sheet, index) => (
            <div className="material-sheet" key={`${group.thickness}-${index}`}>
              <svg
                role="img"
                aria-label={t(`${group.thickness} mm material, sheet ${index + 1}`)}
                viewBox={`0 0 ${material.width} ${material.height}`}
              >
                <rect width={material.width} height={material.height} fill="white" />
                <rect
                  x={material.margin}
                  y={material.margin}
                  width={material.width - 2 * material.margin}
                  height={material.height - 2 * material.margin}
                  fill="none"
                  stroke="#aaa"
                  strokeWidth="0.5"
                  strokeDasharray="3 3"
                />
                <g
                  fill="var(--panel-fill)"
                  stroke="var(--panel-stroke)"
                  strokeWidth="0.3"
                  dangerouslySetInnerHTML={{ __html: sheetMarkup(p, sheet) }}
                />
                <g
                  fill="none"
                  stroke="#0000ff"
                  strokeWidth="0.3"
                  dangerouslySetInnerHTML={{ __html: sheetMarkup(p, sheet, true) }}
                />
              </svg>
              <span>
                {group.thickness}
                {t(" mm · Sheet ")}
                {index + 1} · {sheet.parts.length}
                {t(" parts")}
              </span>
              <Button
                icon={Download}
                iconSize={16}
                disabled={disabled || !!layout.errors.length}
                onClick={() =>
                  download(
                    sheetSVG(p, material, sheet),
                    `case-${group.thickness}mm-sheet-${index + 1}.svg`,
                    "image/svg+xml",
                  )
                }
              >
                {t(" Download SVG")}
              </Button>
            </div>
          )),
        )}
      </div>
    </section>
  );
}
