import { holders } from "./mcuHolder";
import { t } from "./i18n";
import React, { useState } from "react";
import { Download } from "lucide-react";
import { printBundle } from "./printBundle";
import { download } from "./geometry";
export default function BundleExport({ p, name, material, printed, disabled }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      const archive = await printBundle({ p, name, material, printed });
      download(
        archive,
        (name
          .trim()
          .replace(/[^\p{L}\p{N}._ -]/gu, "_")
          .slice(0, 100) || "case") + "-print.zip",
        "application/zip",
      );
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
            p.laserOnly && !holders(p).length
              ? "This design has no printed parts. The ZIP contains your editable project file."
              : "All printed parts, including four corners where needed, plus your editable project file.",
          )}
        </p>
      </div>
      <button type="button" className="primary-button" disabled={disabled || busy} onClick={save}>
        <Download size={18} />
        {t(busy ? "Preparing ZIP…" : "Download printed parts + project (.zip)")}
      </button>
      {error && (
        <p className="project-error" role="alert">
          {t(error)}
        </p>
      )}
    </section>
  );
}
