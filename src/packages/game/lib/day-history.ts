/* The days the game scores, from task history and frozen days (SPEC.md Frozen days). A day before today with a frozen
   result is scored from it alone, so editing, deleting, re-dating or late-ticking tasks can't change a past day. Today
   is never frozen. Days are plain integers (days since 1970-01-01). */
import { firstCommittedDay } from "../../tasks/index.ts";
import { blight } from "./reef.ts";
import { paceOn, pacedRings, type DayResult, type PacedRing } from "./pace.ts";

export type { DayResult } from "./pace.ts";

type DateString = string;

export interface GameTask {
  /** due-or-deadline date */
  eff?: DateString | null;
  done: boolean;
  doneDate?: DateString | null;
  /** committed days */
  days?: DateString[] | undefined;
  /** the board date it was created (quick wins) */
  created?: DateString | null | undefined;
  /** tasks.parent_id */
  parent?: string | null | undefined;
  /** tasks.age_from (a step's inherited age start) */
  since?: DateString | null | undefined;
}

/** One closed day, as it would be frozen now. */
export interface ClosedDay extends Required<
  Pick<DayResult, "committed" | "done">
> {
  date: DateString;
  blight: number;
  finishedAge: number;
  pace: number;
  extra: number;
}

export interface DayHistoryInput {
  today: DateString;
  tasks: GameTask[];
  sessions?: { h: string; date: DateString }[];
  /** the game begins this day at 0; earlier history is ignored */
  start?: DateString | null;
  /** frozen days by board day */
  dayResults?: Readonly<Record<DateString, DayResult>> | null;
}

export const MS_PER_DAY = 864e5;
/** a board day, 'YYYY-MM-DD' */
export const BOARD_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** day number (days since 1970-01-01) of a date */
export const dayNumber = (date: DateString): number =>
  Math.round(
    Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) /
      MS_PER_DAY,
  );
export const dateOfDayNumber = (day: number): DateString =>
  new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
/** the furthest back the game looks */
export const HISTORY_DAYS = 365;

export function dayHistory(input: DayHistoryInput) {
  const today = dayNumber(input.today);
  const start = input.start ? dayNumber(input.start) : null;
  const notBeforeStart = (day: number): number =>
    start != null ? Math.max(day, start) : day;
  const tasks = input.tasks
    .filter(
      (task) =>
        start == null ||
        !(task.done && task.doneDate && dayNumber(task.doneDate) < start),
    )
    .map((task) =>
      task.eff && start != null && !task.done && dayNumber(task.eff) < start
        ? { ...task, eff: dateOfDayNumber(start) }
        : task,
    );
  const frozen = input.dayResults ?? {};
  const rings = pacedRings(
    input.tasks.map((task) => ({
      eff: task.eff ?? null,
      doneDate: task.done && task.doneDate ? task.doneDate : null,
      days: task.days,
      created: task.created ?? null,
      parent: task.parent ?? null,
      since: task.since ?? null,
    })),
    input.today,
    frozen,
  );
  const frozenOn = (day: number): DayResult | null =>
    day < today ? (frozen[dateOfDayNumber(day)] ?? null) : null;
  const sessions = (input.sessions ?? []).filter(
    (session) =>
      session.date &&
      session.date <= input.today &&
      (start == null || dayNumber(session.date) >= start),
  );

  let first = today;
  for (const task of tasks) {
    if (task.done && task.doneDate)
      first = Math.min(first, dayNumber(task.doneDate));
    if (task.eff) {
      const due = dayNumber(task.eff);
      if (due <= today) first = Math.min(first, due);
    }
  }
  for (const session of sessions)
    first = Math.min(first, dayNumber(session.date));
  /* a frozen day with nothing on it doesn't start the history, so freezing the empty days after the game start leaves
     the first day (and the dates and day counts measured from it) where the tasks put it */
  for (const [date, result] of Object.entries(frozen)) {
    if (
      BOARD_DAY.test(date) &&
      date < input.today &&
      (result.committed > 0 || result.done > 0)
    )
      first = Math.min(first, dayNumber(date));
  }
  first = Math.max(notBeforeStart(first), today - HISTORY_DAYS);

  /* age = days since first committed, counted from the game start at the earliest */
  const ageAt = (task: GameTask, day: number): number => {
    const firstCommitted = firstCommittedDay({
      eff: task.eff ?? null,
      days: task.days,
      since: task.since ?? null,
    });
    return firstCommitted && dayNumber(firstCommitted) < day
      ? day - notBeforeStart(dayNumber(firstCommitted))
      : 0;
  };
  /* blight at the end of a day: tasks open then, by their age that day */
  const neglect = tasks.map((task) => {
    const firstCommitted = firstCommittedDay({
      eff: task.eff ?? null,
      days: task.days,
      since: task.since ?? null,
    });
    return {
      first: firstCommitted ? notBeforeStart(dayNumber(firstCommitted)) : null,
      closed: task.done
        ? task.doneDate
          ? dayNumber(task.doneDate)
          : -Infinity
        : Infinity,
    };
  });
  const liveBlight = (day: number): number =>
    blight(
      neglect
        .filter(
          (task) => task.first != null && task.first < day && task.closed > day,
        )
        .map((task) => day - (task.first as number)),
    );
  /* the oldest task finished each day, by its age that day */
  const finishedAge: Record<number, number> = {};
  for (const task of tasks) {
    if (!task.done || !task.doneDate) continue;
    const day = dayNumber(task.doneDate);
    finishedAge[day] = Math.max(finishedAge[day] ?? 0, ageAt(task, day));
  }
  const ringAt = (day: number): PacedRing | null =>
    rings[dateOfDayNumber(day)] ?? null;

  return {
    today,
    start,
    first,
    tasks,
    sessions,
    notBeforeStart,
    /** the day's ring, paced: frozen for a past day that has one, else from the tasks */
    ringOn: ringAt,
    blightOn: (day: number): number => {
      const frozenBlight = frozenOn(day)?.blight;
      return typeof frozenBlight === "number" ? frozenBlight : liveBlight(day);
    },
    finishedAgeOn: (day: number): number => {
      const frozenAge = frozenOn(day)?.finishedAge;
      return typeof frozenAge === "number"
        ? frozenAge
        : (finishedAge[day] ?? 0);
    },
    /** closed days from the game start (within HISTORY_DAYS) with no frozen result yet, as they stand now */
    unfrozen: (): ClosedDay[] => {
      if (start == null) return [];
      const days: ClosedDay[] = [];
      for (
        let day = Math.max(start, today - HISTORY_DAYS);
        day < today;
        day++
      ) {
        const date = dateOfDayNumber(day);
        if (frozen[date]) continue;
        const ring = ringAt(day);
        days.push({
          date,
          committed: ring?.committed ?? 0,
          done: ring?.done ?? 0,
          pace: ring?.pace ?? paceOn(rings, date),
          extra: ring?.extra ?? 0,
          blight: liveBlight(day),
          finishedAge: finishedAge[day] ?? 0,
        });
      }
      return days;
    },
  };
}

/** The closed days to freeze now: every day before today, from the game start on, that has no frozen result. */
export const daysToFreeze = (input: DayHistoryInput): ClosedDay[] =>
  dayHistory(input).unfrozen();
