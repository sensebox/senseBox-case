import { t, formatDate } from "./i18n";
import React, { useId, useRef, useState } from "react";
import {
  Download,
  FilePlus,
  FolderOpen,
  Library,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  X,
} from "lucide-react";
import { download } from "./download";
import { parseProject, serializeProject, projectFilename } from "./project";
import { latestProject, hasDraftChanges } from "./projectStorage";

function downloadProject({ name, design, material }, filename = projectFilename(name)) {
  download(serializeProject(name, design, material), filename, "application/json");
}

export default function ProjectControls({
  name,
  setName,
  p,
  material,
  onOpen,
  onNew,
  onReset,
  storageError,
  projects,
  activeId,
  onSelect,
  onDelete,
  onRestore,
  onSaveVersion,
  onUndo,
  onRedo,
}) {
  const libraryId = useId(),
    menuId = useId();
  const input = useRef(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const hide = (id) => document.getElementById(id)?.hidePopover?.();
  async function open(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("Project file is too large (maximum 2 MB).");
      onOpen(parseProject(await file.text()));
    } catch (err) {
      setError(err.message || "Could not open this project.");
    } finally {
      setBusy(false);
    }
  }
  const mod = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || "") ? "⌘" : t("Ctrl");
  const undoTitle = `${t("Undo")} (${mod}+Z)`,
    redoTitle = `${t("Redo")} (${mod}+${mod === "⌘" ? "⇧" : t("Shift") + "+"}Z)`;
  const menuItems = [
    [FilePlus, "New project", () => (setError(""), onNew?.())],
    [FolderOpen, busy ? "Opening…" : "Open project", () => input.current.click()],
    [Download, "Download project", () => downloadProject({ name, design: p, material })],
    [
      RotateCcw,
      "Reset design",
      () => window.confirm(t("Reset all settings of this design to the defaults?")) && onReset?.(),
    ],
  ];
  return (
    <section className="project-controls" aria-label={t("Project")}>
      <label className="project-name">
        <span>{t("Project name")}</span>
        <input type="text" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="project-toolbar-actions">
        <button
          type="button"
          className="icon-button"
          title={undoTitle}
          aria-label={undoTitle}
          disabled={!onUndo}
          onClick={() => onUndo?.()}
        >
          <Undo2 size={18} />
        </button>
        <button
          type="button"
          className="icon-button"
          title={redoTitle}
          aria-label={redoTitle}
          disabled={!onRedo}
          onClick={() => onRedo?.()}
        >
          <Redo2 size={18} />
        </button>
        <button type="button" title={t("Save version")} onClick={onSaveVersion}>
          <Save size={16} />
          <span>{t("Save version")}</span>
        </button>
        <button type="button" title={t("Projects")} popoverTarget={libraryId}>
          <Library size={16} />
          <span>{t("Projects")}</span>
        </button>
        <button
          type="button"
          className="icon-button"
          title={t("More project actions")}
          aria-label={t("More project actions")}
          popoverTarget={menuId}
          onClick={(e) => {
            // Anchor the popover menu below its button.
            const rect = e.currentTarget.getBoundingClientRect(),
              menu = document.getElementById(menuId);
            menu.style.top = `${rect.bottom + 6}px`;
            menu.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
          }}
        >
          <MoreHorizontal size={18} />
        </button>
      </div>
      <div id={menuId} popover="auto" className="project-menu" role="menu">
        {menuItems.map(([Icon, label, action]) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            disabled={busy && label === "Opening…"}
            onClick={() => {
              hide(menuId);
              action();
            }}
          >
            <Icon size={16} />
            {t(label)}
          </button>
        ))}
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={open} />
      <div
        id={libraryId}
        popover="auto"
        className="project-library-popover"
        aria-label={t("Projects")}
      >
        <div className="project-library-heading">
          <h2>
            {t("Saved projects (")}
            {projects.length}
            {t(")")}
          </h2>
          <button
            type="button"
            className="icon-button"
            popoverTarget={libraryId}
            popoverTargetAction="hide"
            aria-label={t("Dismiss")}
          >
            <X size={18} />
          </button>
        </div>
        <p>
          {t(
            "Your working draft is saved automatically in this browser. Choose Save version to add a checkpoint to version history. New and imported projects are stored separately. Download copies to keep them outside this browser.",
          )}
        </p>
        {projects.map((entry) => (
          <SavedProject
            key={entry.id}
            entry={entry}
            active={entry.id === activeId}
            onSelect={(entry) => {
              onSelect(entry);
              hide(libraryId);
            }}
            onDelete={onDelete}
            onRestore={onRestore}
          />
        ))}
        {!projects.length && <p>{t("No saved projects yet.")}</p>}
      </div>
      {[storageError, error].filter(Boolean).map((message) => (
        <p key={message} className="project-error" role="alert">
          {t(message)}
        </p>
      ))}
    </section>
  );
}

function SavedProject({ entry, active, onSelect, onDelete, onRestore }) {
  const [selected, setSelected] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false);
  const current = latestProject(entry),
    latest = entry.versions.at(-1);
  const version = entry.versions.find((v) => String(v.number) === selected) || latest;
  return (
    <article className="saved-project" aria-label={current.name}>
      <div className="saved-project-heading">
        <strong>{current.name}</strong>
        {active && <span>{t("Current project")}</span>}
        <small>
          {t(
            latest
              ? `Latest saved version: ${latest.number} · ${formatDate(latest.savedAt)}`
              : "No saved versions yet",
          )}
          {hasDraftChanges(entry) && t(" · Draft changes — use Save version to keep a checkpoint")}
        </small>
      </div>
      <div className="project-actions">
        <button type="button" disabled={active} onClick={() => onSelect(entry)}>
          {t("Open")}
        </button>
        <button
          type="button"
          aria-label={t(`Download ${current.name}`)}
          onClick={() => downloadProject(current)}
        >
          {t("Download")}
        </button>
        <button
          type="button"
          aria-label={t(`Delete ${current.name}`)}
          onClick={() => setConfirmDelete(true)}
        >
          {t("Delete")}
        </button>
      </div>
      {confirmDelete && (
        <div
          className="project-delete-confirm"
          role="group"
          aria-label={t("Confirm project deletion")}
        >
          <p>
            {t("Delete “")}
            {current.name}
            {t("” and all ")}
            {entry.versions.length}
            {t(" versions? This cannot be undone.")}
          </p>
          <button type="button" onClick={() => onDelete(entry.id)}>
            {t("Delete permanently")}
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)}>
            {t("Cancel")}
          </button>
        </div>
      )}
      <details className="project-history">
        <summary>
          {t("Version history (")}
          {entry.versions.length}
          {t(")")}
        </summary>
        {version ? (
          <>
            <label>
              {t("Saved version")}
              <select value={version.number} onChange={(e) => setSelected(e.target.value)}>
                {[...entry.versions].reverse().map((v) => (
                  <option key={v.number} value={v.number}>
                    {t("Version ")}
                    {v.number} · {formatDate(v.savedAt)} · {v.project.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={JSON.stringify(current) === JSON.stringify(version.project)}
              onClick={() => {
                onRestore(entry, version);
                setSelected("");
              }}
            >
              {t("Restore version")}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadProject(
                  version.project,
                  projectFilename(`${version.project.name} v${version.number}`),
                )
              }
            >
              {t("Download version")}
            </button>
          </>
        ) : (
          <p>{t("No versions yet. Choose Save version to create your first checkpoint.")}</p>
        )}
        <p>
          {t(
            "Only Save version adds to this history. Restore replaces the working draft; existing versions stay available.",
          )}
        </p>
      </details>
    </article>
  );
}
