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
  /** every lesson, whatever its state */
  total: number;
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
  /** cards in the next 7 days, against room for 7 × capacity */
  weekCards: number;
  /** the week fills under rules.lowFill of its room, or nothing is active: time to add a source */
  low: boolean;
  bySource: Record<string, PoolSource>;
}

const emptySource = (): PoolSource => ({
  fresh: 0,
  learning: 0,
  graduated: 0,
  dropped: 0,
  total: 0,
  reviewsLeft: 0,
  lastDay: null,
});

/** How full the lesson pool is (SPEC.md Lessons "Pool"): plays every feeding forward with buildDeck and answerLesson,
    passing every card, so the numbers are the most the pool can give. intervalsOf: a source's own intervals, if any;
    todayRoom: cards today's feedings still have room for (default the whole day). */
export function poolStats(
  lessons: Lesson[],
  day: number,
  intervalsOf: (sourceId: string | number) => number[] | undefined = () =>
    undefined,
  rules: Pick<
    LessonRules,
    "feedings" | "perFeeding" | "intervals" | "lowFill"
  > = RULES.lessons,
  todayRoom?: number,
  horizon = 14,
): PoolStats {
  const capacity =
    Math.max(1, rules.feedings | 0) * Math.max(0, rules.perFeeding | 0);
  const total = emptySource(),
    bySource: Record<string, PoolSource> = {};
  /* the pool's totals and its source's, counted together */
  const both = (lesson: Lesson): PoolSource[] => [
    total,
    (bySource[String(lesson.sourceId)] ??= emptySource()),
  ];
  const live: Lesson[] = [];
  for (const lesson of lessons) {
    const key =
      lesson.state === "graduated"
        ? "graduated"
        : lesson.state === "dropped"
          ? "dropped"
          : lesson.level > 0
            ? "learning"
            : "fresh";
    for (const s of both(lesson)) {
      s[key]++;
      s.total++;
    }
    if (lesson.state === "active") live.push({ ...lesson });
  }
  const perDay: number[] = [];
  /* a deck only shrinks the active set, so this ends; the cap guards an empty room (perFeeding 0) */
  for (
    let d = day;
    live.some((l) => l.state === "active") && d < day + 3650;
    d++
  ) {
    const deck = buildDeck(
      live,
      d,
      d === day ? Math.min(capacity, todayRoom ?? capacity) : capacity,
    );
    if (d < day + horizon) perDay.push(deck.length);
    for (const lesson of deck) {
      for (const s of both(lesson)) {
        s.reviewsLeft++;
        s.lastDay = d;
      }
      answerLesson(
        lesson,
        "advance",
        d,
        intervalsOf(lesson.sourceId) ?? rules.intervals,
      );
    }
  }
  while (perDay.length < horizon) perDay.push(0);
  const weekCards = perDay.slice(0, 7).reduce((a, b) => a + b, 0);
  return {
    ...total,
    perDay,
    capacity,
    weekCards,
    low: !live.length || weekCards < rules.lowFill * 7 * capacity,
    bySource,
  };
}
