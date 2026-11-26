import { t } from "./i18n";
import { removableWalls } from "./mixedWalls";
import React from "react";
import { download, panels, svg } from "./geometry";
import { printedSTL } from "./printedCase";
export default function PrintedExport({ p, name, printed, error, busy }) {
  const filename = (name.trim() || "case").replace(/[^\p{L}\p{N}._ -]/gu, "_");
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
              <button
                key={id}
                disabled={busy}
                onClick={() =>
                  download(printedSTL(data), filename + "-" + id + ".stl", "model/stl")
                }
              >
                <div>
                  <strong>
                    {t("Download ")}
                    {id.startsWith("level-") ? data.name : t(data.name)}
                  </strong>
                  <span>{t("STL · flat on the print bed")}</span>
                </div>
              </button>
            ))
          ) : (
            <button disabled>{t("Panel downloads available after generation")}</button>
          )}
        </div>
        {panels(p).some((q) => q.level && !q.printedLevel) && (
          <>
            <h3>{t("Laser-cut level plates")}</h3>
            <div className="downloads">
              {panels(p)
                .filter((q) => q.level && !q.printedLevel)
                .map((q) => (
                  <button
                    key={q.id}
                    disabled={!printed || busy || !!error}
                    onClick={() =>
                      download(svg(p, q.id), filename + "-" + q.id + ".svg", "image/svg+xml")
                    }
                  >
                    <div>
                      <strong>{q.name}</strong>
                      <span>
                        {t("SVG · laser-cut plate")} · {p.thickness} mm
                      </span>
                    </div>
                  </button>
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
        <button
          disabled={!printed || busy}
          onClick={() => download(printedSTL(printed.body), filename + "-body.stl", "model/stl")}
        >
          <div>
            <strong>{t("Download case body")}</strong>
            <span>{t("STL · one connected solid · base on Z = 0")}</span>
          </div>
        </button>
        {p.lid && (
          <button
            disabled={!printed?.lid || busy}
            onClick={() => download(printedSTL(printed.lid), filename + "-lid.stl", "model/stl")}
          >
            <div>
              <strong>{t("Download lid")}</strong>
              <span>{t("STL · separate part · flat on Z = 0")}</span>
            </div>
          </button>
        )}
        {Object.entries(printed?.panels || {}).map(([id, data]) => (
          <button
            key={id}
            disabled={busy}
            onClick={() => download(printedSTL(data), filename + "-" + id + ".stl", "model/stl")}
          >
            <div>
              <strong>
                {t("Download ")}
                {id.startsWith("level-") ? data.name : t(data.name)}
              </strong>
              <span>{t("STL · slide-in panel · print flat")}</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
