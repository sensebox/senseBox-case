import { useEffect, useState } from "react";
import { t } from "../i18n.js";
import { defaults } from "../model/geometry.js";
import { defaultMaterial } from "../model/material.js";
import {
  deleteProject,
  hasDraftChanges,
  latestProject,
  newProjectId,
  restoreProject,
  saveProject,
} from "./projectStorage.js";
import { useUndoable } from "./useUndoable.js";

const UNTITLED = "Untitled case";

function restoreFromBrowser() {
  try {
    return restoreProject(window.localStorage);
  } catch {
    return {
      library: null,
      project: null,
      error: "Browser storage is unavailable. Download your project to keep a copy.",
    };
  }
}

/**
 * Owns the working design and its browser-stored project library: autosave,
 * versions, opening, deleting and restoring. `onSwitch(message)` runs whenever
 * a different project becomes active so the UI can reset its view state.
 */
export function useProjectLibrary({ onSwitch, notify }) {
  const [restored] = useState(restoreFromBrowser);
  const [library, setLibrary] = useState(
    () => restored.library || { projects: [], activeId: null },
  );
  const [projectId, setProjectId] = useState(() => restored.library?.activeId || newProjectId());
  const [name, setName] = useState(restored.project?.name || UNTITLED);
  // The design keeps an undo history; switching projects starts a fresh one.
  const designHistory = useUndoable(restored.project?.design || defaults);
  const design = designHistory.value,
    setDesign = designHistory.set;
  const [material, setMaterial] = useState(restored.project?.material || defaultMaterial);
  const [revision, setRevision] = useState(0);
  const [storageError, setStorageError] = useState(restored.error);

  // Run a storage action, translating any failure into a visible message.
  function attempt(action, failureMessage) {
    try {
      const result = action();
      setStorageError("");
      return result ?? true;
    } catch {
      setStorageError(failureMessage);
      return false;
    }
  }
  const store = (id, project, options) =>
    saveProject(window.localStorage, id, project.name, project.design, project.material, options);
  const current = () => ({ name, design, material });

  useEffect(() => {
    // Do not overwrite unreadable browser projects with the untouched fallback design.
    const untouched =
      design === defaults && material === defaultMaterial && name === UNTITLED && revision === 0;
    if (restored.error && untouched) return;
    attempt(
      () => setLibrary(store(projectId, current())),
      "Autosave failed: browser storage may be unavailable or full, or project settings are invalid. Download your project to keep a copy.",
    );
  }, [name, design, material, revision, projectId]);

  const keepCurrent = () =>
    attempt(
      () => setLibrary(store(projectId, current())),
      "Could not save the current project. Download it before switching projects, then free browser storage or correct invalid settings.",
    );

  function activate(id, project, message) {
    setProjectId(id);
    setName(project.name);
    designHistory.reset(project.design);
    setMaterial(project.material);
    setRevision((v) => v + 1);
    onSwitch?.();
    notify?.(message);
  }

  function newProject({ skipSave = false } = {}) {
    if (!skipSave && !keepCurrent()) return;
    activate(
      newProjectId(),
      { name: UNTITLED, design: { ...defaults }, material: { ...defaultMaterial } },
      "New project started.",
    );
  }

  function openProject(project, id = newProjectId(), { skipSave = false } = {}) {
    if (!skipSave && !keepCurrent()) return;
    activate(id, project, `Opened ${project.name}.`);
  }

  function removeProject(id) {
    attempt(() => {
      const next = deleteProject(window.localStorage, id);
      setLibrary(next);
      if (id !== projectId) return;
      const entry = next.projects.find((p) => p.id === next.activeId);
      if (entry) openProject(latestProject(entry), entry.id, { skipSave: true });
      else newProject({ skipSave: true });
    }, "Could not delete the project. Browser storage is unavailable.");
  }

  function saveVersion() {
    attempt(() => {
      const next = store(projectId, current(), { createVersion: true });
      setLibrary(next);
      notify?.(`Saved version ${next.projects.find((e) => e.id === projectId).versions.length}.`);
    }, "Could not save this version. Check project settings and browser storage. Download your project to keep a copy.");
  }

  function restoreVersion(entry, version) {
    if (!keepCurrent()) return;
    const replaceDraft = t(
      "Replace the working draft with this version? Save a version first if you want to keep these draft changes.",
    );
    if (hasDraftChanges(entry) && !window.confirm(replaceDraft)) return;
    attempt(() => {
      setLibrary(store(entry.id, version.project));
      openProject(version.project, entry.id, { skipSave: true });
      notify?.(
        `Restored version ${version.number} to the working draft. Use Save version to create a new version.`,
      );
    }, "Could not restore this version. Browser storage is unavailable or full.");
  }

  return {
    projects: library.projects,
    projectId,
    name,
    setName,
    design,
    setDesign,
    undo: designHistory.undo,
    redo: designHistory.redo,
    canUndo: designHistory.canUndo,
    canRedo: designHistory.canRedo,
    material,
    setMaterial,
    revision,
    storageError,
    newProject,
    openProject,
    selectProject: (entry) => openProject(latestProject(entry), entry.id),
    removeProject,
    saveVersion,
    restoreVersion,
  };
}
