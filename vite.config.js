import { readdirSync, writeFileSync } from "node:fs";
import { defineConfig } from "vite";

/** GitHub Pages must serve the folder as is. */
const noJekyll = {
  name: "no-jekyll",
  apply: "build",
  writeBundle: ({ dir }) => writeFileSync(`${dir}/.nojekyll`, ""),
};

/** Worlds that bring their own island models, so that the app never asks for a missing file. */
const islands = readdirSync(new URL("public/models/", import.meta.url)).flatMap(
  (f) => /^islands-(.+)\.json$/.exec(f)?.[1] ?? [],
);

export default defineConfig({
  define: { __ISLANDS__: JSON.stringify(islands) },
  base: "./",
  build: {
    // The oldest browser in use is Safari 15 on an iPhone 7; the default would be Safari 16.4.
    target: "safari15",
    outDir: "dist",
    emptyOutDir: true,
    // The stage loads after the first paint and may be large.
    chunkSizeWarningLimit: 2500,
  },
  plugins: [noJekyll],
});
