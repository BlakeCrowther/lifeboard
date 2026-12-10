/* Whether Break starts at login, read and changed in place in the login entry that install.ts writes (a LaunchAgent on
   macOS, an autostart .desktop file on Linux, a Run value on Windows). Turning it off keeps the entry, so turning it
   back on needs no reinstall. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { LABEL } from "./control.ts";

export { LABEL };
const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";

export const launchAgentFile = (): string =>
  path.join(os.homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
export const autostartFile = (): string =>
  path.join(
    process.env["XDG_CONFIG_HOME"] ?? path.join(os.homedir(), ".config"),
    "autostart",
    "lifeboard-break.desktop",
  );

const run = (cmd: string, args: string[]): string =>
  execFileSync(cmd, args, { stdio: ["ignore", "pipe", "ignore"] }).toString();

/** true or false, or null when there is no login entry (Break was never installed with break:install). */
export function loginOn(): boolean | null {
  try {
    if (process.platform === "darwin") {
      if (!fs.existsSync(launchAgentFile())) return null;
      return (
        run("plutil", [
          "-extract",
          "RunAtLoad",
          "raw",
          launchAgentFile(),
        ]).trim() === "true"
      );
    }
    if (process.platform === "linux") {
      if (!fs.existsSync(autostartFile())) return null;
      return !/^Hidden=true$/m.test(fs.readFileSync(autostartFile(), "utf8"));
    }
    if (process.platform === "win32") {
      run("reg", ["query", RUN_KEY, "/v", "LifeboardBreak"]);
      return true;
    }
  } catch {
    /* no entry, or a Windows entry turned off (deleted) */
    return process.platform === "win32" ? false : null;
  }
  return null;
}

/** Turns start at login on or off. On macOS KeepAlive goes with RunAtLoad, since launchd runs a KeepAlive job at load. */
export function setLogin(on: boolean, launch: readonly [string, string]): void {
  if (process.platform === "darwin") {
    const file = launchAgentFile();
    if (!fs.existsSync(file)) return;
    run("plutil", ["-replace", "RunAtLoad", "-bool", String(on), file]);
    if (on)
      run("plutil", [
        "-replace",
        "KeepAlive",
        "-json",
        '{"SuccessfulExit":false}',
        file,
      ]);
    else
      try {
        run("plutil", ["-remove", "KeepAlive", file]);
      } catch {
        /* already gone */
      }
  } else if (process.platform === "linux") {
    const file = autostartFile();
    if (!fs.existsSync(file)) return;
    const lines = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => !/^(Hidden|X-GNOME-Autostart-enabled)=/.test(l));
    const at = lines.findIndex((l) => l === "");
    lines.splice(
      at < 0 ? lines.length : at,
      0,
      `X-GNOME-Autostart-enabled=${String(on)}`,
      ...(on ? [] : ["Hidden=true"]),
    );
    fs.writeFileSync(file, lines.join("\n"));
  } else if (process.platform === "win32") {
    if (on)
      run("reg", [
        "add",
        RUN_KEY,
        "/v",
        "LifeboardBreak",
        "/t",
        "REG_SZ",
        "/d",
        `"${launch[0]}" "${launch[1]}"`,
        "/f",
      ]);
    else
      try {
        run("reg", ["delete", RUN_KEY, "/v", "LifeboardBreak", "/f"]);
      } catch {
        /* absent */
      }
  }
}
