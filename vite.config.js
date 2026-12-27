import { writeFileSync } from "node:fs";
import { defineConfig } from "vite";

/** GitHub Pages must serve the folder as is. */
const noJekyll = {
  name: "no-jekyll",
  apply: "build",
  writeBundle: ({ dir }) => writeFileSync(`${dir}/.nojekyll`, ""),
};

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // The stage loads after the first paint and may be large.
    chunkSizeWarningLimit: 2500,
  },
  plugins: [noJekyll],
});
