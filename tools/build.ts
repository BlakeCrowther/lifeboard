// Bundles the page: src/main.ts -> dist/app.js and src/capture-page.ts -> dist/capture.js (capture.html), ES modules
// that share chunks in dist/chunks/ (the garden and ecosystem packages, loaded on demand). src/fake-db-page.ts ->
// dist/fake-db.js is a classic script (local preview and UI smoke inject it before the page); so is src/site-db-page.ts ->
// dist/site-db.js (the board on a ChatGPT Site, tools/site.ts). `--watch` rebuilds on change.
// Run directly: node tools/build.ts (Node 22.18+ strips types).
import { statSync } from "node:fs";
import { build, context, type BuildOptions } from "esbuild";
import { installThemes } from "./themes.ts";

const shared: BuildOptions = {
  outdir: "dist",
  bundle: true,
  target: "es2023",
  minify: true,
  // the sourcemap keeps stack traces readable
  sourcemap: true,
  // three stays on the page's import map.
  external: ["three", "three/addons/*"],
  logLevel: "info",
};
const pages: BuildOptions = {
  ...shared,
  entryPoints: { app: "src/main.ts", capture: "src/capture-page.ts" },
  format: "esm",
  splitting: true,
  // no hash: publishing lists every dist file by name
  chunkNames: "chunks/[name]",
};
const fakeDb: BuildOptions = {
  ...shared,
  entryPoints: {
    "fake-db": "src/fake-db-page.ts",
    "site-db": "src/site-db-page.ts",
  },
  format: "iife",
};

// The page's theme tokens and the installed list come from themes/<id>/theme.md; the bundle imports the list.
installThemes();

if (process.argv.includes("--watch")) {
  for (const options of [pages, fakeDb]) await (await context(options)).watch();
} else {
  await Promise.all([build(pages), build(fakeDb)]);
  // The board's first load: a library that drags in its locales or a second copy of itself shows up here first.
  // The game chunks load later, only with the game on, and are not counted. Raise the budget on purpose, never to get past it.
  // Themes and the game's first-load pieces (board time, frozen days, eggs, resident cards) are spread over many
  // modules, with no one library to drop; so are the task tree, Break into steps and Fill in, and the Today board with
  // its drag across columns. The lesson pool added about 4 KB on Dec 22 2026: poolStats and Today's quiet Lessons row
  // (when the next card comes, Running low) are needed on the first load; Grow › Lessons and its lesson bank load later
  // as their own chunk (grow/lessons-loader.ts). The debug log added about 4 KB on Dec 27 2026: it has to be there from
  // the first line of boot, to catch the problems a board hits while it loads. Break types added about 2 KB on Dec 28
  // 2026: Settings → Break's editor for each type and the status file's list of them are part of the Settings sheet.
  const BUDGET_BYTES = 374_500;
  const size = statSync("dist/app.js").size;
  if (size > BUDGET_BYTES) {
    console.error(
      `dist/app.js is ${String(size)} bytes, over the ${String(BUDGET_BYTES)} byte budget (check the bundle with esbuild --metafile)`,
    );
    process.exit(1);
  }
}
