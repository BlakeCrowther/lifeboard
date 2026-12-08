// Opens the board's desktop app when you log in to your Mac, as a login item (System Settings → General → Login
// Items, where you can also turn it off). With more than one board app installed it picks Claude's, so the board
// opens once. Run: pnpm app-login [--off] [--app <path to .app>]
import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { findApps } from "./desktop-apps.ts";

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

const app = findApps(args.app)[0] as string,
  name = basename(app, ".app");
/* System Events keys login items by name; remove any old one first so a moved or reinstalled app isn't listed twice */
const script = `on run argv
  tell application "System Events"
    repeat with i in (every login item whose name is (item 2 of argv))
      delete i
    end repeat
    if (item 3 of argv) is "on" then make login item at end with properties {path:(item 1 of argv), hidden:false}
  end tell
end run`;
execFileSync("osascript", ["-e", script, app, name, args.off ? "off" : "on"]);
console.log(
  args.off
    ? `${name} no longer opens at login.`
    : `${name} opens when you log in. Turn it off with pnpm app-login --off, or in System Settings → General → Login Items.`,
);
