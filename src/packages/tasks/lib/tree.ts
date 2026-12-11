/* The task tree (SPEC.md Task tree): every task can sit under one parent (tasks.parent_id), at most TREE_DEPTH levels
   deep. A task with tasks under it is a container: it has no do date, never counts toward a ring, and closes when
   everything under it is done. Only leaves are doable. UI words: project (top level with children) › task › step. */
import { addDays, daysBetween, type DateString } from "../../dates/index.ts";

/** Levels a tree may have: project › task › step. */
export const TREE_DEPTH = 3;

export interface TreeTask {
  id: string;
  parent: string | null;
  done: boolean;
}

/** Tasks by parent id, in the order given. */
export function childrenByParent<T extends TreeTask>(
  tasks: readonly T[],
): Map<string, T[]> {
  const byParent = new Map<string, T[]>();
  for (const task of tasks)
    if (task.parent) {
      const list = byParent.get(task.parent);
      if (list) list.push(task);
      else byParent.set(task.parent, [task]);
    }
  return byParent;
}

/** The tasks that are not containers: the only ones that count toward a ring, the game or age. */
export function leavesOf<T extends TreeTask>(tasks: readonly T[]): T[] {
  const parents = new Set(tasks.map((task) => task.parent));
  return tasks.filter((task) => !parents.has(task.id));
}

/** 1 for a top-level task; a parent missing from `tasks` ends the walk. */
export function depthOf<T extends TreeTask>(
  task: T,
  byId: ReadonlyMap<string, T>,
): number {
  let depth = 1;
  for (
    let parent = task.parent ? byId.get(task.parent) : undefined;
    parent && depth < TREE_DEPTH + 2;
    parent = parent.parent ? byId.get(parent.parent) : undefined
  )
    depth++;
  return depth;
}

/** The containers that close or reopen when `changed` is ticked or unticked: each ancestor whose children are now all
    done (close) or not (reopen), nearest first. `done` is read from `tasks` as they stand after the change. */
export function containerChanges<T extends TreeTask>(
  changed: T,
  tasks: readonly T[],
): { id: string; done: boolean }[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const byParent = childrenByParent(tasks);
  const changes: { id: string; done: boolean }[] = [];
  const state = new Map<string, boolean>();
  const doneOf = (task: T): boolean => state.get(task.id) ?? task.done;
  for (
    let parent = changed.parent ? byId.get(changed.parent) : undefined;
    parent;
    parent = parent.parent ? byId.get(parent.parent) : undefined
  ) {
    const allDone = (byParent.get(parent.id) ?? []).every(doneOf);
    if (allDone === parent.done) break;
    state.set(parent.id, allDone);
    changes.push({ id: parent.id, done: allDone });
  }
  return changes;
}

/** Days to put `count` steps on, from `today` (SPEC.md Break into steps): before a deadline one a day ending the day
    before it, stacked when it is today or tomorrow, else one every `gap` days. A day whose `load` (tasks already on it)
    is at `pace` passes its step to the next day under it. */
export function spaceSteps(
  count: number,
  today: DateString,
  opts: {
    deadline?: DateString | null;
    pace: number;
    load?: (date: DateString) => number;
    gap?: number;
  },
): DateString[] {
  const deadline =
    opts.deadline && opts.deadline >= today ? opts.deadline : null;
  const room = deadline ? daysBetween(today, deadline) : Infinity;
  const added = new Map<DateString, number>();
  const loadOn = (date: DateString): number =>
    (opts.load?.(date) ?? 0) + (added.get(date) ?? 0);
  const days: DateString[] = [];
  for (let i = 0; i < count; i++) {
    let date: DateString;
    if (deadline && room < 2) date = i === count - 1 ? deadline : today;
    else if (deadline && room >= count)
      date = addDays(
        today,
        Math.floor((i * (room - 1)) / Math.max(1, count - 1)),
      );
    else if (deadline) date = addDays(today, Math.min(i, room - 1));
    else date = addDays(today, i * (opts.gap ?? 2));
    /* a full day passes its step on, but never past the deadline or before the step before it */
    const floor = days[days.length - 1] ?? today;
    if (date < floor) date = floor;
    while (
      loadOn(date) >= opts.pace &&
      (!deadline || date < deadline) &&
      daysBetween(today, date) < 60
    )
      date = addDays(date, 1);
    added.set(date, (added.get(date) ?? 0) + 1);
    days.push(date);
  }
  return days;
}
