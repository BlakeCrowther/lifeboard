/* The pace ring (SPEC.md Ring %): each day closes at its pace, worked out from the days before it, so nothing done today
   moves today's bar. A frozen day keeps the pace it was frozen with; one frozen before paces existed keeps its old ring
   (target = committed). */
import { addDays, daysBetween, type DateString } from "../../dates/index.ts";
import {
  ringTally,
  type CommittedTask,
  type RingDay,
} from "../../tasks/index.ts";
import { RULES } from "./rules.ts";

/** A frozen day (day_results): what it scored when it was over. Missing blight or finishedAge are derived as usual;
    missing pace means it was frozen before paces, so its ring closes at committed. */
export interface DayResult {
  committed: number;
  done: number;
  /** blight it ended with, 0..1 */
  blight?: number | null;
  /** age in days of the oldest task finished on it; 0 when none */
  finishedAge?: number | null;
  /** the day's pace */
  pace?: number | null;
  /** tasks finished past a cap (RingDay.extra) */
  extra?: number | null;
}

export type PacedRing = RingDay & {
  /** null for a day frozen before paces */
  pace: number | null;
};

/** The pace from the days before: median done on committed days, within ring.paceMin..paceMax. */
export function paceOf(
  before: readonly (RingDay | null | undefined)[],
): number {
  const rules = RULES.ring;
  const done = before
    .filter((day): day is RingDay => !!day?.committed)
    .map((day) => day.done)
    .sort((a, b) => a - b);
  if (done.length < rules.paceMinDays) return rules.paceDefault;
  const mid = done.length >> 1;
  const median =
    done.length % 2
      ? (done[mid] as number)
      : ((done[mid - 1] as number) + (done[mid] as number)) / 2;
  return Math.min(rules.paceMax, Math.max(rules.paceMin, Math.round(median)));
}

/** A frozen day as a ring: its stored pace, else its old ring. */
const frozenRing = (result: DayResult): RingDay => ({
  committed: result.committed,
  done: result.done,
  extra: result.extra ?? 0,
  target:
    result.pace != null
      ? Math.min(result.pace, result.committed)
      : result.committed,
});

/** Every day's ring with its pace: frozen days before `today` as frozen, the rest from the tasks. */
export function pacedRings(
  tasks: CommittedTask[],
  today: DateString,
  frozen: Readonly<Record<DateString, DayResult>> = {},
): Record<DateString, PacedRing> {
  const tally = ringTally(tasks, {
    quickWins: RULES.ring.quickWins,
    perParent: RULES.ring.perParent,
  });
  const rings: Record<DateString, PacedRing> = {};
  for (const [date, ring] of Object.entries(tally))
    rings[date] = { ...ring, pace: null };
  for (const [date, result] of Object.entries(frozen))
    if (date < today)
      rings[date] = { ...frozenRing(result), pace: result.pace ?? null };
  /* one pass in date order, with the committed days of the last ring.paceDays days as a sliding window */
  const dates = Object.keys(rings).sort();
  const first = dates[0];
  const window: { day: number; ring: RingDay }[] = [];
  for (const date of dates) {
    const ring = rings[date] as PacedRing;
    const day = first ? daysBetween(first, date) : 0;
    while ((window[0]?.day ?? day) < day - RULES.ring.paceDays) window.shift();
    if (!(date < today && frozen[date])) {
      ring.pace = paceOf(window.map((w) => w.ring));
      ring.target = Math.min(ring.pace, ring.committed);
    }
    if (ring.committed) window.push({ day, ring });
  }
  return rings;
}

/** The pace of `date` from the rings of the ring.paceDays days before it. */
export const paceOn = (
  rings: Readonly<Record<DateString, RingDay>>,
  date: DateString,
): number =>
  paceOf(
    Array.from(
      { length: RULES.ring.paceDays },
      (_, i) => rings[addDays(date, -1 - i)],
    ),
  );
