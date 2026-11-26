import React from "react";
import { t } from "./i18n";
import { inserts } from "./inserts";
import { metricScrews } from "./threads";

/** `<option>`s for heat-set inserts followed by printed metric threads. */
export default function InsertOptions({ showSize = false }) {
  return (
    <>
      {inserts.map((insert) => (
        <option key={insert.id} value={insert.id}>
          {showSize ? `${t(insert.name)} · Ø ${insert.d3} × ${insert.length} mm` : t(insert.name)}
        </option>
      ))}
      {metricScrews.map((s) => (
        <option key={s.id} value={"thread:" + s.id}>
          {t("Printed thread · ")}
          {s.name} × {s.pitch}
        </option>
      ))}
    </>
  );
}
