import React, { useRef } from "react";
import { FileUp, PenTool } from "lucide-react";
import { t } from "./i18n";
import { catalog, extras, outlets } from "./cutouts";
import { holderDefinition } from "./mcuHolder";
import { enclosureTypes, magnetLabel } from "./enclosures";

export const COMPONENT_MIME = "application/x-case-component";
export const MODEL_MIME = "application/x-case-model";

// dragover events cannot read drag data, so the component being dragged is
// also kept here for drop previews.
export const activeDrag = { current: null };

/** Drag handlers that carry a component type (and optional 3D model id). */
export function dragSource(type, model) {
  return {
    draggable: true,
    onDragStart(e) {
      e.dataTransfer.setData(COMPONENT_MIME, type);
      if (model) e.dataTransfer.setData(MODEL_MIME, model);
      e.dataTransfer.effectAllowed = "copy";
      activeDrag.current = { type, model };
    },
    onDragEnd() {
      activeDrag.current = null;
    },
  };
}

// Library sections, in the order a typical build needs them.
const groups = [
  {
    title: "Boards & sensors",
    items: catalog.patterns.map((d) => ({ ...d, detail: `${d.paths.length} holes` })),
  },
  { title: "Holders", items: [{ ...holderDefinition, detail: "Base only", baseOnly: true }] },
  {
    title: "Enclosures",
    items: enclosureTypes.map((e) => ({ ...e, detail: magnetLabel(e), outerOnly: true })),
  },
  { title: "Cable openings", items: outlets },
  { title: "Ventilation & mounting", items: extras.filter((d) => !d.engrave) },
  { title: "Engraving", items: extras.filter((d) => d.engrave) },
];

/** Palette of placeable components; click to add at the panel centre or drag onto the panel. */
export default function ComponentLibrary({
  panel,
  onAdd,
  onDraw,
  onImport,
  importError,
  skip = [],
  intro = "Click or drag a component onto the panel.",
}) {
  const file = useRef(null);
  return (
    <nav className="component-library" aria-label={t("Component library")}>
      {intro && <p className="library-intro">{t(intro)}</p>}
      {groups
        .filter((group) => !skip.includes(group.title))
        .map((group) => (
          <section key={group.title}>
            <h3>{t(group.title)}</h3>
            <div className="library-items">
              {group.items.map((d) => {
                const disabled =
                  panel &&
                  ((d.baseOnly && panel.id !== "base") ||
                    (d.outerOnly && (panel.axis || panel.level)));
                return (
                  <button
                    key={d.id}
                    type="button"
                    data-preset={d.id}
                    disabled={disabled}
                    {...(disabled ? {} : dragSource(d.id))}
                    title={
                      disabled
                        ? t(
                            d.baseOnly
                              ? "Select the base panel to add this holder."
                              : "Select an outer panel, the base or the lid.",
                          )
                        : undefined
                    }
                    onClick={() => onAdd(d.id)}
                  >
                    <span>{t(d.name)}</span>
                    {d.detail && <small>{t(d.detail)}</small>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      {onDraw && (
        <section>
          <h3>{t("Your own cutout")}</h3>
          <div className="library-items">
            <button type="button" className="library-tool" onClick={onDraw}>
              <PenTool size={15} />
              <span>{t("Draw custom cutout")}</span>
            </button>
            <button type="button" className="library-tool" onClick={() => file.current.click()}>
              <FileUp size={15} />
              <span>{t("Import SVG cutout")}</span>
            </button>
          </div>
          <input
            ref={file}
            type="file"
            accept=".svg,image/svg+xml"
            hidden
            onChange={(e) => {
              const selected = e.target.files[0];
              e.target.value = "";
              if (selected) onImport(selected);
            }}
          />
          {importError && (
            <p className="callout" role="alert">
              {t(importError)}
            </p>
          )}
          <p className="hint">
            {t(
              "SVG import accepts closed paths, circles, ellipses, rectangles and polygons. Text, open strokes and nested islands must be converted first.",
            )}
          </p>
        </section>
      )}
    </nav>
  );
}
