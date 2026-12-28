/* Lifeboard Break's status.json as the board reads it (Settings → Break, shared/break-app.ts). Pure, so tests reach it. */

import {
  APP_NAME,
  LABEL,
  STATUS_EVERY_MS,
  STATUS_FILE,
  STATUS_STALE_MS,
  type StatusDoc,
} from "../../../break/desktop/src/control.ts";
import {
  DEFAULT_TYPE,
  TYPE_ID,
  type BreakType,
} from "../../../break/desktop/src/break-type.ts";
import { objectOf } from "./shared/format.ts";

export { LABEL as BREAK_LABEL, STATUS_EVERY_MS as BREAK_STATUS_EVERY_MS };

/** Where Break keeps status.json: Electron's app-data folder, which on Linux is $XDG_CONFIG_HOME or ~/.config
    (`linuxConfig`, as the shell reports it). */
export const breakStatusPath = (
  platform: string,
  linuxConfig = "~/.config",
): string =>
  `${platform === "darwin" ? "~/Library/Application Support" : platform === "win32" ? "~/AppData/Roaming" : linuxConfig}/${APP_NAME}/${STATUS_FILE}`;

/** `legacy`: a Break from before break types, which takes only the flat `--set=` settings (its one type is built from
    them here). */
export type BreakStatus = Omit<StatusDoc, "v"> & { legacy: boolean };

const BREAK_STATES: readonly BreakStatus["state"][] = [
  "work",
  "break",
  "paused",
  "away",
  "off",
];
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Break checked its types before writing them; this only keeps the page safe from a file that isn't Break's. */
function typesOf(raw: unknown): BreakType[] {
  const out: BreakType[] = [];
  for (const t of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const r = objectOf(t);
    const id = r?.["id"];
    if (!r || typeof id !== "string" || !TYPE_ID.test(id)) continue;
    const pick = (
      key: "workMinutes" | "breakMinutes" | "postponeMinutes" | "maxPostpones",
    ) => num(r[key]) ?? DEFAULT_TYPE[key];
    out.push({
      id,
      name:
        typeof r["name"] === "string" && r["name"]
          ? r["name"]
          : DEFAULT_TYPE.name,
      workMinutes: pick("workMinutes"),
      breakMinutes: pick("breakMinutes"),
      postponeMinutes: pick("postponeMinutes"),
      maxPostpones: pick("maxPostpones"),
      skip:
        r["skip"] === "never" ? "never" : (num(r["skip"]) ?? DEFAULT_TYPE.skip),
      url: typeof r["url"] === "string" ? r["url"] : "",
    });
  }
  return out.length ? out : [DEFAULT_TYPE];
}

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
  const flat = {
    workMinutes: num(r["workMinutes"]) ?? DEFAULT_TYPE.workMinutes,
    breakMinutes: num(r["breakMinutes"]) ?? DEFAULT_TYPE.breakMinutes,
    postponeMinutes: num(r["postponeMinutes"]) ?? DEFAULT_TYPE.postponeMinutes,
    maxPostpones: num(r["maxPostpones"]) ?? DEFAULT_TYPE.maxPostpones,
    skipDelaySeconds: num(r["skipDelaySeconds"]) ?? 15,
  };
  const legacy = !Array.isArray(r["types"]);
  const types = legacy
    ? [
        {
          ...DEFAULT_TYPE,
          workMinutes: flat.workMinutes,
          breakMinutes: flat.breakMinutes,
          postponeMinutes: flat.postponeMinutes,
          maxPostpones: flat.maxPostpones,
          skip: flat.skipDelaySeconds,
        },
      ]
    : typesOf(r["types"]);
  return {
    state: state as BreakStatus["state"],
    minutesLeft: num(r["minutesLeft"]),
    pausedUntil: num(r["pausedUntil"]),
    ...flat,
    url: typeof r["url"] === "string" ? r["url"] : "",
    types,
    type: typeof r["type"] === "string" ? r["type"] : null,
    legacy,
    login: typeof r["login"] === "boolean" ? r["login"] : null,
    launch: [String(launch[0]), String(launch[1])],
    at,
  };
}

export const breakRunning = (s: BreakStatus, now: number): boolean =>
  s.state !== "off" && now - s.at < STATUS_STALE_MS;
