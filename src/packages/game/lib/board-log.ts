/* The board log (SPEC.md Board log): short lines about what happened in the game, derived from history on every load and
   never stored as a collection. Each line has a day, a kind, a stable code (`what`) for agents and a plain sentence for
   people. Lines about a resident carry its id and its name as of that line's day. A hint line passes on something the
   daily routine wrote for the board (a riddle). */
import { dateOfDayNumber, dayNumber } from "./day-history.ts";

type DateString = string;

export type BoardLogKind = "good" | "warning" | "loss" | "hint";
export type BoardLogWhat =
  | "fullRing"
  | "eggHatched"
  | "phaseGained"
  | "biomeFinished"
  | "eggAtRisk"
  | "hungry"
  | "sulking"
  | "blightRising"
  | "eggLost"
  | "residentMovedOn"
  | "residentDied"
  | "phaseLost"
  | "growthLost"
  | "riddle";

export interface BoardLogLine {
  date: DateString;
  kind: BoardLogKind;
  what: BoardLogWhat;
  text: string;
  resident?: { id: string; name: string | null };
}

/** Kind per code, and the order lines of one day are listed in. */
const KIND_OF: Readonly<Record<BoardLogWhat, BoardLogKind>> = {
  fullRing: "good",
  eggHatched: "good",
  phaseGained: "good",
  biomeFinished: "good",
  eggAtRisk: "warning",
  hungry: "warning",
  sulking: "warning",
  blightRising: "warning",
  eggLost: "loss",
  residentMovedOn: "loss",
  residentDied: "loss",
  phaseLost: "loss",
  growthLost: "loss",
  riddle: "hint",
};
const ORDER = Object.keys(KIND_OF) as BoardLogWhat[];

/** Days of log the board writes to checks/game_status.log, today included. */
export const BOARD_LOG_DAYS = 14;

export const logLine = (
  date: DateString,
  what: BoardLogWhat,
  text: string,
  resident?: BoardLogLine["resident"],
): BoardLogLine =>
  resident
    ? { date, kind: KIND_OF[what], what, text, resident }
    : { date, kind: KIND_OF[what], what, text };

/** A riddle the daily routine wrote (checks/riddles), on the day it was written: phase 0 is a new biome's first. */
export const riddleLine = (riddle: {
  biome: number;
  phase: number;
  text: string;
  date: DateString;
}): BoardLogLine =>
  logLine(
    riddle.date,
    "riddle",
    `Riddle for ${riddle.phase ? `phase ${String(riddle.phase + 1)}` : `biome ${String(riddle.biome + 1)}`}: “${riddle.text}”`,
  );

/** Oldest day first; within a day, good, then warnings, then losses, then hints. */
export const sortLog = (lines: BoardLogLine[]): BoardLogLine[] =>
  lines.sort((a, b) =>
    a.date < b.date
      ? -1
      : a.date > b.date
        ? 1
        : ORDER.indexOf(a.what) - ORDER.indexOf(b.what),
  );

/** The lines of the last `days` days up to today (today included). */
export function recentLog(
  lines: readonly BoardLogLine[],
  today: DateString,
  days = BOARD_LOG_DAYS,
): BoardLogLine[] {
  const from = dateOfDayNumber(dayNumber(today) - (days - 1));
  return lines.filter((line) => line.date >= from && line.date <= today);
}

type ResidentNames =
  readonly { name: string; date: DateString }[] | null | undefined;
/* oldest first; names given the same day keep the order they were stored in (newest last) */
const byDay = (names: ResidentNames): { name: string; date: DateString }[] =>
  [...(names ?? [])].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );

/** A resident's name as of a day: the newest name given on or before it (names hold the board day each was given). */
export function nameOn(names: ResidentNames, date: DateString): string | null {
  let name: string | null = null;
  for (const entry of byDay(names)) if (entry.date <= date) name = entry.name;
  return name;
}

/** A resident's name now and the one it had before (`was`, for "Steve (was Jeff)"); null when it has none. */
export function namesNow(names: ResidentNames): {
  name: string | null;
  was: string | null;
} {
  const given = byDay(names).map((entry) => entry.name);
  const name = given.at(-1) ?? null;
  const was =
    given
      .slice(0, -1)
      .reverse()
      .find((earlier) => earlier !== name) ?? null;
  return { name, was };
}
