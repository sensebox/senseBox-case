/** Trigger a browser download for in-memory data. */
export function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Make a user-entered name safe to use as a file name. */
export function safeFilename(name, fallback = "case") {
  return (
    String(name ?? "")
      .trim()
      .replace(/[^\p{L}\p{N}._ -]/gu, "_")
      .slice(0, 100) || fallback
  );
}
