/* Each day's ring as the board shows it (SPEC.md Ring %, Frozen days): a day before today with a frozen result
   (day_results) shows that, today and unfrozen days are counted from the tasks. Freezing: once the store is ready the board
   writes day_results/<day> for every day before today, from the game start on, that has none. It freezes only from data
   the db confirmed after the last of those days ended (a saved copy, or a page that slept through midnight with its
   listeners quiet, re-reads first), and writes a day only after reading from the db that no device froze it yet. */
import { dateOfInstant, settledToday } from "../../dates/clock.ts";
import type { DateString } from "../../dates/index.ts";
import {
  daysToFreeze,
  type DayResult,
  type GameTask,
} from "../../game/derive.ts";
import { pacedRings, paceOn, type PacedRing } from "../../game/index.ts";
import { leavesOf, type CommittedTask } from "../../tasks/index.ts";
import type { BoardTask } from "../board-model.ts";
import { boardTimeUndecided } from "./board-time.ts";
import { clock } from "./clock.ts";
import { model, modelRevision, store } from "./state.ts";
import { effectiveDateOf } from "./tasks.ts";

/** The board day a task was finished; null while open. */
export const doneDateOf = (
  t: Pick<BoardTask, "done" | "doneAt">,
): DateString | null => (t.done && t.doneAt ? dateOfInstant(t.doneAt) : null);
/** The board's tasks as the game and the ring tally read them: leaves only, since a task with steps under it is a
    container that never counts (SPEC.md Task tree). */
export const gameTasks = (): (GameTask & CommittedTask)[] =>
  leavesOf(model.tasks.filter((t) => t.doc.suggested !== true)).map((t) => {
    const doneDate = doneDateOf(t);
    return {
      eff: effectiveDateOf(t),
      done: t.done,
      doneDate,
      days: t.days,
      /* only a finished task can be a quick win, so only it needs its board day of creation */
      created: doneDate && t.created ? dateOfInstant(t.created) : null,
      parent: t.parent,
      since: t.since,
    };
  });

/** day_results by board day. */
export function frozenDays(): Record<DateString, DayResult> {
  const days: Record<DateString, DayResult> = {};
  for (const doc of store.all("day_results"))
    days[doc.id] = {
      committed: doc.committed,
      done: doc.done,
      blight: doc.blight ?? null,
      finishedAge: doc.finished_age ?? null,
      pace: doc.pace ?? null,
      extra: doc.extra ?? null,
    };
  return days;
}

let tallyFor: { revision: number; today: DateString; frozen: number } | null =
  null;
let tallyCache: Record<DateString, PacedRing> = {};

/** Each day's ring with its pace (SPEC.md Ring %): frozen days as frozen, the rest from the tasks. One tally per data
    change and board day, shared by every view that draws a ring. */
export function boardRingTally(): Record<DateString, PacedRing> {
  const frozen = store.all("day_results").length;
  if (
    !tallyFor ||
    tallyFor.revision !== modelRevision.count ||
    tallyFor.today !== clock.today ||
    tallyFor.frozen !== frozen
  ) {
    tallyCache = pacedRings(gameTasks(), clock.today, frozenDays());
    tallyFor = { revision: modelRevision.count, today: clock.today, frozen };
  }
  return tallyCache;
}

/** Today's pace, from the days before it (fixed for the day). */
export const todayPace = (
  tally: Readonly<Record<DateString, PacedRing>> = boardRingTally(),
): number => tally[clock.today]?.pace ?? paceOn(tally, clock.today);

/** a re-read from the db at most this often while the loaded data is older than the days to freeze */
const RESYNC_EVERY_MS = 30000;
/** after a refused freeze write, wait this long before trying again */
const RETRY_AFTER_MS = 5 * 60000;
/** the board day the last freeze pass ran for */
let frozenFor: DateString | null = null;
let freezing = false;
let nextResync = 0;
let retryAt = 0;

/** Freezes the closed days that have no result yet (SPEC.md Frozen days). Safe to call on every store change and render. */
export function freezeClosedDays(): void {
  if (
    store.state.status !== "ready" ||
    !store.ready ||
    freezing ||
    boardTimeUndecided()
  )
    return;
  const start = store.get("game_state", "game")?.started;
  if (!start) return;
  const upTo = settledToday();
  if (frozenFor === upTo || Date.now() < retryAt) return;
  /* the data must be what the db held after the last day to freeze ended, not a copy from before it */
  const confirmed = store.confirmedSince();
  if (confirmed == null || dateOfInstant(confirmed) < upTo) {
    if (Date.now() >= nextResync) {
      nextResync = Date.now() + RESYNC_EVERY_MS;
      void store.resync();
    }
    return;
  }
  const days = daysToFreeze({
    today: upTo,
    tasks: gameTasks(),
    start,
    dayResults: frozenDays(),
  });
  frozenFor = upTo;
  freezing = true;
  void (async () => {
    for (const day of days) {
      if (store.get("day_results", day.date)) continue;
      try {
        await store.createIfAbsent("day_results", day.date, {
          committed: day.committed,
          done: day.done,
          blight: day.blight,
          finished_age: day.finishedAge,
          pace: day.pace,
          extra: day.extra,
          created_at: Date.now(),
        });
      } catch (e: unknown) {
        console.warn("[rings] freeze", day.date, e);
        frozenFor = null;
        retryAt = Date.now() + RETRY_AFTER_MS;
        break;
      }
    }
    freezing = false;
  })();
}
