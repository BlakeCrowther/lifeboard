// @ts-check
// Deep-module enforcement for dependency-cruiser.
//
// Each package under the packages root is a DEEP MODULE: a lot of behaviour
// behind a small interface. A package's PUBLIC SURFACE is its ENTRY POINTS:
// the files at the package root. Implementation lives in SUBFOLDERS and is
// private (by convention `lib/` for implementation and `tests/` for tests,
// though any subfolder is private). A package may expose several small entry
// points (index.ts, client.ts, server.ts, …); prefer that over one giant
// barrel index.
//
// The only thing you should ever need to edit here is PACKAGES_ROOT.

/** Where packages live. One immediate child dir per package (flat, no nesting). */
const PACKAGES_ROOT = "src/packages";

// --- derived patterns (no need to edit) -------------------------------------
const R = PACKAGES_ROOT;
/**
 * A package's private internals: anything nested inside a package subfolder.
 * The package's root files are its entry points and are NOT matched here:
 * they stay importable from outside.
 */
const PACKAGE_INTERNALS = `^${R}/[^/]+/[^/]+/`;

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "entrypoint-boundary-from-app",
      comment:
        "App/root code may import a package's entry points (its root files), but nothing inside its subfolders.",
      severity: "error",
      from: { pathNot: `^${R}/` }, // importer is NOT inside any package
      to: { path: PACKAGE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-across-packages",
      comment:
        "A package's own files import each other freely, but may reach OTHER packages only through their entry points, never their internals.",
      severity: "error",
      // importer is inside a package ($1), but is not a test file
      from: { path: `^${R}/([^/]+)/`, pathNot: `^${R}/[^/]+/tests/` },
      to: {
        path: PACKAGE_INTERNALS,
        pathNot: `^${R}/$1/`, // same package → intra-package freedom
      },
    },
    {
      name: "tests-through-entrypoints",
      comment:
        "A package's tests exercise it through its entry points like everyone else: they may import any package's entry points and their own tests/ fixtures, but never any package's internals, not even their own.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/tests/` }, // a test file, in package $1
      to: {
        path: PACKAGE_INTERNALS,
        pathNot: `^${R}/$1/tests/`, // own tests/ fixtures → allowed
      },
    },
    {
      name: "tests-folder-is-private",
      comment:
        "A package's tests/ folder is reachable only from tests: nothing else may import fixtures.",
      severity: "error",
      from: { pathNot: `^${R}/[^/]+/tests/` }, // importer is not itself a test
      to: { path: `^${R}/[^/]+/tests/` },
    },
    {
      name: "no-circular",
      comment:
        "No dependency cycles. Scope to `^${R}/` if you want to allow cycles outside packages.",
      severity: "error",
      from: {},
      to: { circular: true },
    },

    // --- Layering ----------------------------------------------------------
    // Interface-hiding controls HOW you import (through the entry points).
    // Layering controls WHICH packages may depend on which:
    //   dates <- recurrence <- tasks/habits <- game
    //   db is independent of those.
    //   ecosystem, garden: render game state; may import domain packages' types, not ui or db.
    //   ui sits on top: it may import every domain package, ecosystem, garden and db; only src/main.ts imports ui.
    //   No domain package imports ui, db or the DOM (DOM globals: eslint.config.mjs).
    {
      name: "domain-not-on-ui-or-db",
      comment:
        "Domain packages are pure: they never reach the UI, the scene or the db.",
      severity: "error",
      from: { path: `^${R}/(dates|recurrence|tasks|habits|game)/` },
      to: { path: `^${R}/(ui|ecosystem|garden|db)/` },
    },
    {
      name: "scene-packages-below-ui-and-db",
      comment:
        "ecosystem and garden render game state: they may import domain packages, never ui or db (ui imports them).",
      severity: "error",
      from: { path: `^${R}/(ecosystem|garden)/` },
      to: { path: `^${R}/(ui|db)/` },
    },
    {
      name: "scene-packages-import-types-only",
      comment:
        "ecosystem and garden load later as their own chunks (tools/build.ts). A value import from a package the page bundles moves that code into a second shared chunk: off the first load, and its name (dist/chunks/chunk.js) collides with the first. Import types only; values arrive in the game state. Tests are not bundled.",
      severity: "error",
      from: {
        path: `^${R}/(ecosystem|garden)/`,
        pathNot: `^${R}/[^/]+/tests/`,
      },
      to: {
        path: `^${R}/`,
        pathNot: `^${R}/(ecosystem|garden)/`,
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "ui-is-the-top-layer",
      comment:
        "ui may import any domain package and db; only the page entry (src/main.ts) imports ui.",
      severity: "error",
      from: { pathNot: [`^${R}/ui/`, "^src/main\\.ts$"] },
      to: { path: `^${R}/ui/` },
    },
    {
      name: "memory-imports-no-package",
      comment:
        "memory is pure graph math over memory_notes snapshots (links, backlinks, map layout): it imports no other package (ui reads it).",
      severity: "error",
      from: { path: `^${R}/memory/` },
      to: { path: `^${R}/[^/]+/`, pathNot: `^${R}/memory/` },
    },
    {
      name: "debug-log-imports-no-package",
      comment:
        "debug-log is pure: it builds and scrubs debug_log entries and imports no other package (ui wires it to the page and the db).",
      severity: "error",
      from: { path: `^${R}/debug-log/` },
      to: { path: `^${R}/[^/]+/`, pathNot: `^${R}/debug-log/` },
    },
    {
      name: "themes-imports-no-package",
      comment:
        "themes is look-and-feel data and pure SVG/CSS strings: it imports no other package (ui and tools read it).",
      severity: "error",
      from: { path: `^${R}/themes/` },
      to: { path: `^${R}/[^/]+/`, pathNot: `^${R}/themes/` },
    },
    {
      name: "db-independent-of-domain",
      severity: "error",
      from: { path: `^${R}/db/` },
      to: { path: `^${R}/(dates|recurrence|tasks|habits|game)/` },
    },
    {
      name: "dates-is-the-base-layer",
      severity: "error",
      from: { path: `^${R}/dates/` },
      to: { path: `^${R}/(recurrence|tasks|habits|game)/` },
    },
    {
      name: "recurrence-below-tasks-habits-game",
      severity: "error",
      from: { path: `^${R}/recurrence/` },
      to: { path: `^${R}/(tasks|habits|game)/` },
    },
    {
      name: "tasks-and-habits-below-game",
      comment:
        "tasks and habits sit side by side: neither imports the other or game.",
      severity: "error",
      from: { path: `^${R}/(tasks|habits)/` },
      to: { path: `^${R}/(game|tasks|habits)/`, pathNot: `^${R}/$1/` },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
    },
  },
};
