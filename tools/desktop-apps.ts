// The board's installed desktop apps on a Mac: Claude's install-as-app ("Claude Apps") and a browser's
// ("Chrome Apps.localized" and the like), each a lifeboard*.app under ~/Applications. Used by app-icon and app-login.
import { existsSync, readdirSync, type Dirent } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const APPLICATIONS = join(homedir(), "Applications");
const INSTALL_FOLDER = /^.+ Apps(\.localized)?$/;

/** A folder's entries, or none when it can't be read. */
const listDir = (dir: string): Dirent[] => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

/** The app at `app` (a path from the command line), else every installed board app, Claude's first. Throws when none. */
export function findApps(app?: string): string[] {
  if (app) {
    /* pnpm runs scripts from the repo root; INIT_CWD is where the user ran it */
    const path = resolve(process.env["INIT_CWD"] ?? process.cwd(), app);
    if (!existsSync(path)) throw new Error(`No app at ${path}.`);
    return [path];
  }
  const found = listDir(APPLICATIONS)
    .filter((e) => e.isDirectory() && INSTALL_FOLDER.test(e.name))
    .sort(
      (a, b) =>
        Number(b.name === "Claude Apps") - Number(a.name === "Claude Apps"),
    )
    .flatMap((e) =>
      listDir(join(APPLICATIONS, e.name))
        .filter((a) => /lifeboard.*\.app$/i.test(a.name))
        .map((a) => join(APPLICATIONS, e.name, a.name)),
    );
  if (!found.length)
    throw new Error(
      `No board app in ${APPLICATIONS}. Install the board as a desktop app first (README "Install as a desktop app"), or pass --app <path>.`,
    );
  return found;
}
