/* Commitment, the ring tally and task age (SPEC.md "Ring %").
   A task is committed to each date in tasks.committed_days; without any, its current effective date stands in. */
import { daysBetween, type DateString } from "../../dates/index.ts";
import { taskState, type TaskDates } from "./task-dates.ts";

export interface CommittedTask {
  /** current effective date (due or deadline), or null */
  eff: DateString | null;
  /** the board date it was finished, or null while open */
  doneDate: DateString | null;
  /** tasks.committed_days */
  days?: DateString[] | undefined;
  /** the board date it was created; a task created and finished the same day, never committed before, is a quick win */
  created?: DateString | null | undefined;
  /** the task it was broken out of (tasks.parent_id) */
  parent?: string | null | undefined;
  /** tasks.age_from: age counts from here when it is earlier than the first commitment (a step keeps its parent's age) */
  since?: DateString | null | undefined;
}

export interface RingDay {
  /** finished that day and counted toward the ring */
  done: number;
  committed: number;
  /** what closes the ring: the smaller of the day's pace and committed; committed when the day has no pace */
  target: number;
  /** finished that day past a cap (quick wins, steps of one parent): not in done or committed, overflow only */
  extra: number;
}

/** Caps on what one day's ring counts (SPEC.md Ring %). Missing = no cap. */
export interface RingCaps {
  /** quick wins (created and finished that day, never committed before) counted a day */
  quickWins?: number;
  /** tasks of one parent counted a day */
  perParent?: number;
}

/** Per date: tasks committed to it not finished before it, plus everything finished on it
    (a task added and finished the same day adds 1 to both sides), less finished tasks past a cap, which go to `extra`.
    `target` is `committed` here; a pace narrows it (game package). */
export function ringTally(
  tasks: CommittedTask[],
  caps: RingCaps = {},
): Record<DateString, RingDay> {
  const tally: Record<DateString, RingDay> = {};
  const dayOf = (date: DateString): RingDay =>
    (tally[date] ??= { done: 0, committed: 0, target: 0, extra: 0 });
  const quickWins: Record<DateString, number> = {};
  const children: Record<string, number> = {};
  for (const task of tasks) {
    if (task.doneDate) {
      const date = task.doneDate;
      const day = dayOf(date);
      const first = firstCommittedDay(task);
      const quick =
        task.created === date && (first == null || first >= date)
          ? (quickWins[date] = (quickWins[date] ?? 0) + 1)
          : 0;
      const sibling = task.parent
        ? (children[`${date} ${task.parent}`] =
            (children[`${date} ${task.parent}`] ?? 0) + 1)
        : 0;
      if (
        quick > (caps.quickWins ?? Infinity) ||
        sibling > (caps.perParent ?? Infinity)
      )
        day.extra++;
      else {
        day.done++;
        day.committed++;
      }
    }
    const committedDays = task.days?.length
      ? task.days
      : task.eff
        ? [task.eff]
        : [];
    for (const date of committedDays)
      if (!task.doneDate || task.doneDate > date) dayOf(date).committed++;
  }
  for (const day of Object.values(tally)) day.target = day.committed;
  return tally;
}

/** A day's ring as a reader may hold it: without a target it closes at committed. */
export type RingCount = Pick<RingDay, "done" | "committed"> &
  Partial<Pick<RingDay, "target" | "extra">>;

/** What closes the day's ring: its target, else committed. */
export const ringTarget = (day: RingCount): number =>
  day.target ?? day.committed;

/** done ÷ target (the pace, or committed when smaller), capped at 1; null when nothing was committed. */
export const ringPercent = (
  day: RingCount | null | undefined,
): number | null => {
  const target = day ? ringTarget(day) : 0;
  return day && target ? Math.min(1, day.done / target) : null;
};

/** Tasks finished past a full ring that day (SPEC.md Overflow); 0 until the ring is full. */
export const ringOverflow = (day: RingCount | null | undefined): number => {
  const target = day ? ringTarget(day) : 0;
  return day && target && day.done >= target
    ? day.done - target + (day.extra ?? 0)
    : 0;
};

/** The first day a task was committed to: its age counts from here, and rescheduling never resets it. A step broken out
    of an older task starts at that task's first day (`since`). */
export function firstCommittedDay(
  task: Pick<CommittedTask, "eff" | "days" | "since">,
): DateString | null {
  const own = task.days?.length
    ? task.days.reduce((earliest, date) => (earliest < date ? earliest : date))
    : (task.eff ?? null);
  return task.since && (!own || task.since < own) ? task.since : own;
}

/** Days since the task was first committed (0 when not yet committed or committed in the future). */
export function taskAge(
  task: Pick<CommittedTask, "eff" | "days" | "since">,
  today: DateString,
): number {
  const first = firstCommittedDay(task);
  return first && first < today ? daysBetween(first, today) : 0;
}

/** Times an open task was pushed: days it was committed to before the day it is due now. Moving it to a day that
    hasn't come yet still counts the day it left behind. */
export const pushCount = (task: Pick<CommittedTask, "eff" | "days">): number =>
  (task.days ?? []).filter((date) => !task.eff || date < task.eff).length;

/** Was the task committed to `date`? */
export const isCommittedOn = (
  task: Pick<CommittedTask, "eff" | "days">,
  date: DateString,
): boolean =>
  task.days?.length ? task.days.includes(date) : task.eff === date;

/** What became of a task a past day missed (SPEC.md "Day statuses"). */
export type MissedTaskStatus =
  | { kind: "done_late" }
  | { kind: "moved"; to: DateString | null }
  | { kind: "overdue" | "slipped"; movedTo: DateString | null };

export function missedTaskStatus(
  task: TaskDates & { done: boolean },
  missedDay: DateString,
  today: DateString,
): MissedTaskStatus {
  if (task.done) return { kind: "done_late" };
  const state = taskState(task, today);
  if (!state.effective) return { kind: "moved", to: null };
  if (state.effective !== missedDay && state.effective >= today)
    return { kind: "moved", to: state.effective };
  return {
    kind: state.overdue ? "overdue" : "slipped",
    movedTo: state.effective !== missedDay ? state.effective : null,
  };
}
