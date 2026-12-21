import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// BASE_PATH is the folder the site is served from, such as "/senseBox-case/" on
// GitHub Pages. Locally it is served from the root.
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  plugins: [react()],
  server: { host: "0.0.0.0" },
});
