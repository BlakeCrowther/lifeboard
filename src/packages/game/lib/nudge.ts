/* The nudge block (SPEC.md Nudges): what can still be done today and what it would save, for a Claude session that nudges
   the owner off the board (the board-nudge skill). The board writes it to checks/game_status.nudge when it changes; a reader
   checks `day` and `updated_at` before trusting it. Pure. */
import { ringTarget, type RingCount } from "../../tasks/index.ts";
import { RULES, type Rarity } from "./rules.ts";
import {
  duskWarning,
  sulkTonight,
  tasksToFeed,
  type DuskWarning,
} from "./dusk.ts";
import type { Egg, EggOutcome } from "./eggs.ts";
import type { Residents } from "./residents.ts";

type DateString = string;

/** A habit whose floor is still open in its warning window (the board's habit tiles). */
export interface NudgeHabit {
  name: string;
  daily: boolean;
  /** sessions still needed to meet the floor (today for a daily habit, this week otherwise) */
  need: number;
  /** its final chance: a daily habit's evening, a weekly habit's last day */
  last: boolean;
}

export interface BoardNudge {
  /** the board day these facts are for */
  day: DateString;
  /** today's ring: target = what closes it (the pace, or committed when smaller); left = still to finish to close it */
  tasks: { committed: number; done: number; target: number; left: number };
  /** today's egg; null with none today or the Ecosystem off. atRisk: still waiting, so it is lost if today ends as it stands */
  egg: { rarity: Rarity; outcome: EggOutcome; atRisk: boolean } | null;
  /** null with the Ecosystem off */
  residents: {
    living: number;
    /** hungry days in a row so far */
    hunger: number;
    /** the hunger today leaves if it ends as it stands */
    hungerTonight: number;
    /** tasks still to finish today to feed them */
    toFeed: number;
    /** who leaves tonight if today ends as it stands; dies: it dies rather than moves on (hard mode), as the dusk warning says */
    leavesTonight: { id: string; name: string | null; dies: boolean } | null;
    /** they sulk tomorrow if today ends as it stands (start, or go on sulking), as the dusk warning says; null when they don't */
    sulk: DuskWarning["sulk"];
  } | null;
  /** the dusk warning at the time of writing, and the hours it turns amber and red (recompute it from the clock) */
  dusk: { level: "amber" | "red" | null; warnAt: number; lastChanceAt: number };
  habits: NudgeHabit[];
  /** the next open step of the oldest task broken into steps; null with none */
  nextStep: NudgeStep | null;
  /** something above can still be done today */
  actionable: boolean;
  /** when the board wrote these facts (ms) */
  updated_at: number;
}

export interface NudgeStep {
  title: string;
  /** the task it was broken out of */
  of: string;
  /** its time box, minutes */
  minutes: number | null;
  /** its day; null with none */
  due: DateString | null;
}

export interface NudgeInput {
  today: DateString;
  /** the board's local hour now */
  hour: number;
  /** today's ring; null with nothing committed */
  ring: RingCount | null;
  /** today's egg; null with none or the Ecosystem off */
  egg: Egg | null;
  /** null with the Ecosystem off */
  residents: Residents | null;
  /** the current biome */
  biome: number;
  /** a resident's name now */
  nameOf: (id: string) => string | null;
  /** habits at risk now (the board's habitRisk) */
  habits: NudgeHabit[];
  nextStep?: NudgeStep | null;
  now: number;
}

export function boardNudge(input: NudgeInput): BoardNudge {
  const ring = input.ring ?? { committed: 0, done: 0 };
  const target = ringTarget(ring);
  const left = Math.max(0, target - ring.done);
  const residents = input.residents;
  const atRisk = residents?.atRisk ?? { hunger: 0, leaves: null, dies: false };
  const living = residents
    ? residents.list.filter(
        (resident) =>
          resident.status === "living" && resident.biome === input.biome,
      ).length
    : 0;
  const egg = input.egg
    ? {
        rarity: input.egg.rarity,
        outcome: input.egg.outcome,
        atRisk: input.egg.outcome === "waiting",
      }
    : null;
  const nudgeResidents = residents
    ? {
        living,
        hunger: residents.hunger,
        hungerTonight: atRisk.hunger,
        toFeed:
          ring.committed > 0 && living > 0
            ? tasksToFeed(ring, atRisk.hunger)
            : 0,
        leavesTonight: atRisk.leaves
          ? {
              id: atRisk.leaves,
              name: input.nameOf(atRisk.leaves),
              dies: atRisk.dies,
            }
          : null,
        sulk: living > 0 ? sulkTonight(residents.hunger, atRisk.hunger) : null,
      }
    : null;
  const dusk = duskWarning(input.hour, input.ring, atRisk);
  return {
    day: input.today,
    tasks: {
      committed: ring.committed,
      done: ring.done,
      target,
      left,
    },
    egg,
    residents: nudgeResidents,
    dusk: {
      level: dusk?.level ?? null,
      warnAt: RULES.tide.warnAt,
      lastChanceAt: RULES.tide.lastChanceAt,
    },
    habits: input.habits,
    nextStep: input.nextStep ?? null,
    actionable: left > 0 || input.habits.length > 0,
    updated_at: input.now,
  };
}
