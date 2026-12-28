/* The board's queue (SPEC.md Daily routine): what the nightly routine has to build before the board needs it. The board
   works it out on load and writes it to checks/game_status.queue; the routine reads it and stops early when it is empty.
   Pure: the models the board has loaded come in as plain data (the ecosystem package reads the manifests). */
import { RULES, asRarity, type Rarity } from "./rules.ts";

/** A biome and one of its phases (0-based, as checks/game_status.phase). */
export interface PhaseRef {
  biome: number;
  phase: number;
}

/** What the loaded models hold, as the ecosystem package reports it for the current biome. */
export interface ModelStock {
  /** ids of the biomes models/biomes.json has; null when it did not load */
  biomes: number[] | null;
  /** the current biome's roster creatures: the species its eggs hatch */
  pool: { id: string; rarity?: string | null }[];
  /** scenery the current and next phase list (and the biome's blight prop, phase null) that the roster lacks */
  scenery: { id: string; biome: number; phase: number | null }[];
}

export interface PoolNeed {
  biome: number;
  /** pool species of each rarity no resident (of any biome) has been, less the hatches still waiting for a species */
  fresh: Record<Rarity, number>;
  /** species of each rarity to build: what the pool keeps (RULES.pool, plus the exotic once owed) less `fresh`, plus one
      for each waiting hatch that found none of its rarity */
  need: Record<Rarity, number>;
  /** every pool species the board counted: a roster creature of the biome not listed here shipped after the queue was
      written, so the routine takes it off `need` instead of building it again */
  species: string[];
}

export interface BoardQueue {
  /** null with the Ecosystem off or its models not loaded */
  pool: PoolNeed | null;
  /** a biome the Ecosystem needs that biomes.json lacks: the current one, or the next on the final phase */
  biome: number | null;
  /** null with the Ecosystem off or its models not loaded */
  scenery: ModelStock["scenery"] | null;
  /** the riddle the board wants written, or null when it is stored (or the Ecosystem is off) */
  riddle: PhaseRef | null;
  /** nothing above is wanted and no garden plot needs a plant */
  empty: boolean;
}

const RARITIES: readonly Rarity[] = ["common", "rare", "exotic"];

/** The phase after the current one: the next phase of this biome, or the next biome's first on the final phase. */
export const nextPhase = (reef: {
  biome: number;
  phase: number;
  phases: number;
}): PhaseRef =>
  reef.phase + 1 < reef.phases
    ? { biome: reef.biome, phase: reef.phase + 1 }
    : { biome: reef.biome + 1, phase: 0 };

/**
 * The current biome's pool against what it keeps. `hatched`: species residents of any biome have (any status);
 * `waiting`: rarities of hatches that have no species yet.
 */
export function poolNeed(
  biome: number,
  pool: ModelStock["pool"],
  hatched: readonly string[],
  waiting: readonly Rarity[],
  exoticOwed: boolean,
): PoolNeed {
  const keep: Record<Rarity, number> = {
    common: RULES.pool.common,
    rare: RULES.pool.rare,
    exotic: exoticOwed ? 1 : 0,
  };
  const fresh = { common: 0, rare: 0, exotic: 0 };
  const need = { common: 0, rare: 0, exotic: 0 };
  const species = [...new Map(pool.map((entry) => [entry.id, entry])).values()];
  for (const entry of species)
    if (!hatched.includes(entry.id)) fresh[asRarity(entry.rarity)]++;
  /* each waiting hatch takes a fresh species of its rarity (hatchSpecies); one with none left adds to need */
  for (const rarity of waiting) {
    if (fresh[rarity]) fresh[rarity]--;
    else need[rarity]++;
  }
  for (const rarity of RARITIES)
    need[rarity] += Math.max(0, keep[rarity] - fresh[rarity]);
  return { biome, fresh, need, species: species.map((entry) => entry.id) };
}

export interface QueueInput {
  reef: { biome: number; phase: number; phases: number };
  /** null with the Ecosystem off or its models not loaded */
  stock: ModelStock | null;
  /** residents of every biome: species, biome and any hatch still waiting for a species */
  residents: readonly {
    species: string;
    biome: number;
    pending?: { rarity: Rarity };
  }[];
  exoticOwed: boolean;
  /** riddles stored in checks/riddles */
  riddles: readonly PhaseRef[];
  /** garden plots waiting for a plant (checks/game_status.garden.needs) */
  gardenNeeds: number;
}

export function boardQueue(input: QueueInput): BoardQueue {
  const { reef, stock } = input;
  if (!stock)
    return {
      pool: null,
      biome: null,
      scenery: null,
      riddle: null,
      empty: input.gardenNeeds === 0,
    };
  /* a species is never hatched twice, in any biome: pools overlap when biomes wrap or share legacy entries */
  const hatched = input.residents
    .filter((resident) => resident.species)
    .map((resident) => resident.species);
  const waiting = input.residents.flatMap((resident) =>
    resident.biome === reef.biome && resident.pending && !resident.species
      ? [resident.pending.rarity]
      : [],
  );
  const pool = poolNeed(
    reef.biome,
    stock.pool,
    hatched,
    waiting,
    input.exoticOwed,
  );
  const next = nextPhase(reef);
  const wantBiomes =
    next.biome === reef.biome ? [reef.biome] : [reef.biome, next.biome];
  const biome = stock.biomes
    ? (wantBiomes.find((id) => !stock.biomes?.includes(id)) ?? null)
    : null;
  const riddle = input.riddles.some(
    (stored) => stored.biome === next.biome && stored.phase === next.phase,
  )
    ? null
    : next;
  const empty =
    !RARITIES.some((rarity) => pool.need[rarity] > 0) &&
    biome == null &&
    !stock.scenery.length &&
    !riddle &&
    input.gardenNeeds === 0;
  return { pool, biome, scenery: stock.scenery, riddle, empty };
}
