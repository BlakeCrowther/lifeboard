/* What each biome held, for Grow → Collection (SPEC.md Residents and Daily egg): its residents and the eggs lost while it
   was the current biome. Finished biomes (dioramas) and the current one alike. */
import type { Egg } from './eggs.ts';
import type { ResidentFate } from './residents.ts';

export interface BiomeHistory {
  biome: number;
  /** every resident that settled in it, oldest first: living, moved on or lived here */
  residents: ResidentFate[];
  /** eggs laid there that the day ended short */
  eggsLost: number;
}

/** One entry per biome from the first to `current`, indexed by biome. */
export function biomeHistory(residents: readonly ResidentFate[], eggs: readonly (Egg | null)[], current: number): BiomeHistory[] {
  return Array.from({ length: Math.max(0, current) + 1 }, (_, biome) => ({
    biome,
    residents: residents.filter((resident) => resident.biome === biome),
    eggsLost: eggs.filter((egg) => egg?.biome === biome && egg.outcome === 'lost').length,
  }));
}
