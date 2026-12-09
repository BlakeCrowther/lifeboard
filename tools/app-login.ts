// Opens the board's desktop app when you log in to your Mac, as a login item. Run: pnpm app-login [--off] [--app <path>]
import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { parseArgs } from "node:util";
import { findApps, isBoardApp } from "./desktop-apps.ts";

const { values: args } = parseArgs({
  options: {
    off: { type: "boolean", default: false },
    app: { type: "string" },
  },
});
if (process.platform !== "darwin")
  throw new Error(
    "pnpm app-login is for macOS. Elsewhere, add the app to your startup apps by hand.",
  );

/** The one app to open at login: --app, else Claude's install so the board opens once, else the only one there is. */
function pickApp(): string {
  const apps = findApps(args.app),
    claude = apps.filter((a) => basename(dirname(a)) === "Claude Apps"),
    choices = claude.length ? claude : apps;
  if (choices.length > 1)
    throw new Error(
      `More than one board app: ${choices.join(", ")}. Pick one with --app <path>.`,
    );
  return choices[0] as string;
}

const osascript = (script: string, ...argv: string[]): string => {
  try {
    return execFileSync("osascript", ["-e", script, ...argv], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    const detail = ((e as { stderr?: string }).stderr ?? "").trim();
    throw new Error(
      detail.includes("-1743")
        ? "macOS blocked access to System Events: allow your terminal in System Settings → Privacy & Security → Automation, then run this again."
        : `Couldn't change the login items${detail ? `: ${detail}` : "."}`,
      { cause: e },
    );
  }
};

/* --off needs no installed app, so a login item left by an uninstalled app can still be removed */
const app = args.off ? "" : pickApp();
/* every board login item goes (either install's, or an old copy), so the board never opens twice */
const stale = osascript(
  `tell application "System Events" to get the path of every login item`,
)
  .trim()
  .split(", ")
  .filter((p) => p && (p === app || isBoardApp(p)));
osascript(
  `on run argv
  tell application "System Events"
    repeat with p in rest of argv
      delete (every login item whose path is (p as text))
    end repeat
    if item 1 of argv is not "" then make login item at end with properties {path:(item 1 of argv), hidden:false}
  end tell
end run`,
  app,
  ...stale,
);
console.log(
  args.off
    ? "The board no longer opens at login."
    : `${basename(app, ".app")} opens when you log in. Turn it off with pnpm app-login --off, or in System Settings → General → Login Items.`,
);
