// Files in `public/` are served below the site's base path, which is not "/"
// on GitHub Pages. Outside Vite (tests, scripts) the base is the root.
const base = import.meta.env?.BASE_URL ?? "/";

/** URL of a file in `public/`, such as `asset("brand/sensebox-logo.svg")`. */
export const asset = (path) => base + path;
