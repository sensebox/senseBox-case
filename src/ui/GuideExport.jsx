import { useEffect, useRef, useState } from "react";
import { BookOpen, Download, FileArchive, Loader2, Printer, RotateCcw } from "lucide-react";
import { getLanguage, t } from "../i18n.js";
import { Button } from "./controls.jsx";
import { colorPresets, colorRoles, guideColors } from "../guide/colors.js";
import { download, safeFilename } from "../project/project.js";

const REFRESH_MS = 350;

/** Material colours and the illustrated assembly guide, with a live preview. */
export function GuideExport({ p, name, material, setMaterial, mesh, printed, disabled }) {
  const [open, setOpen] = useState(false),
    [guide, setGuide] = useState(null),
    [packing, setPacking] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const frame = useRef(null);
  const language = getLanguage(),
    colors = guideColors(material);

  // While the preview is open it follows the design, the colours and the language.
  useEffect(() => {
    if (!open || disabled) return;
    const job = new AbortController();
    setBusy(true);
    setError("");
    const timer = setTimeout(async () => {
      try {
        // three.js is large; load the guide renderer only when it is needed.
        const { createGuide } = await import("../guide/createGuide.js");
        const result = await createGuide({ p, name, material, mesh, printed, signal: job.signal });
        if (!job.signal.aborted) setGuide(result);
      } catch (e) {
        if (!job.signal.aborted)
          setError(e.message || "Could not create the assembly guide. Please try again.");
      } finally {
        if (!job.signal.aborted) setBusy(false);
      }
    }, REFRESH_MS);
    return () => {
      clearTimeout(timer);
      job.abort();
    };
  }, [open, disabled, p, name, material?.colors, mesh, printed, language]);

  const setColor = (role, color) =>
    setMaterial((m) => ({ ...m, colors: { ...m.colors, [role]: color } }));
  async function saveMarkdown() {
    setPacking(true);
    try {
      const { markdownArchive } = await import("../guide/markdown.js");
      const folder = safeFilename(name) + "-assembly-guide";
      download(await markdownArchive(guide.data, folder), folder + ".zip", "application/zip");
    } catch (e) {
      setError(e.message || "Could not create the ZIP file. Please try again.");
    } finally {
      setPacking(false);
    }
  }
  const ready = open && guide && !busy && !error && !disabled;

  return (
    <section className="material-export guide-export" aria-labelledby="guide-heading">
      <h2 id="guide-heading">{t("Assembly guide")}</h2>
      <p>
        {t(
          "Illustrated step-by-step instructions for this case, with a list of parts, fasteners and tools. Choose the colours of your materials for the pictures.",
        )}
      </p>
      <div className="guide-colors">
        {colorRoles(p).map(([role, label]) => (
          <div className="guide-color" key={role} role="group" aria-label={t(label)}>
            <label>
              <input
                type="color"
                value={colors[role]}
                onChange={(e) => setColor(role, e.target.value)}
              />
              {t(label)}
            </label>
            <div className="guide-swatches">
              {colorPresets.map(([color, preset]) => (
                <button
                  key={color}
                  type="button"
                  style={{ background: color }}
                  title={t(preset)}
                  aria-label={`${t(label)}: ${t(preset)}`}
                  aria-pressed={colors[role].toLowerCase() === color}
                  onClick={() => setColor(role, color)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="guide-actions">
        {!open ? (
          <Button
            icon={BookOpen}
            iconSize={18}
            className="primary-button"
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            {t("Create assembly guide")}
          </Button>
        ) : (
          <>
            <Button
              icon={Printer}
              iconSize={18}
              className="primary-button"
              disabled={!ready}
              onClick={() => {
                frame.current.contentWindow.focus();
                frame.current.contentWindow.print();
              }}
            >
              {t("Print or save as PDF")}
            </Button>
            <Button
              icon={Download}
              iconSize={18}
              disabled={!ready}
              onClick={() =>
                download(guide.html, safeFilename(name) + "-assembly-guide.html", "text/html")
              }
            >
              {t("Download guide (.html)")}
            </Button>
            <Button
              icon={FileArchive}
              iconSize={18}
              disabled={!ready || packing}
              onClick={saveMarkdown}
            >
              {t(packing ? "Preparing ZIP…" : "Download Markdown + images (.zip)")}
            </Button>
          </>
        )}
        {!!material?.colors && (
          <Button icon={RotateCcw} onClick={() => setMaterial(({ colors: _, ...rest }) => rest)}>
            {t("Reset colours")}
          </Button>
        )}
        {open && busy && !disabled && (
          <span className="guide-status" role="status">
            <Loader2 size={16} className="spin" />
            {t("Drawing the assembly steps…")}
          </span>
        )}
      </div>
      {open && error && (
        <div className="errors" role="alert">
          <p>{t(error)}</p>
        </div>
      )}
      {open && guide && !disabled && (
        <iframe
          ref={frame}
          className={busy ? "guide-preview is-busy" : "guide-preview"}
          title={t("Preview of the assembly guide")}
          srcDoc={guide.html}
        />
      )}
    </section>
  );
}
