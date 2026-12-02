/* Each day's ring as the board shows it (SPEC.md Ring %, Frozen days): a day before today with a frozen result
   (day_results) shows that, today and unfrozen days are counted from the tasks. Freezing: once the store is ready the board
   writes day_results/<day> for every day before today, from the game start on, that has none. A loaded doc is never
   rewritten; two devices freezing the same day at once write the same id (create is a set), and the later write stands. */
import { dateOfInstant } from '../../dates/clock.ts';
import type { DateString } from '../../dates/index.ts';
import { daysToFreeze, type DayResult, type GameTask } from '../../game/derive.ts';
import { ringTally, type RingDay } from '../../tasks/index.ts';
import { boardTimeUndecided } from './board-time.ts';
import { clock } from './clock.ts';
import { model, store } from './state.ts';
import { effectiveDateOf } from './tasks.ts';

/** The board's tasks as the game reads them. */
export const gameTasks = (): GameTask[] => model.tasks.map((t) => ({ eff: effectiveDateOf(t), done: t.done, doneDate: t.done && t.doneAt ? dateOfInstant(t.doneAt) : null, days: t.days }));

/** day_results by board day. */
export function frozenDays(): Record<DateString, DayResult> {
  const days: Record<DateString, DayResult> = {};
  for (const doc of store.all('day_results')) days[doc.id] = { committed: doc.committed, done: doc.done, blight: doc.blight ?? null, finishedAge: doc.finished_age ?? null };
  return days;
}

export function boardRingTally(): Record<DateString, RingDay> {
  const tally = ringTally(gameTasks().map((t) => ({ eff: t.eff ?? null, doneDate: t.doneDate ?? null, days: t.days })));
  for (const [date, result] of Object.entries(frozenDays())) if (date < clock.today) tally[date] = { committed: result.committed, done: result.done };
  return tally;
}

/** the board day the last freeze pass ran for */
let frozenFor: DateString | null = null;
export function freezeClosedDays(): void {
  if (store.state.status !== 'ready' || !store.ready || frozenFor === clock.today || boardTimeUndecided()) return;
  const start = store.get('game_state', 'game')?.started;
  if (!start) return;
  frozenFor = clock.today;
  for (const day of daysToFreeze({ today: clock.today, tasks: gameTasks(), start, dayResults: frozenDays() })) {
    if (store.get('day_results', day.date)) continue;
    store.create('day_results', { committed: day.committed, done: day.done, blight: day.blight, finished_age: day.finishedAge, created_at: Date.now() }, undefined, day.date)
      .catch((e: unknown) => { console.warn('[rings] freeze', day.date, e); });
  }
}
