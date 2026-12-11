/* The daily routine's side of the board (SPEC.md Daily routine, Riddles, Nudges): the queue and the nudge block that go
   into checks/game_status, and the riddles the routine leaves in checks/riddles for the scene's marker and the board log. */
import { daysBetween, type DateString } from "../../dates/index.ts";
import { dateOfInstant } from "../../dates/clock.ts";
import { validateCheckValue, type Riddle } from "../../db/schema.ts";
import type { Ecosystem, RiddleView } from "../../ecosystem/index.ts";
import type { GameState } from "../../game/derive.ts";
import {
  boardNudge,
  boardQueue,
  nextPhase,
  type BoardNudge,
  type BoardQueue,
  type NudgeHabit,
  type NudgeStep,
} from "../../game/index.ts";
import { habitRisk } from "../habit-risk.ts";
import { clock, habitWeekOf, minutesNow } from "../shared/clock.ts";
import { statsOf } from "../shared/habit-weeks.ts";
import { boardRingTally } from "../shared/rings.ts";
import { model, store } from "../shared/state.ts";
import { effectiveDateOf } from "../shared/tasks.ts";
import { childrenByParent, firstCommittedDay } from "../../tasks/index.ts";
import type { BoardTask } from "../board-model.ts";

/** The well-formed riddles in checks/riddles, oldest first; a bad entry is skipped, never the whole list. */
export function storedRiddles(): Riddle[] {
  const value = store.get("checks", "riddles")?.value;
  return Array.isArray(value)
    ? value.filter(
        (entry): entry is Riddle => !validateCheckValue("riddles", [entry]),
      )
    : [];
}

/** The riddles as the board log takes them: each on the board day it was written. */
export const riddleLogInput = (): {
  biome: number;
  phase: number;
  text: string;
  date: DateString;
}[] =>
  storedRiddles().map((riddle) => ({
    biome: riddle.biome,
    phase: riddle.phase,
    text: riddle.text.trim(),
    date: dateOfInstant(riddle.written_at),
  }));

/** The newest riddle for what comes next, as the scene's marker shows it; null when none is stored for it. */
export function currentRiddle(g: GameState): RiddleView | null {
  const next = nextPhase(g.reef);
  const found = storedRiddles()
    .filter(
      (riddle) => riddle.biome === next.biome && riddle.phase === next.phase,
    )
    .pop();
  return found
    ? {
        label: next.phase
          ? `Riddle for phase ${String(next.phase + 1)}`
          : "Riddle for the next biome",
        text: found.text.trim(),
      }
    : null;
}

/** The queue; with the Ecosystem on, null until its models have loaded (the queue would read as empty without them). */
export function statusQueue(
  g: GameState,
  ecosystem: Ecosystem | null,
  gardenNeeds: number,
): BoardQueue | null {
  const stock = ecosystem ? ecosystem.stock(g.reef.biome, g.reef.phase) : null;
  if (ecosystem && !stock) return null;
  return boardQueue({
    reef: g.reef,
    stock,
    residents: g.residents.list,
    exoticOwed: g.eggs.exoticOwed,
    riddles: storedRiddles(),
    gardenNeeds,
  });
}

/** The next open step of the oldest open task broken into steps (SPEC.md Nudges): the earliest-dated one. */
export function nextStep(): NudgeStep | null {
  const byParent = childrenByParent(model.tasks);
  const openUnder = (id: string): BoardTask[] =>
    (byParent.get(id) ?? []).filter((t) => !t.done);
  const since = (t: BoardTask): string =>
    firstCommittedDay({
      eff: effectiveDateOf(t) || null,
      days: t.days,
      since: t.since,
    }) ?? "9999";
  const parents = model.tasks
    .filter((p) => !p.done && openUnder(p.id).length)
    .sort((a, b) => since(a).localeCompare(since(b)) || a.created - b.created);
  for (const parent of parents) {
    const step = openUnder(parent.id)
      .filter((t) => !openUnder(t.id).length)
      .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))[0];
    if (step)
      return {
        title: step.title,
        of: parent.title,
        minutes: step.timeBox,
        due: step.due,
      };
  }
  return null;
}

/** The nudge block now: today's ring, the egg and residents (with the Ecosystem on) and the habits the board marks at risk. */
export function statusNudge(
  g: GameState,
  ecosystemShown: boolean,
  nameOf: (id: string) => string | null,
): BoardNudge {
  const minute = minutesNow(),
    daysLeft = 7 - daysBetween(habitWeekOf(clock.today), clock.today);
  const habits = model.habits.flatMap((habit): NudgeHabit[] => {
    const stats = statsOf(habit),
      risk = habitRisk(habit, stats, daysLeft, minute);
    return risk.low
      ? [
          {
            name: habit.name,
            daily: habit.daily,
            need: Math.max(
              1,
              habit.floor - (habit.daily ? stats.today : stats.week),
            ),
            last: risk.last,
          },
        ]
      : [];
  });
  const ring = boardRingTally()[clock.today];
  return boardNudge({
    today: clock.today,
    hour: Math.floor(minute / 60),
    ring: ring?.committed ? ring : null,
    egg: ecosystemShown ? g.eggs.today : null,
    residents: ecosystemShown ? g.residents : null,
    biome: g.reef.biome,
    nameOf,
    habits,
    nextStep: nextStep(),
    now: Date.now(),
  });
}

/** checks/game_status values compared for a change: `updated_at` stamps say when, not what. */
export const statusKey = (value: unknown): string =>
  JSON.stringify(value, (field, entry: unknown) =>
    field === "updated_at" ? undefined : entry,
  );
