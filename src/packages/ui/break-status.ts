/* Lifeboard Break's status.json as the board reads it (Settings → Break, shared/break-app.ts). Pure, so tests reach it. */

/** Kept in step with break/desktop/src/control.ts (StatusDoc, STATUS_STALE_MS). */
const STATUS_STALE_MS = 90_000;
export interface BreakStatus {
  state: "work" | "break" | "paused" | "away" | "off";
  minutesLeft: number | null;
  pausedUntil: number | null;
  workMinutes: number;
  breakMinutes: number;
  login: boolean | null;
  launch: [string, string];
  at: number;
}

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
    !["work", "break", "paused", "away", "off"].includes(state) ||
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
    login: typeof r["login"] === "boolean" ? r["login"] : null,
    launch: [String(launch[0]), String(launch[1])],
    at,
  };
}

export const breakRunning = (s: BreakStatus, now: number): boolean =>
  s.state !== "off" && now - s.at < STATUS_STALE_MS;
