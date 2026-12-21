import { parseProject, serializeProject } from "./project.js";

export const storageKey = "sensebox-case.current-project.v1";
export const libraryKey = "sensebox-case.projects.v1";
export const newProjectId = () => globalThis.crypto.randomUUID();
export const latestProject = (entry) => entry.draft ?? entry.versions.at(-1)?.project;
export const hasDraftChanges = (entry) =>
  JSON.stringify(latestProject(entry)) !== JSON.stringify(entry.versions.at(-1)?.project);
const emptyLibrary = () => ({ version: 1, activeId: null, projects: [] });
export function readLibrary(storage) {
  const text = storage.getItem(libraryKey);
  if (!text) {
    const legacy = storage.getItem(storageKey);
    if (!legacy) return emptyLibrary();
    const project = parseProject(legacy),
      id = newProjectId();
    const library = {
      version: 1,
      activeId: id,
      projects: [{ id, versions: [{ number: 1, savedAt: new Date().toISOString(), project }] }],
    };
    storage.setItem(libraryKey, JSON.stringify(library));
    return library;
  }
  const library = JSON.parse(text);
  if (library?.version !== 1 || !Array.isArray(library.projects))
    throw new Error("Invalid project library.");
  const ids = new Set();
  for (const entry of library.projects) {
    if (
      typeof entry.id !== "string" ||
      ids.has(entry.id) ||
      !Array.isArray(entry.versions) ||
      (!entry.versions.length && !entry.draft)
    )
      throw new Error("Invalid saved project.");
    ids.add(entry.id);
    entry.versions.forEach((v, index) => {
      if (
        v.number !== index + 1 ||
        typeof v.savedAt !== "string" ||
        !Number.isFinite(Date.parse(v.savedAt))
      )
        throw new Error("Invalid project history.");
      v.project = parseProject(
        JSON.stringify(
          v.project.format ? v.project : { format: "sensebox-case", version: 1, ...v.project },
        ),
      );
    });
    entry.draft = entry.draft
      ? parseProject(JSON.stringify({ format: "sensebox-case", version: 1, ...entry.draft }))
      : entry.versions.at(-1).project;
  }
  if (library.activeId !== null && !ids.has(library.activeId))
    throw new Error("Invalid active project.");
  return library;
}
export function restoreProject(storage) {
  try {
    const library = readLibrary(storage),
      entry = library.projects.find((p) => p.id === library.activeId);
    return { library, project: entry ? latestProject(entry) : null, error: "" };
  } catch {
    return {
      library: emptyLibrary(),
      project: null,
      error:
        "Could not restore browser projects. Storage may be unavailable, full, or unreadable. Download your current project to keep a copy.",
    };
  }
}
// Write the library atomically: a failed write leaves all saved projects and versions intact.
export function saveProject(storage, id, name, design, material, { createVersion = false } = {}) {
  const library = readLibrary(storage),
    project = parseProject(serializeProject(name, design, material));
  let entry = library.projects.find((p) => p.id === id);
  if (!entry) {
    entry = { id, versions: [] };
    library.projects.push(entry);
  }
  entry.draft = project;
  if (createVersion)
    entry.versions.push({
      number: entry.versions.length + 1,
      savedAt: new Date().toISOString(),
      project,
    });
  library.activeId = id;
  storage.setItem(libraryKey, JSON.stringify(library));
  return library;
}
export function deleteProject(storage, id) {
  const library = readLibrary(storage);
  library.projects = library.projects.filter((p) => p.id !== id);
  if (library.activeId === id) library.activeId = library.projects.at(-1)?.id ?? null;
  storage.setItem(libraryKey, JSON.stringify(library));
  return library;
}
