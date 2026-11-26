import React from "react";
import { t } from "./i18n";
import { caseDimensions } from "./caseDimensions";

const format = (d) =>
  ["width", "depth", "height"].map((axis) => Number(d[axis].toFixed(2))).join(" × ");

/** Outer and inner W × D × H, highlighting the reference being edited. */
export default function CaseDimensionSummary({ p, mode = "outer" }) {
  const dimensions = caseDimensions(p);
  return (
    <dl
      className="case-dimension-summary"
      aria-label={t("Case dimensions")}
      title={t(
        "Interior measured between wall faces; corners and fittings reduce usable space locally.",
      )}
    >
      {["outer", "inner"].map((type) => (
        <div key={type} className={mode === type ? "is-editing" : ""}>
          <dt>
            {t(type === "outer" ? "Outer dimensions" : "Inner dimensions")}{" "}
            <small>{t("W × D × H")}</small>
          </dt>
          <dd>
            {format(dimensions[type])} <small>mm</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}
