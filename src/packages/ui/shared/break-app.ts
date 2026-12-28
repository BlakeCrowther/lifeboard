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
  BREAK_STATUS_EVERY_MS as STATUS_EVERY_MS,
  breakRunning,
  breakStatusPath,
  parseBreakStatus,
  type BreakStatus,
} from "../break-status.ts";
import type {
  SettingKey,
  TypeKey,
} from "../../../../break/desktop/src/control.ts";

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
/** Where status.json is, worked out once: on Linux the shell's $XDG_CONFIG_HOME decides, as it does for Electron. */
let statusPath: string | null = null;
async function statusPathOf(desktop: DesktopCapability): Promise<string> {
  if (statusPath) return statusPath;
  const os = await platformOf(desktop);
  const config =
    os === "linux"
      ? (
          await desktop.childProcess
            ?.exec('printf %s "${XDG_CONFIG_HOME:-$HOME/.config}"')
            .catch(() => null)
        )?.stdout.trim()
      : undefined;
  return (statusPath = breakStatusPath(os, config || undefined));
}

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
      (await desktop.fs?.readFile(await statusPathOf(desktop), "utf8")) ?? "",
    );
  } catch {
    return null;
  }
}

/** Reads what Break is doing now. Never asks for a permission: that waits for a click (allowBreak). A capability
    that fails (not declared on this board, refused) reads as "elsewhere", never as loading for good. */
export async function refreshBreak(): Promise<void> {
  try {
    const desktop = await useDesktop();
    // `permissions` exists only in the board's desktop app; `fs` may only appear once full access is granted.
    if (!desktop?.permissions) {
      set({
        kind: "elsewhere",
        install: desktop ? await desktop.install.state() : "unavailable",
      });
      return;
    }
    const access = await desktop.permissions.state("full-access");
    if (access !== "granted" || !desktop.fs) {
      set({ kind: "allow", denied: access === "denied" });
      return;
    }
    const status = await readStatus(desktop);
    set(
      status
        ? { kind: "status", status, running: breakRunning(status, Date.now()) }
        : { kind: "missing" },
    );
  } catch (e) {
    console.warn("[break] status failed", e);
    set({ kind: "elsewhere", install: "unavailable" });
  }
  watchBreak();
}

/** While Settings shows the Break page, read Break's status again every STATUS_EVERY_MS. */
let watching: ReturnType<typeof setInterval> | null = null;
function watchBreak(): void {
  watching ??= setInterval(() => {
    if (
      document.querySelector('#sheet .set-sec[data-sec="break"]:not([hidden])')
    )
      void refreshBreak();
    else if (watching) {
      clearInterval(watching);
      watching = null;
    }
  }, STATUS_EVERY_MS);
}

/** The Allow button: asks for full access (or, once refused, opens the app's permissions), then looks again. */
export async function allowBreak(): Promise<void> {
  try {
    const desktop = await useDesktop();
    if (!desktop?.permissions) return;
    if (breakApp.view.kind === "allow" && breakApp.view.denied)
      await desktop.permissions.manage();
    else await desktop.permissions.request(["full-access"]);
  } catch (e) {
    console.warn("[break] permission failed", e);
  }
  await refreshBreak();
}

/** Resolves with the exit code (null when it failed to run or took over 10 s). */
const exited = (child: DesktopChild): Promise<number | null> =>
  new Promise((resolve) => {
    child.on("exit", (code) => {
      resolve(code);
    });
    child.on("error", () => {
      resolve(null);
    });
    setTimeout(() => {
      resolve(null);
    }, 10_000);
  });

export type BreakCommand =
  | "start"
  | "now"
  | "pause"
  | "resume"
  | "login-on"
  | "login-off"
  | "add-type"
  | { set: SettingKey; value: string }
  | { type: string; key: TypeKey; value: string }
  | { remove: string };
