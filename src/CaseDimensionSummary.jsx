import React from "react";
import { t } from "./i18n";
import { caseDimensions } from "./caseDimensions";

export default function CaseDimensionSummary({ p, mode = "outer" }) {
  const dimensions = caseDimensions(p);
  return (
    <div className="case-dimension-summary" aria-label={t("Case dimensions")}>
      {["outer", "inner"].map((type) => (
        <div key={type} className={mode === type ? "is-editing" : ""}>
          <span>
            {t(type === "outer" ? "Outer dimensions" : "Inner dimensions")}{" "}
            <small>{t("W × D × H")}</small>
          </span>
          <strong>
            {["width", "depth", "height"]
              .map((axis) => Number(dimensions[type][axis].toFixed(2)))
              .join(" × ")}{" "}
            <small>mm</small>
          </strong>
        </div>
      ))}
      <p>
        {t(
          "Interior measured between wall faces; corners and fittings reduce usable space locally.",
        )}
      </p>
    </div>
  );
}
