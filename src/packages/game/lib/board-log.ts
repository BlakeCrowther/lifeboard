/* The board log (SPEC.md Board log): short lines about what happened in the game, derived from history on every load and
   never stored as a collection. Each line has a day, a kind, a stable code (`what`) for agents and a plain sentence for
   people. Lines about a resident carry its id and its name as of that line's day. */

type DateString = string;

export type BoardLogKind = 'good' | 'warning' | 'loss';
export type BoardLogWhat =
  | 'fullRing' | 'eggHatched' | 'phaseGained' | 'biomeFinished'
  | 'eggAtRisk' | 'hungry' | 'sulking' | 'blightRising'
  | 'eggLost' | 'residentMovedOn' | 'phaseLost' | 'growthLost';

export interface BoardLogLine {
  date: DateString;
  kind: BoardLogKind;
  what: BoardLogWhat;
  text: string;
  resident?: { id: string; name: string | null };
}

/** Kind per code, and the order lines of one day are listed in. */
const KIND_OF: Readonly<Record<BoardLogWhat, BoardLogKind>> = {
  fullRing: 'good', eggHatched: 'good', phaseGained: 'good', biomeFinished: 'good',
  eggAtRisk: 'warning', hungry: 'warning', sulking: 'warning', blightRising: 'warning',
  eggLost: 'loss', residentMovedOn: 'loss', phaseLost: 'loss', growthLost: 'loss',
};
const ORDER = Object.keys(KIND_OF) as BoardLogWhat[];

/** Days of log the board writes to checks/game_status.log, today included. */
export const BOARD_LOG_DAYS = 14;

export const logLine = (date: DateString, what: BoardLogWhat, text: string, resident?: BoardLogLine['resident']): BoardLogLine =>
  resident ? { date, kind: KIND_OF[what], what, text, resident } : { date, kind: KIND_OF[what], what, text };

/** Oldest day first; within a day, good, then warnings, then losses. */
export const sortLog = (lines: BoardLogLine[]): BoardLogLine[] =>
  lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : ORDER.indexOf(a.what) - ORDER.indexOf(b.what)));

/** The lines of the last `days` days up to today (today included). */
export function recentLog(lines: readonly BoardLogLine[], today: DateString, days = BOARD_LOG_DAYS): BoardLogLine[] {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - (days - 1) * 864e5).toISOString().slice(0, 10);
  return lines.filter((line) => line.date >= from && line.date <= today);
}

/** A resident's name as of a day: the newest name given on or before it (names hold the board day each was given). */
export function nameOn(names: readonly { name: string; date: DateString }[] | null | undefined, date: DateString): string | null {
  let name: string | null = null;
  for (const entry of [...(names ?? [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) if (entry.date <= date) name = entry.name;
  return name;
}