const ARGS: Record<Exclude<BreakCommand, "start" | object>, string> = {
  now: "--now",
  pause: "--pause=60",
  resume: "--resume",
  "login-on": "--login=on",
  "login-off": "--login=off",
  "add-type": "--add-type",
};

/** The argument a running Break takes for `command`. */
function argOf(command: Exclude<BreakCommand, "start">): string {
  if (typeof command === "string") return ARGS[command];
  if ("set" in command) return `--set=${command.set}=${command.value}`;
  if ("remove" in command) return `--remove-type=${command.remove}`;
  return `--type=${command.type}.${command.key}=${command.value}`;
}

/** Starts Break: through its LaunchAgent on macOS (loaded at login even when start at login is off), detached
    elsewhere, so it outlives the board's window. Resolves whether the start was handed over. */
async function startBreak(
  desktop: DesktopCapability,
  run: NonNullable<DesktopCapability["childProcess"]>,
  [program, script]: [string, string],
): Promise<boolean> {
  const os = await platformOf(desktop);
  if (os === "darwin") {
    const target = `gui/$(id -u)/${BREAK_LABEL}`;
    if (
      (await run.exec(`launchctl kickstart ${target}`, { timeout: 10_000 }))
        .code === 0
    )
      return true;
    // Not loaded (installed this session, or booted out): load the LaunchAgent, which starts it.
    return (
      (
        await run.exec(
          `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/${BREAK_LABEL}.plist`,
          { timeout: 10_000 },
        )
      ).code === 0
    );
  }
  return (
    (await exited(
      os === "win32"
        ? run.spawn("cmd", ["/c", "start", "", program, script])
        : run.spawn("setsid", ["-f", program, script]),
    )) === 0
  );
}

/** Starts Break or sends it a command, then reads its status again; resolves a message for the person when it
    couldn't. Commands go only to a Break that is running now: a launch with one while it is off would become the
    running Break, and end when the board's window closes. */
export async function breakCommand(
  command: BreakCommand,
): Promise<string | null> {
  const desktop = await (useDesktop() ?? Promise.resolve(null)).catch(
      () => null,
    ),
    run = desktop?.childProcess;
  if (breakApp.view.kind !== "status" || !desktop || !run || breakApp.busy)
    return null;
  breakApp.busy = true;
  scheduleRender();
  let problem: string | null = null;
  try {
    const now = await readStatus(desktop),
      sent = Date.now();
    if (!now) problem = "Couldn’t find Break on this computer.";
    else if (command === "start") {
      if (!(await startBreak(desktop, run, now.launch)))
        problem = "Break didn’t start. Run break-setup in your board’s copy.";
    } else if (!breakRunning(now, sent)) problem = "Break isn’t running.";
    else
      await exited(run.spawn(now.launch[0], [now.launch[1], argOf(command)]));
    // Break rewrites its status as it takes the command: wait for that, up to 8 s for a starting app.
    for (let i = 0; !problem && i < 16; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (((await readStatus(desktop))?.at ?? 0) >= sent) break;
    }
  } catch (e) {
    console.warn("[break] command failed", e);
    problem = "Couldn’t reach Break.";
  } finally {
    breakApp.busy = false;
    scheduleRender();
  }
  await refreshBreak();
  return problem;
}

/** The install and open buttons shown outside the board's desktop app (each needs the click it comes from). */
export async function installBoardApp(open: boolean): Promise<void> {
  try {
    const desktop = await useDesktop();
    if (!desktop) return;
    await (open && desktop.install.open
      ? desktop.install.open()
      : desktop.install.request());
  } catch (e) {
    console.warn("[break] install failed", e);
  }
  await refreshBreak();
}

/** The prompt that has Claude Code set Break up on this computer. */
export const BREAK_SETUP_PROMPT =
  "Use the break-setup skill in my lifeboard repo (my board's own copy) to install Lifeboard Break on this computer, start it now and have it start at login.";
