// Fails when a color is written outside a theme: every color the board shows must come from a theme token, or a new
// theme would leave that spot in the old theme's color. Scans the hand-written stylesheet in index.html (everything
// outside the generated themes:tokens block) and the UI package's TypeScript. Allowed: rules for the Ecosystem
// viewport (`.hab…`, a 3D scene that is never themed), a line marked `theme-colors: allow` with its reason, and the
// tokens' own names. Run: node tools/check-theme-colors.ts (pnpm check:theme-colors); a pnpm verify row.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const COLOR =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgb|hsl|oklch)a?\([^)]*\d[^)]*\)/g;
const ALLOW = /theme-colors: allow/;

/** The color literals in one line of CSS or code that no rule allows. */
export function strayColors(line: string): string[] {
  if (ALLOW.test(line) || /^\s*\.hab[\w-]*[ .:[{,]/.test(line)) return [];
  return (
    line
      .replace(/&#\d+;|url\(#[\w-]+\)|href="#[^"]*"|#\{|'#'|"#"|`#/g, "")
      .match(COLOR) ?? []
  );
}

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "tests"
        ? []
        : files(join(dir, e.name))
      : e.name.endsWith(".ts")
        ? [join(dir, e.name)]
        : [],
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const page = readFileSync(join(ROOT, "index.html"), "utf8"),
    from = page.indexOf("/* themes:tokens:end */"),
    to = page.indexOf("</style>");
  if (from < 0 || to < from) {
    console.error("index.html has no themes:tokens block before </style>");
    process.exit(1);
  }
  const found: string[] = [];
  const firstLine = page.slice(0, from).split("\n").length;
  page
    .slice(from, to)
    .split("\n")
    .forEach((line, i) => {
      for (const c of strayColors(line))
        found.push(`index.html:${String(firstLine + i)}: ${c}`);
    });
  for (const file of files(join(ROOT, "src/packages/ui")))
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const c of strayColors(line))
          found.push(`${relative(ROOT, file)}:${String(i + 1)}: ${c}`);
      });
  if (found.length) {
    console.error(
      `Colors outside a theme (use a token, or mark the line "theme-colors: allow <why>"):\n  ${found.join("\n  ")}`,
    );
    process.exit(1);
  }
}
