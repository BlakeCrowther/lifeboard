/* Lifeboard Break's status.json as the board reads it (Settings → Break, shared/break-app.ts). Pure, so tests reach it. */

import {
  APP_NAME,
  LABEL,
  STATUS_EVERY_MS,
  STATUS_FILE,
  STATUS_STALE_MS,
  type StatusDoc,
} from "../../../break/desktop/src/control.ts";

export { LABEL as BREAK_LABEL, STATUS_EVERY_MS as BREAK_STATUS_EVERY_MS };

/** Where Break keeps status.json: Electron's app-data folder, which on Linux is $XDG_CONFIG_HOME or ~/.config
    (`linuxConfig`, as the shell reports it). */
export const breakStatusPath = (
  platform: string,
  linuxConfig = "~/.config",
): string =>
  `${platform === "darwin" ? "~/Library/Application Support" : platform === "win32" ? "~/AppData/Roaming" : linuxConfig}/${APP_NAME}/${STATUS_FILE}`;

export type BreakStatus = Omit<StatusDoc, "v">;

const BREAK_STATES: readonly BreakStatus["state"][] = [
  "work",
  "break",
  "paused",
  "away",
  "off",
];
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** status.json text → the status, or null when it isn't one. */
export function parseBreakStatus(text: string): BreakStatus | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const state = r["state"],
    launch = r["launch"],
    at = num(r["at"]);
  if (
    typeof state !== "string" ||
    !BREAK_STATES.includes(state as BreakStatus["state"]) ||
    !Array.isArray(launch) ||
    launch.length !== 2 ||
    !launch.every((p) => typeof p === "string" && p !== "") ||
    at === null
  )
    return null;
  return {
    state: state as BreakStatus["state"],
    minutesLeft: num(r["minutesLeft"]),
    pausedUntil: num(r["pausedUntil"]),
    workMinutes: num(r["workMinutes"]) ?? 0,
    breakMinutes: num(r["breakMinutes"]) ?? 0,
    postponeMinutes: num(r["postponeMinutes"]) ?? 5,
    maxPostpones: num(r["maxPostpones"]) ?? 2,
    skipDelaySeconds: num(r["skipDelaySeconds"]) ?? 15,
    url: typeof r["url"] === "string" ? r["url"] : "",
    login: typeof r["login"] === "boolean" ? r["login"] : null,
    launch: [String(launch[0]), String(launch[1])],
    at,
  };
}

export const breakRunning = (s: BreakStatus, now: number): boolean =>
  s.state !== "off" && now - s.at < STATUS_STALE_MS;
