import test from "node:test";
import assert from "node:assert/strict";
import de from "../src/locales/de.json" with { type: "json" };
import { t, setLanguage, getLanguage, formatDate } from "../src/i18n.js";
test("language switching preserves numbers, nodes, whitespace and untranslated user text", () => {
  setLanguage("de");
  assert.equal(t("Download"), "Herunterladen");
  assert.equal(t(" Next "), " Weiter ");
  assert.equal(t(42), 42);
  const object = {};
  assert.equal(t(object), object);
  assert.equal(t("My sensor box"), "My sensor box");
  assert.equal(t("Saved version 3."), "Version 3 gespeichert.");
  assert.equal(
    t("Base: engraving must stay inside the panel."),
    "Base: Gravur muss innerhalb der Platte bleiben.",
  );
  setLanguage("en");
  assert.equal(t("Download"), "Download");
  setLanguage("xx");
  assert.equal(getLanguage(), "en");
});
test("German messages retain every interpolation placeholder", () => {
  for (const [key, value] of Object.entries(de)) {
    assert(value.trim());
    assert.deepEqual(
      (value.match(/\{\d+\}/g) || []).sort(),
      (key.match(/\{\d+\}/g) || []).sort(),
      key,
    );
  }
});
test("date formatting follows language without changing the saved date", () => {
  const date = "2026-09-19T12:00:00Z";
  setLanguage("de");
  const german = formatDate(date);
  setLanguage("en");
  assert.notEqual(german, formatDate(date));
});
test("language preference persists independently and tolerates unavailable storage", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage"),
    values = new Map();
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) },
    });
    setLanguage("de");
    assert.equal(values.get("sensebox-case-language"), "de");
    const reloaded = await import("../src/i18n.js?reload");
    assert.equal(reloaded.getLanguage(), "de");
    globalThis.localStorage.setItem = () => {
      throw new Error("Storage blocked");
    };
    assert.doesNotThrow(() => setLanguage("en"));
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
    setLanguage("en");
  }
});
