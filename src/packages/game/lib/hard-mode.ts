/* Hard mode (SPEC.md Residents, "Hard mode"): opt-in. With it on, a resident that would move on dies instead. The switch is
   kept as a history in checks/ui_prefs.hardMode ([{ on, from }], oldest first) so switching never changes the past: each
   entry decides the departures from the close of its `from` day on, and a switch made today takes effect from tomorrow, so
   tonight keeps the setting the day started with. */
import { BOARD_DAY, dateOfDayNumber, dayNumber } from "./day-history.ts";

type DateString = string;

export interface HardModeEntry {
  on: boolean;
  /** the first board day whose departures it decides */
  from: DateString;
}

const isEntry = (entry: unknown): entry is HardModeEntry =>
  !!entry &&
  typeof entry === "object" &&
  typeof (entry as HardModeEntry).on === "boolean" &&
  typeof (entry as HardModeEntry).from === "string" &&
  BOARD_DAY.test((entry as HardModeEntry).from);

/** The history in a checks/ui_prefs value, oldest first (entries from the same day keep their stored order, newest last).
    Anything unreadable is left out, so hard mode stays off where it can't be read. */
export function hardModeHistoryOf(prefs: unknown): HardModeEntry[] {
  const raw =
    prefs && typeof prefs === "object"
      ? (prefs as { hardMode?: unknown }).hardMode
      : undefined;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isEntry)
    .map((entry) => ({ on: entry.on, from: entry.from }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/** Whether a resident leaving at the close of `date` dies: the newest entry from that day or before says on. */
export function hardModeOn(
  history: readonly HardModeEntry[] | null | undefined,
  date: DateString,
): boolean {
  let on = false;
  for (const entry of history ?? []) if (entry.from <= date) on = entry.on;
  return on;
}

/** The stored history (checks/ui_prefs.hardMode as the db holds it, read just before the write) once the owner switches on
    `today`. Built on the stored array, not on this page's copy, so an entry another device stored is never dropped; it
    keeps the stored order and every entry it can't read, and removes only readable entries from tomorrow on, which
    have decided nothing yet (switching back the same day). */
export function switchHardMode(
  stored: unknown,
  on: boolean,
  today: DateString,
): unknown[] {
  const raw: unknown[] = Array.isArray(stored) ? stored : [];
  const from = dateOfDayNumber(dayNumber(today) + 1);
  const kept = raw.filter((entry) => !isEntry(entry) || entry.from < from);
  return hardModeOn(hardModeHistoryOf({ hardMode: kept }), from) === on
    ? kept
    : [...kept, { on, from }];
}

/** What the switch shows: the newest choice, even before it takes effect. */
export const hardModeChosen = (history: readonly HardModeEntry[]): boolean =>
  history.at(-1)?.on ?? false;
