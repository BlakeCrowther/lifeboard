/* What the loaded models hold for the board's queue (SPEC.md Daily routine): which biomes biomes.json has, the current biome's
   species pool, and the scenery the current and next phase list that the roster lacks. The game package turns this into the
   queue; here it is read from the manifests. Pure: no three.js, no DOM. */
import type { ModelStock } from "../../game/index.ts";
import { biomeRoster, type Biome, type Roster } from "./manifests.ts";
import { PHASES, sceneryPlan } from "./phases.ts";

export type { ModelStock };

/** `biomes` null = biomes.json did not load. `phase` is the current one (0-based); the next is the phase after it, or the
    next biome's first on the final phase. The pool is the biome's own roster creatures by exact id, never wrapped round
    the list as the scene's biome is. */
export function modelStock(
  roster: Roster,
  biomes: Biome[] | null,
  biome: number,
  phase: number,
  phases = PHASES,
): ModelStock {
  const entry = (id: number): Biome | undefined =>
    biomes?.find((candidate) => candidate.id === id);
  const current = entry(biome);
  /* with no biomes.json the scene is the default reef (water); a biome it lacks has no medium yet */
  const medium = current ? current.medium || "water" : biomes ? "" : "water";
  const pool = biomeRoster(roster, biome, medium).map((creature) => ({
    id: creature.id,
    rarity: creature.rarity ?? null,
  }));
  const built = new Set(roster.scenery.map((piece) => piece.id));
  const wanted: ModelStock["scenery"] = [];
  const want = (
    id: string | undefined,
    at: number,
    phaseOf: number | null,
  ): void => {
    if (id && !built.has(id) && !wanted.some((piece) => piece.id === id))
      wanted.push({ id, biome: at, phase: phaseOf });
  };
  const listed = (at: number, phaseOf: number): void => {
    const found = entry(at);
    if (!found) return;
    for (const piece of sceneryPlan(found, phases)?.entries ?? [])
      if (piece.phases[0] <= phaseOf && phaseOf <= piece.phases[1])
        want(piece.id, at, phaseOf);
  };
  listed(biome, phase);
  if (phase + 1 < phases) listed(biome, phase + 1);
  else listed(biome + 1, 0);
  want(current?.neglect?.blight, biome, null);
  return {
    biomes: biomes ? biomes.map((found) => found.id) : null,
    pool,
    scenery: wanted,
  };
}
