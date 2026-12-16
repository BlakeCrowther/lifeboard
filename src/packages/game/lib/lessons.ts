/* Lessons: spaced review decks fed to the Ecosystem's creatures. Days are plain integers. SPEC.md "Lessons". */
import { RULES, type LessonRules } from "./rules.ts";

export interface Lesson {
  id: string | number;
  sourceId: string | number;
  format: string;
  /** rungs climbed so far; 0 = new */
  level: number;
  due: number;
  state: "active" | "dropped" | "graduated";
}

export type LessonAction = "advance" | "wrong" | "again" | "drop" | "skip";

export const newLesson = (
  id: string | number,
  sourceId: string | number,
  format: string,
  day: number,
): Lesson => ({ id, sourceId, format, level: 0, due: day, state: "active" });

/** Due reviews first (oldest due first), then new lessons; at most `size`. */
export function buildDeck(
  lessons: Lesson[],
  day: number,
  size: number = RULES.lessons.perFeeding,
): Lesson[] {
  const due = lessons.filter(
    (lesson) => lesson.state === "active" && lesson.due <= day,
  );
  const reviews = due
    .filter((lesson) => lesson.level > 0)
    .sort((a, b) => a.due - b.due);
  const fresh = due.filter((lesson) => lesson.level === 0);
  return reviews.concat(fresh).slice(0, size);
}

/** Which feeding an hour (0-23, may be fractional) falls in; before dayStart is the first, after dayEnd the last.
    rules: RULES.lessons with any per-board override merged in. */
export function feedingOf(
  hour: number,
  rules: Pick<LessonRules, "feedings" | "dayStart" | "dayEnd"> = RULES.lessons,
): number {
  const feedings = Math.max(1, rules.feedings | 0);
  const span = (rules.dayEnd - rules.dayStart) / feedings;
  return Math.min(
    feedings - 1,
    Math.max(0, Math.floor((hour - rules.dayStart) / span)),
  );
}

/** Applies an answer (mutates and returns the lesson). Graduates after the last interval.
    intervals: the source's own (sources.intervals) when it sets them. */
export function answerLesson(
  lesson: Lesson,
  action: LessonAction,
  day: number,
  intervals: number[] = RULES.lessons.intervals,
): Lesson {
  const intervalAt = (level: number): number =>
    intervals[level] ?? intervals[intervals.length - 1] ?? 1;
  if (action === "drop") lesson.state = "dropped";
  else if (action === "skip") lesson.due = day + 1;
  else if (action === "again")
    lesson.due = day + intervalAt(Math.max(0, lesson.level - 1));
  else if (action === "wrong") {
    lesson.level = Math.max(0, lesson.level - 1);
    lesson.due = day + (lesson.level ? intervalAt(lesson.level - 1) : 1);
  } else if (lesson.level >= intervals.length) lesson.state = "graduated";
  else {
    lesson.level++;
    lesson.due = day + intervalAt(lesson.level - 1);
  }
  return lesson;
}

export const sourceDone = (lessons: Lesson[]): boolean =>
  lessons.every((lesson) => lesson.state !== "active");

/** The rung of the source's ladder a lesson is on: its level, capped at the last rung. */
export const rungOf = (
  level: number | null | undefined,
  rungs: number,
): number => Math.min(level ?? 0, rungs - 1);

export interface PoolSource {
  /** lessons not yet seen (level 0) */
  fresh: number;
  /** seen at least once, still climbing */
  learning: number;
  graduated: number;
  dropped: number;
  /** reviews left until every active lesson graduates, if each is passed when it comes up */
  reviewsLeft: number;
  /** the day of the last review; null when nothing is active */
  lastDay: number | null;
}

export interface PoolStats extends PoolSource {
  /** cards per day for `horizon` days from today, playing every feeding and passing every card */
  perDay: number[];
  /** cards a day the board has room for (feedings × perFeeding) */
  capacity: number;
  /** share of the next 7 days' room the pool fills, 0..1 */
  weekFill: number;
  /** weekFill under rules.lowFill, or nothing active: time to add a source */
  low: boolean;
  bySource: Record<string, PoolSource>;
}

/** How full the lesson pool is (SPEC.md Lessons "Pool"): plays every feeding forward with buildDeck and answerLesson,
    passing every card, so the numbers are the most the pool can give. intervalsOf: a source's own intervals, if any. */
export function poolStats(
  lessons: Lesson[],
  day: number,
  intervalsOf: (sourceId: string | number) => number[] | undefined = () =>
    undefined,
  rules: Pick<
    LessonRules,
    "feedings" | "perFeeding" | "intervals" | "lowFill"
  > = RULES.lessons,
  horizon = 14,
): PoolStats {
  const capacity =
    Math.max(1, rules.feedings | 0) * Math.max(0, rules.perFeeding | 0);
  const bySource: Record<string, PoolSource> = {};
  const sourceOf = (lesson: Lesson): PoolSource =>
    (bySource[String(lesson.sourceId)] ??= {
      fresh: 0,
      learning: 0,
      graduated: 0,
      dropped: 0,
      reviewsLeft: 0,
      lastDay: null,
    });
  const live: Lesson[] = [];
  for (const lesson of lessons) {
    const source = sourceOf(lesson);
    if (lesson.state === "graduated") source.graduated++;
    else if (lesson.state === "dropped") source.dropped++;
    else {
      if (lesson.level > 0) source.learning++;
      else source.fresh++;
      live.push({ ...lesson });
    }
  }
  const perDay: number[] = [];
  /* a deck only shrinks the active set, so this ends; the cap guards an empty room (perFeeding 0) */
  for (
    let d = day;
    live.some((l) => l.state === "active") && d < day + 3650;
    d++
  ) {
    const deck = buildDeck(live, d, capacity);
    if (d < day + horizon) perDay.push(deck.length);
    for (const lesson of deck) {
      const source = sourceOf(lesson);
      source.reviewsLeft++;
      source.lastDay = d;
      answerLesson(
        lesson,
        "advance",
        d,
        intervalsOf(lesson.sourceId) ?? rules.intervals,
      );
    }
  }
  while (perDay.length < horizon) perDay.push(0);
  const sum = (
    key: "fresh" | "learning" | "graduated" | "dropped" | "reviewsLeft",
  ): number => Object.values(bySource).reduce((n, s) => n + s[key], 0);
  const lastDays = Object.values(bySource)
    .map((s) => s.lastDay)
    .filter((d): d is number => d != null);
  const weekFill =
    perDay.slice(0, 7).reduce((a, b) => a + b, 0) / (7 * capacity || 1);
  return {
    fresh: sum("fresh"),
    learning: sum("learning"),
    graduated: sum("graduated"),
    dropped: sum("dropped"),
    reviewsLeft: sum("reviewsLeft"),
    lastDay: lastDays.length ? Math.max(...lastDays) : null,
    perDay,
    capacity,
    weekFill,
    low: !live.length || weekFill < rules.lowFill,
    bySource,
  };
}
