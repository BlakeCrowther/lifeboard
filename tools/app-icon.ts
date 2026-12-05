// Draws the board's app icon from a theme (paintAppIcon, the same painter as the tab icon) as a 1024px PNG and, on a
// Mac, sets it as the custom icon of every installed board app: Claude's "install as app" (~/Applications/Claude Apps)
// and a browser's "Install as app" (~/Applications/Chrome Apps.localized and the like). Both take their icon from the
// artifact's claude.ai listing, not the page, so the page's own tab icon never reaches them. A Finder custom icon
// leaves the app's signed files alone: replacing Contents/Resources/app.icns would change the code signature Claude
// checks at launch. Claude and the browser rebuild the app when they update it, which drops the custom icon: run this
// again then.
// Needs Playwright's Chromium and the network (the wordmark's Google font).
// Run: pnpm app-icon [--theme <id>] [--mode light|dark] [--app <path to .app>] [--png-only] [--reset]
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../tests/e2e/browser.ts";
import {
  appIconColors,
  paintAppIcon,
} from "../src/packages/themes/lib/app-icon.ts";
import { DEFAULT_THEME_ID } from "../src/packages/themes/lib/slots.ts";
import {
  fontsHref,
  installedTheme,
} from "../src/packages/themes/lib/theme-css.ts";
import { loadThemes } from "./themes.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/* the macOS icon grid: an 824px tile centered in 1024, leaving room for the shadow */
const SIZE = 1024,
  INSET = 100;

const { values: args } = parseArgs({
  options: {
    theme: { type: "string", default: DEFAULT_THEME_ID },
    mode: { type: "string", default: "light" },
    app: { type: "string" },
    "png-only": { type: "boolean", default: false },
    reset: { type: "boolean", default: false },
  },
});

/** The installed board apps: --app, else every app named like lifeboard in ~/Applications or one folder below it. */
function findApps(): string[] {
  if (args.app) return [args.app];
  const apps = join(homedir(), "Applications"),
    dirs = existsSync(apps)
      ? [
          apps,
          ...readdirSync(apps, { withFileTypes: true })
            .filter((e) => e.isDirectory() && !e.name.endsWith(".app"))
            .map((e) => join(apps, e.name)),
        ]
      : [],
    found = dirs.flatMap((d) =>
      readdirSync(d)
        .filter((n) => /lifeboard.*\.app$/i.test(n))
        .map((n) => join(d, n)),
    );
  if (!found.length)
    throw new Error(
      `No board app in ${apps}. Install the board as a desktop app first (README "Install as a desktop app"), or pass --app <path>.`,
    );
  return found;
}

/** Sets (or, with no image, removes) a Finder custom icon and refreshes the Dock. */
function setFinderIcon(app: string, png: string): void {
  const out = execFileSync(
    "osascript",
    [
      "-l",
      "JavaScript",
      "-e",
      `ObjC.import("AppKit");
function run(a) {
  const img = a[1] ? $.NSImage.alloc.initWithContentsOfFile(a[1]) : $();
  return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(img, a[0], 0) ? "ok" : "failed";
}`,
      app,
      png,
    ],
    { encoding: "utf8" },
  ).trim();
  if (out !== "ok") throw new Error(`macOS refused to set the icon on ${app}`);
  execFileSync("touch", [app]);
  try {
    execFileSync("killall", ["Dock"]);
  } catch {
    /* no Dock running: nothing to refresh */
  }
}

async function renderIcon(
  themeId: string,
  mode: "light" | "dark",
): Promise<string> {
  const theme = loadThemes().find((t) => t.id === themeId);
  if (!theme) throw new Error(`No theme "${themeId}" in themes/.`);
  const installed = installedTheme(theme, ""),
    spec = {
      size: SIZE,
      inset: INSET,
      ...appIconColors(installed, mode),
      shadow: "rgba(0,0,0,.28)",
      wordmark: installed.wordmark,
    };
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    await page.setContent(
      `<link rel="stylesheet" href="${fontsHref(theme).replaceAll("&", "&amp;")}">`,
      { waitUntil: "networkidle" },
    );
    /* Node's type stripping leaves plain JavaScript, so the painter's own source runs in the page */
    await page.addScriptTag({
      content: `window.paintAppIcon = ${paintAppIcon.toString()}`,
    });
    const dataUrl = await page.evaluate(async (s) => {
      const w = s.wordmark;
      await document.fonts.load(
        `${w.style === "italic" ? "italic " : ""}${String(w.weight)} 40px ${w.family}`,
      );
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = s.size;
      const c = canvas.getContext("2d");
      if (!c) throw new Error("no 2D canvas");
      (window as unknown as { paintAppIcon: typeof paintAppIcon }).paintAppIcon(
        c,
        s,
      );
      return canvas.toDataURL("image/png");
    }, spec);
    const out = join(ROOT, ".artifacts", "app-icon", `${themeId}-${mode}.png`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from(dataUrl.split(",")[1] ?? "", "base64"));
    return out;
  } finally {
    await browser.close();
  }
}

if (args.mode !== "light" && args.mode !== "dark")
  throw new Error(`--mode is light or dark, not "${args.mode}".`);
const onMac = process.platform === "darwin";
if (args.reset) {
  if (!onMac) throw new Error("--reset is for the macOS desktop app.");
  for (const app of findApps()) {
    setFinderIcon(app, "");
    console.log(`Removed the custom icon from ${app}.`);
  }
} else {
  const png = await renderIcon(args.theme, args.mode);
  console.log(`Drew ${png}`);
  if (onMac && !args["png-only"]) {
    for (const app of findApps()) {
      setFinderIcon(app, png);
      console.log(`Set it as the icon of ${app}.`);
    }
    console.log(
      "If the Dock still shows an old icon, quit that app and open it again.",
    );
  } else if (!args["png-only"])
    console.log(
      "Not a Mac: set the PNG as the app's icon by hand (the README's \"Install as a desktop app\" says how).",
    );
}
