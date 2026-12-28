/* The daily egg (SPEC.md Daily egg): one a day with tasks committed, hatching into a resident when the ring fills.
   Derived from the ring history and a seed per day, so every load agrees. */
import { RULES, type Rarity } from "./rules.ts";
import type { DayTide } from "./reef.ts";

type DateString = string;

export interface EggDay {
  date: DateString;
  /** null on a day with nothing committed */
  tide: DayTide | null;
  /** the biome and bleaching the day started in */
  biome: number;
  bleached: boolean;
  /** age in days (since first committed) of the oldest task finished that day; 0 when none */
  finishedAge: number;
}

export type EggOutcome = "waiting" | "hatched" | "lost";

export interface Egg {
  date: DateString;
  biome: number;
  rarity: Rarity;
  /** waiting only today, while the ring is not full */
  outcome: EggOutcome;
}

/** Chance of a rare egg after `streak` full-ring days in a row; `aged` when an old task was finished the day before. */
export const rareEggChance = (streak: number, aged: boolean): number =>
  Math.min(
    RULES.egg.rareMax,
    RULES.egg.rareChance + RULES.egg.streakBonus * streak,
  ) + (aged ? RULES.egg.agedBonus : 0);

/**
 * One entry per day, in order (the last day is today and still open): the day's egg, or null when it had none
 * (before `from`, nothing committed, or the day started bleached). An egg's rarity is fixed by the days before it;
 * `roll(date)` is that day's draw, 0..1. Exotic eggs are limited to `egg.exoticPerBiome` hatched in a biome.
 */
export function eggsOf(
  days: EggDay[],
  from: DateString | null,
  roll: (date: DateString) => number,
): (Egg | null)[] {
  const rules = RULES.egg;
  let streak = 0;
  let exoticsHatched = 0;
  let biome = -1;
  let before: EggDay | null = null;
  return days.map((day, index): Egg | null => {
    if (day.biome !== biome) {
      biome = day.biome;
      exoticsHatched = 0;
    }
    const agedBy = before?.finishedAge ?? 0;
    before = day;
    let egg: Egg | null = null;
    if (from != null && day.date >= from && day.tide && !day.bleached) {
      const exotic =
        agedBy >= rules.agedExotic && exoticsHatched < rules.exoticPerBiome;
      const rarity: Rarity = exotic
        ? "exotic"
        : roll(day.date) < rareEggChance(streak, agedBy >= rules.agedRare)
          ? "rare"
          : "common";
      const open = index === days.length - 1;
      egg = {
        date: day.date,
        biome: day.biome,
        rarity,
        outcome: day.tide.full ? "hatched" : open ? "waiting" : "lost",
      };
      if (egg.outcome === "hatched" && rarity === "exotic") exoticsHatched++;
    }
    /* the streak the next day's egg sees: days with nothing committed pause it */
    if (day.tide) streak = day.tide.full ? streak + 1 : 0;
    return egg;
  });
}

/**
 * The current biome is owed an exotic species: an exotic egg was laid in it (any outcome), or a task `egg.agedExotic`+ days
 * old was finished today so tomorrow's egg is exotic, while fewer than `egg.exoticPerBiome` exotics have hatched there.
 * `days` and `eggs` are eggsOf's input and output; the last day is today.
 */
export function exoticOwed(
  days: readonly EggDay[],
  eggs: readonly (Egg | null)[],
  biome: number,
  from: DateString | null,
): boolean {
  const today = days[days.length - 1];
  if (!today || from == null) return false;
  const here = eggs.filter(
    (egg): egg is Egg => egg?.biome === biome && egg.rarity === "exotic",
  );
  if (
    here.filter((egg) => egg.outcome === "hatched").length >=
    RULES.egg.exoticPerBiome
  )
    return false;
  return here.length > 0 || today.finishedAge >= RULES.egg.agedExotic;
}

/**
 * The species an egg hatches: one from the biome's pool of that rarity that no resident has been (living, moved on or
 * dead), else a species of another rarity no resident has been. Never a species that has already hatched: with none
 * left it returns null, and the hatch waits as "Settling in" until the routine adds a species (the board's queue asks
 * for one). `pick` is 0..1. Null with an empty pool.
 */
export function hatchSpecies(
  pool: { id: string; rarity?: string | null }[],
  rarity: Rarity,
  hatched: string[],
  pick: number,
): string | null {
  const fresh = pool.filter((species) => !hatched.includes(species.id));
  const same = fresh.filter(
    (species) => (species.rarity ?? "common") === rarity,
  );
  const from = same.length ? same : fresh;
  return (
    from[Math.min(from.length - 1, Math.floor(pick * from.length))]?.id ?? null
  );
}
