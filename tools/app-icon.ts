// Draws the board's app icon from a theme with paintAppIcon (the tab icon's painter) as a 1024px PNG and, on a Mac,
// sets it as a Finder custom icon on the installed board apps (README "Install as a desktop app"). A custom icon
// leaves the apps' signed files alone: replacing Contents/Resources/app.icns would change the code signature Claude
// checks at launch. Needs Playwright's Chromium and the network (the wordmark's Google font).
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { ROOT, launchChromium } from "../tests/e2e/browser.ts";
import { paintAppIcon } from "../src/packages/themes/lib/app-icon.ts";
import { DEFAULT_THEME_ID } from "../src/packages/themes/lib/slots.ts";
import {
  firstHex,
  fontsHref,
  installedTheme,
} from "../src/packages/themes/lib/theme-css.ts";
import { findApps } from "./desktop-apps.ts";
import { loadThemes } from "./themes.ts";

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

/** Sets (or, with no image, removes) a Finder custom icon on each app, then restarts the Dock to show them. */
function setFinderIcons(apps: readonly string[], png: string): void {
  const out = execFileSync(
    "osascript",
    [
      "-l",
      "JavaScript",
      "-e",
      `ObjC.import("AppKit");
function run(a) {
  const img = a[0] ? $.NSImage.alloc.initWithContentsOfFile(a[0]) : $();
  if (a[0] && img.isNil()) return "not an image: " + a[0];
  for (const app of a.slice(1))
    if (!$.NSWorkspace.sharedWorkspace.setIconForFileOptions(img, app, 0)) return "refused: " + app;
  return "ok";
}`,
      png,
      ...apps,
    ],
    { encoding: "utf8" },
  ).trim();
  if (out !== "ok") throw new Error(`macOS did not set the icon: ${out}`);
  const now = new Date();
  for (const app of apps) utimesSync(app, now, now);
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
  const href = fontsHref(theme),
    spec = {
      size: SIZE,
      inset: INSET,
      paper: firstHex(theme[mode].bg),
      ink: firstHex(theme[mode].text),
      shadow: "rgba(0,0,0,.28)",
      wordmark: installedTheme(theme, "").wordmark,
    };
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    if (href) await page.addStyleTag({ url: href });
    /* Node's type stripping leaves plain JavaScript, so the painter's own source runs in the page */
    await page.addScriptTag({
      content: `window.paintAppIcon = ${paintAppIcon.toString()}`,
    });
    const dataUrl = await page.evaluate(
      async ({ spec: s, webFont }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = s.size;
        const c = canvas.getContext("2d");
        if (!c) throw new Error("no 2D canvas");
        const paint = (
          window as unknown as { paintAppIcon: typeof paintAppIcon }
        ).paintAppIcon;
        /* the first paint sets c.font to the wordmark's; load that face, then paint again with it */
        paint(c, s);
        /* a failed font stylesheet (offline) leaves no faces: stop rather than draw the fallback font */
        if (!(await document.fonts.load(c.font)).length && webFont)
          throw new Error(
            `The wordmark font (${s.wordmark.family}) did not load. The icon needs the network.`,
          );
        c.clearRect(0, 0, s.size, s.size);
        paint(c, s);
        return canvas.toDataURL("image/png");
      },
      { spec, webFont: Boolean(href) },
    );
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
  const apps = findApps(args.app);
  setFinderIcons(apps, "");
  console.log(`Removed the custom icon from ${apps.join(", ")}.`);
} else {
  const png = await renderIcon(args.theme, args.mode);
  console.log(`Drew ${png}`);
  if (args["png-only"]) {
    /* the PNG is the whole job */
  } else if (!onMac)
    console.log(
      'Not a Mac: set the PNG as the app\'s icon by hand (README "Install as a desktop app").',
    );
  else {
    const apps = findApps(args.app);
    setFinderIcons(apps, png);
    console.log(
      `Set it as the icon of ${apps.join(", ")}. If the Dock still shows an old icon, quit that app and open it again.`,
    );
  }
}
