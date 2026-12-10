// The board's installed desktop apps on a Mac: a lifeboard*.app in an install folder under ~/Applications, which is
// "Claude Apps" for Claude's install-as-app and "<Browser> Apps.localized" for a browser's.
import { existsSync, readdirSync, type Dirent } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const APPLICATIONS = join(homedir(), "Applications");
const INSTALL_FOLDER = /^.+ Apps(\.localized)?$/;
const BOARD_APP = /lifeboard.*\.app$/i;

/** True for a board app's path (a path, not a name: login items report paths). */
export const isBoardApp = (path: string): boolean =>
  BOARD_APP.test(basename(path)) &&
  dirname(dirname(path)) === APPLICATIONS &&
  INSTALL_FOLDER.test(basename(dirname(path)));

/** A folder's entries, or none when it can't be read. */
const listDir = (dir: string): Dirent[] => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

/** The app at `app` (a path from the command line), else every installed board app. Throws when none. */
export function findApps(app?: string): string[] {
  if (app) {
    /* pnpm runs scripts from the repo root; INIT_CWD is where the user ran it */
    const path = resolve(process.env["INIT_CWD"] ?? process.cwd(), app);
    if (!existsSync(path)) throw new Error(`No app at ${path}.`);
    return [path];
  }
  const found = listDir(APPLICATIONS)
    .filter((e) => e.isDirectory())
    .flatMap((e) =>
      listDir(join(APPLICATIONS, e.name)).map((a) =>
        join(APPLICATIONS, e.name, a.name),
      ),
    )
    .filter(isBoardApp);
  if (!found.length)
    throw new Error(
      `No board app in ${APPLICATIONS}. Install the board as a desktop app first (README "Install as a desktop app"), or pass --app <path>.`,
    );
  return found;
}
