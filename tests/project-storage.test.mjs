import test from "node:test";
import assert from "node:assert/strict";
import {
  restoreProject,
  saveProject,
  deleteProject,
  storageKey,
  libraryKey,
  latestProject,
} from "../src/project/projectStorage.js";
import { serializeProject } from "../src/project/project.js";
import { defaults } from "../src/model/geometry.js";
import { defaultMaterial } from "../src/model/material.js";
function memory() {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}
const save = (s, id, width = defaults.width) =>
  saveProject(s, id, "Same name", { ...defaults, width }, defaultMaterial);
test("separate identities preserve projects with identical names and restore the active project", () => {
  const s = memory();
  assert.equal(restoreProject(s).project, null);
  save(s, "a", 234);
  save(s, "b", 345);
  const restored = restoreProject(s);
  assert.equal(restored.error, "");
  assert.equal(restored.library.projects.length, 2);
  assert.equal(restored.library.activeId, "b");
  assert.equal(restored.project.design.width, 345);
  assert.equal(latestProject(restored.library.projects[0]).design.width, 234);
  save(s, "a", 234);
  assert.equal(restoreProject(s).library.activeId, "a");
  assert.equal(restoreProject(s).library.projects[0].versions.length, 0);
});
test("autosave updates only the draft; manual checkpoints are immutable and restore does not create versions", () => {
  const s = memory();
  save(s, "a", 234);
  save(s, "a", 345);
  assert.equal(restoreProject(s).library.projects[0].versions.length, 0);
  saveProject(s, "a", "First", { ...defaults, width: 345 }, defaultMaterial, {
    createVersion: true,
  });
  const design = {
    ...defaults,
    width: 456,
    baseFront: 20,
    baseProfiles: { front: [0, 0.5, 1, 0.5, 0] },
  };
  saveProject(s, "a", "Renamed", design, { ...defaultMaterial, margin: 15 });
  let entry = restoreProject(s).library.projects[0];
  assert.equal(entry.versions.length, 1);
  assert.equal(entry.versions[0].project.design.width, 345);
  assert.deepEqual(latestProject(entry).design.baseProfiles, design.baseProfiles);
  assert.equal(latestProject(entry).material.margin, 15);
  saveProject(
    s,
    "a",
    "Renamed",
    design,
    { ...defaultMaterial, margin: 15 },
    { createVersion: true },
  );
  entry = restoreProject(s).library.projects[0];
  const old = entry.versions[0].project;
  saveProject(s, "a", old.name, old.design, old.material);
  entry = restoreProject(s).library.projects[0];
  assert.equal(entry.versions.length, 2);
  assert.equal(latestProject(entry).design.width, 345);
  assert.equal(entry.versions[1].project.design.width, 456);
  saveProject(s, "a", old.name, old.design, old.material, { createVersion: true });
  entry = restoreProject(s).library.projects[0];
  assert.deepEqual(
    entry.versions.map((v) => v.number),
    [1, 2, 3],
  );
  assert(entry.versions.every((v) => Number.isFinite(Date.parse(v.savedAt))));
  saveProject(s, "a", old.name, old.design, old.material);
  assert.equal(restoreProject(s).library.projects[0].versions.length, 3);
});
test("existing automatic history becomes a working draft without losing any versions", () => {
  const s = memory(),
    project = JSON.parse(serializeProject("Existing", defaults, defaultMaterial));
  const versions = [1, 2].map((number) => ({ number, savedAt: new Date().toISOString(), project }));
  s.setItem(
    libraryKey,
    JSON.stringify({ version: 1, activeId: "old", projects: [{ id: "old", versions }] }),
  );
  const restored = restoreProject(s);
  assert.equal(restored.error, "");
  assert.equal(restored.project.name, "Existing");
  save(s, "old", 345);
  const entry = restoreProject(s).library.projects[0];
  assert.equal(entry.versions.length, 2);
  assert.equal(entry.versions[0].project.name, "Existing");
  assert.equal(entry.draft.design.width, 345);
});
test("deletion removes only the selected project and history, selecting a surviving project", () => {
  const s = memory();
  saveProject(s, "a", "First", defaults, defaultMaterial, { createVersion: true });
  save(s, "a", 250);
  save(s, "b");
  let library = deleteProject(s, "a");
  assert.deepEqual(
    library.projects.map((p) => p.id),
    ["b"],
  );
  assert.equal(library.activeId, "b");
  save(s, "c");
  library = deleteProject(s, "c");
  assert.equal(library.activeId, "b");
  library = deleteProject(s, "b");
  assert.deepEqual(library.projects, []);
  assert.equal(restoreProject(s).project, null);
});
test("legacy autosave migrates once without deleting its original backup or resurrecting deleted projects", () => {
  const s = memory(),
    legacy = serializeProject("Legacy", { ...defaults, width: 234 }, defaultMaterial);
  s.setItem(storageKey, legacy);
  const first = restoreProject(s);
  assert.equal(first.error, "");
  assert.equal(first.project.name, "Legacy");
  assert.equal(first.library.projects.length, 1);
  assert.equal(s.getItem(storageKey), legacy);
  assert.equal(restoreProject(s).library.activeId, first.library.activeId);
  deleteProject(s, first.library.activeId);
  assert.equal(restoreProject(s).project, null);
});
test("corrupt or unavailable storage is reported and never overwritten", () => {
  const s = memory();
  s.setItem(libraryKey, "invalid");
  assert(restoreProject(s).error);
  assert.throws(() => save(s, "a"));
  assert.throws(() => deleteProject(s, "a"));
  assert.equal(s.getItem(libraryKey), "invalid");
  const unavailable = {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  };
  assert(restoreProject(unavailable).error);
  assert.throws(() => save(unavailable, "a"));
});
test("quota failures leave the last successful projects and versions intact", () => {
  const s = memory();
  save(s, "a", 234);
  const original = s.getItem(libraryKey);
  s.setItem = () => {
    throw Error("QuotaExceededError");
  };
  assert.throws(() => save(s, "a", 456));
  assert.throws(() =>
    saveProject(s, "a", "Version", defaults, defaultMaterial, { createVersion: true }),
  );
  assert.throws(() => deleteProject(s, "a"));
  assert.equal(s.getItem(libraryKey), original);
  assert.equal(restoreProject(s).project.design.width, 234);
});
test("invalid edits cannot poison a previously readable library", () => {
  const s = memory();
  save(s, "a", 234);
  const previous = s.getItem(libraryKey);
  assert.throws(() => save(s, "a", 0));
  assert.equal(s.getItem(libraryKey), previous);
  assert.equal(restoreProject(s).error, "");
  assert.equal(restoreProject(s).project.design.width, 234);
});
