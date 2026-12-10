/* Settings → Break (break-setup skill, "From the board"): Lifeboard Break (break/desktop) seen and steered from the board. Only the board's
   desktop app can reach it, with the "full-access" permission: it reads the status.json Break keeps in its data folder
   and runs Break with a command (break/desktop/src/control.ts), which a running Break takes over. Starting goes through
   the login entry (launchd on macOS) or a detached launch, so Break outlives the board's window. Elsewhere the page
   shows the last break the board logged. */
import {
  useDesktop,
  type DesktopCapability,
  type DesktopChild,
} from "./artifact-runtime.ts";
import { scheduleRender } from "./redraw.ts";
import {
  BREAK_LABEL,
  breakRunning,
  breakStatusPath,
  parseBreakStatus,
  type BreakStatus,
} from "../break-status.ts";

export type { BreakStatus };

export type BreakView =
  | { kind: "loading" }
  /** not the desktop app: how it can be installed or opened here */
  | { kind: "elsewhere"; install: "available" | "installed" | "unavailable" }
  /** the desktop app, without full access yet */
  | { kind: "allow"; denied: boolean }
  /** no status.json: Break never ran on this computer */
  | { kind: "missing" }
  | { kind: "status"; status: BreakStatus; running: boolean };

export const breakApp = {
  view: { kind: "loading" } as BreakView,
  busy: false,
};

let platform: string | null = null;
const platformOf = async (desktop: DesktopCapability): Promise<string> =>
  (platform ??= (await desktop.os?.platform()) ?? "");

function set(view: BreakView): void {
  if (JSON.stringify(view) === JSON.stringify(breakApp.view)) return;
  breakApp.view = view;
  scheduleRender();
}

/** Break's status now, or null when it has none on this computer. Needs full access. */
async function readStatus(
  desktop: DesktopCapability,
): Promise<BreakStatus | null> {
  try {
    return parseBreakStatus(
      (await desktop.fs?.readFile(
        breakStatusPath(await platformOf(desktop)),
        "utf8",
      )) ?? "",
    );
  } catch {
    return null;
  }
}

/** Reads what Break is doing now. Never asks for a permission: that waits for a click (allowBreak). */
export async function refreshBreak(): Promise<void> {
  const desktop = await useDesktop();
  if (!desktop?.fs || !desktop.permissions) {
    set({
      kind: "elsewhere",
      install: desktop ? await desktop.install.state() : "unavailable",
    });
    return;
  }
  const access = await desktop.permissions.state("full-access");
  if (access !== "granted") {
    set({ kind: "allow", denied: access === "denied" });
    return;
  }
  const status = await readStatus(desktop);
  set(
    status
      ? { kind: "status", status, running: breakRunning(status, Date.now()) }
      : { kind: "missing" },
  );
}

/** The Allow button: asks for full access (or, once refused, opens the app's permissions), then looks again. */
export async function allowBreak(): Promise<void> {
  const desktop = await useDesktop();
  if (!desktop?.permissions) return;
  if (breakApp.view.kind === "allow" && breakApp.view.denied)
    await desktop.permissions.manage();
  else await desktop.permissions.request(["full-access"]);
  await refreshBreak();
}

const exited = (child: DesktopChild): Promise<void> =>
  new Promise((resolve) => {
    child.on("exit", () => {
      resolve();
    });
    child.on("error", () => {
      resolve();
    });
    setTimeout(resolve, 10_000);
  });

export type BreakCommand =
  "start" | "now" | "pause" | "resume" | "login-on" | "login-off";
const ARGS: Record<Exclude<BreakCommand, "start">, string> = {
  now: "--now",
  pause: "--pause=60",
  resume: "--resume",
  "login-on": "--login=on",
  "login-off": "--login=off",
};

/** Starts Break or sends it a command, then reads its status again. Commands go only to a running Break: a launch
    with one while it is off would become the running Break, and end when the board's window closes. */
export async function breakCommand(command: BreakCommand): Promise<void> {
  const view = breakApp.view,
    desktop = await useDesktop();
  if (view.kind !== "status" || !desktop?.childProcess || breakApp.busy) return;
  const [program, script] = view.status.launch;
  breakApp.busy = true;
  scheduleRender();
  try {
    if (command !== "start") {
      if (view.running)
        await exited(
          desktop.childProcess.spawn(program, [script, ARGS[command]]),
        );
    } else {
      const os = await platformOf(desktop);
      if (os === "darwin")
        await desktop.childProcess.exec(
          `launchctl kickstart gui/$(id -u)/${BREAK_LABEL}`,
          { timeout: 10_000 },
        );
      else if (os === "win32")
        await exited(
          desktop.childProcess.spawn("cmd", [
            "/c",
            "start",
            "",
            program,
            script,
          ]),
        );
      else
        await exited(
          desktop.childProcess.spawn("setsid", ["-f", program, script]),
        );
    }
    // Break rewrites its status as it takes the command: wait for that, up to 8 s for a starting app.
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (((await readStatus(desktop))?.at ?? 0) > view.status.at) break;
    }
  } finally {
    breakApp.busy = false;
    scheduleRender();
  }
  await refreshBreak();
}

/** The install and open buttons shown outside the board's desktop app (each needs the click it comes from). */
export async function installBoardApp(open: boolean): Promise<void> {
  const desktop = await useDesktop();
  if (!desktop) return;
  await (open && desktop.install.open
    ? desktop.install.open()
    : desktop.install.request());
  await refreshBreak();
}

/** The prompt that has Claude Code set Break up on this computer. */
export const BREAK_SETUP_PROMPT =
  "Use the break-setup skill in my lifeboard repo (my board's own copy) to install Lifeboard Break on this computer, start it now and have it start at login.";
