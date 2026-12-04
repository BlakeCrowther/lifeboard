// Captures each theme's gallery card, light and dark, as the images the READMEs show (themes/previews/<id>-<mode>.jpg),
// and records what each was made from in themes/previews/manifest.json so `pnpm themes --check` fails when one is stale.
// Needs Playwright's Chromium and the network (the cards load their Google fonts). Run: pnpm themes:previews [id ...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../tests/e2e/browser.ts";
import { galleryHtml, previewPath } from "../src/packages/themes/css.ts";
import {
  PREVIEW_MANIFEST,
  loadThemes,
  previewKeys,
  stalePreviews,
} from "./themes.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/* page colors behind each card's rounded corners: GitHub's own light and dark backgrounds */
const PAGE_BG = { light: "#ffffff", dark: "#0d1117" } as const;

const themes = loadThemes(),
  asked = process.argv.slice(2),
  all = asked.includes("--all");
const ids = all
  ? themes.map((t) => t.id)
  : asked.filter((a) => !a.startsWith("-")).length
    ? asked.filter((a) => !a.startsWith("-"))
    : stalePreviews(themes);
if (!ids.length) {
  console.log("Card images are current.");
  process.exit(0);
}

const browser = await launchChromium();
try {
  const page = await browser.newPage({
    viewport: { width: 420, height: 900 },
    deviceScaleFactor: 1.5,
  });
  await page.setContent(galleryHtml(themes), { waitUntil: "networkidle" });
  await page.addStyleTag({
    content:
      ".head{display:none}.grid{display:flex;flex-direction:column;gap:24px;padding:12px}.g{width:340px;box-shadow:none}",
  });
  mkdirSync(join(ROOT, "themes/previews"), { recursive: true });
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate(
      ([m, bg]) => {
        document.body.className = "mode-" + m;
        document.documentElement.style.setProperty("--pg", bg);
        document.body.style.background = bg;
      },
      [mode, PAGE_BG[mode]] as const,
    );
    await page.evaluate(() => document.fonts.ready);
    for (const id of ids) {
      await page.locator(`.g[data-t="${id}"]`).screenshot({
        path: join(ROOT, previewPath(id, mode)),
        type: "jpeg",
        quality: 78,
      });
    }
  }
} finally {
  await browser.close();
}

let manifest: Record<string, string> = {};
try {
  manifest = JSON.parse(readFileSync(PREVIEW_MANIFEST, "utf8")) as Record<
    string,
    string
  >;
} catch {
  /* first run */
}
const keys = previewKeys(themes);
for (const id of ids) manifest[id] = keys[id] ?? "";
const sorted = Object.fromEntries(
  themes.flatMap((t): [string, string][] =>
    manifest[t.id] ? [[t.id, manifest[t.id] ?? ""]] : [],
  ),
);
writeFileSync(PREVIEW_MANIFEST, JSON.stringify(sorted, null, 2) + "\n");
console.log(
  `Captured ${String(ids.length)} theme${ids.length === 1 ? "" : "s"}: ${ids.join(", ")}`,
);
