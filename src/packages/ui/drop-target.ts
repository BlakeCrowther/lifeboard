/* Where a task lands when it is dragged into another Today section. Pure. */
import { addDays, type DateString } from "../dates/index.ts";

/** The Today sections a task can be dropped into. Overdue and Slipped are only dragged out of. */
export type DropSection = "today" | "tomorrow" | "week" | "later" | "none";
const SECTIONS: readonly string[] = [
  "today",
  "tomorrow",
  "week",
  "later",
  "none",
];
export const isDropSection = (s: string | undefined): s is DropSection =>
  !!s && SECTIONS.includes(s);

/** The task's dates after the drop. `neighbours` are the effective dates of the rows just above and below where it landed
    (null when there is none or it has no date); This week and Later take the nearer neighbour's date so the list stays
    in date order. A deadline earlier than the new do date is cleared, as when snoozing. */
export function dropDates(
  section: DropSection,
  task: { deadline: DateString | null },
  neighbours: { above: DateString | null; below: DateString | null },
  today: DateString,
): { due_date: DateString | null; deadline_date: DateString | null } {
  if (section === "none") return { due_date: null, deadline_date: null };
  const tomorrow = addDays(today, 1),
    weekEnd = addDays(today, 7);
  const inside = (
    d: DateString | null,
    from: DateString,
    to: DateString | null,
  ): d is DateString => !!d && d >= from && (!to || d <= to);
  const pick = (
    from: DateString,
    to: DateString | null,
    fallback: DateString,
  ): DateString =>
    inside(neighbours.above, from, to)
      ? neighbours.above
      : inside(neighbours.below, from, to)
        ? neighbours.below
        : fallback;
  const due =
    section === "today"
      ? today
      : section === "tomorrow"
        ? tomorrow
        : section === "week"
          ? pick(addDays(today, 2), weekEnd, addDays(today, 2))
          : pick(addDays(weekEnd, 1), null, addDays(weekEnd, 1));
  return {
    due_date: due,
    deadline_date: task.deadline && task.deadline < due ? null : task.deadline,
  };
}

/** `order` with `id` moved to just before `before`, or else just after `after`, or else to the end. Pure. */
export function placeBeside(
  order: readonly string[],
  id: string,
  before: string | null,
  after: string | null,
): string[] {
  const rest = order.filter((x) => x !== id),
    b = before ? rest.indexOf(before) : -1,
    a = after ? rest.indexOf(after) : -1,
    at = b >= 0 ? b : a >= 0 ? a + 1 : rest.length;
  rest.splice(at, 0, id);
  return rest;
}
