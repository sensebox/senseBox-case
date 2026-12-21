import { useSyncExternalStore } from "react";
import de from "./locales/de.json" with { type: "json" };

export const LANGUAGE_KEY = "sensebox-case-language";
let language = "en";
try {
  const saved = globalThis.localStorage?.getItem(LANGUAGE_KEY);
  language = ["de", "en"].includes(saved)
    ? saved
    : globalThis.navigator?.language?.startsWith("de")
      ? "de"
      : "en";
} catch {}
const listeners = new Set();
export const getLanguage = () => language;
export function setLanguage(value) {
  if (!["de", "en"].includes(value)) return;
  language = value;
  try {
    globalThis.localStorage?.setItem(LANGUAGE_KEY, value);
  } catch {}
  if (globalThis.document) document.documentElement.lang = value;
  listeners.forEach((fn) => fn());
}
export function useLanguage() {
  return [
    useSyncExternalStore(
      (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      getLanguage,
      () => "en",
    ),
    setLanguage,
  ];
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const templates = Object.entries(de)
  .filter(([key]) => /\{\d+\}/.test(key))
  .map(([key, value]) => ({
    pattern: new RegExp(
      "^" +
        key
          .split(/\{\d+\}/)
          .map(escape)
          .join("(.+?)") +
        "$",
    ),
    value,
  }));
export function t(value) {
  if (language === "en" || typeof value !== "string" || !value.trim()) return value;
  const key = value.trim();
  let translated = de[key];
  if (translated === undefined)
    for (const entry of templates) {
      const match = key.match(entry.pattern);
      if (match) {
        translated = entry.value.replace(/\{(\d+)\}/g, (_, n) => match[Number(n) + 1] ?? "");
        break;
      }
    }
  if (translated === undefined) return value;
  return (
    value.slice(0, value.indexOf(key)) + translated + value.slice(value.indexOf(key) + key.length)
  );
}
export function formatDate(value) {
  return new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
/** Translate a template such as "Fit {0} to {1}" and fill in its (already translated) values. */
export const tf = (template, ...values) =>
  t(template).replace(/\{(\d+)\}/g, (_, n) => String(values[Number(n)] ?? ""));
