/* Residents (SPEC.md Residents): creatures living in the Ecosystem. Records are stored; hunger and who moved on are derived
   from the ring history on every load. */
import { RULES } from './rules.ts';
import type { DayTide } from './reef.ts';

type DateString = string;

/** A stored resident: one creature that settled in a biome. */
export interface ResidentRecord {
  id: string;
  /** the creature model it is (roster id) */
  species: string;
  /** index of the biome it settled in */
  biome: number;
  /** the board day it settled; hunger counts for it from this day on */
  arrived: DateString;
}

export interface ResidentDay {
  date: DateString;
  /** null on a day with nothing committed */
  tide: DayTide | null;
  /** the biome the Ecosystem was in at the end of the day */
  biome: number;
}

export type ResidentStatus = 'living' | 'movedOn' | 'livedHere';
export type ResidentMood = 'fed' | 'hungry' | 'sulking';

export interface ResidentFate extends ResidentRecord {
  /** livedHere: its biome finished with it still there */
  status: ResidentStatus;
  /** the day it moved on */
  left?: DateString;
}

export interface Residents {
  /** hungry days in a row, shared by every living resident */
  hunger: number;
  mood: ResidentMood;
  /** every resident ever recorded, oldest first */
  list: ResidentFate[];
  /** the current biome can take another resident */
  room: boolean;
  /** what closing today as it stands would do: the hunger it leaves, and who moves on */
  atRisk: { hunger: number; leaves: string | null };
}

export const residentMood = (hunger: number): ResidentMood => (hunger >= RULES.resident.sulkAt ? 'sulking' : hunger > 0 ? 'hungry' : 'fed');

/**
 * Walks the days in order; the last one is today and is still open, so it can feed but not starve.
 * A committed day under `resident.fedAt` adds a hungry day; from `resident.leaveAt` each one sends the newest resident away
 * (never on the day it arrived). With nobody living in the current biome there is no hunger.
 */
export function residentFates(records: ResidentRecord[], days: ResidentDay[]): Residents {
  const rules = RULES.resident;
  const sorted = [...records].sort((a, b) => (a.arrived < b.arrived ? -1 : a.arrived > b.arrived ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const left = new Map<string, DateString>();
  const livingOn = (day: ResidentDay): ResidentRecord[] => sorted.filter((resident) => resident.biome === day.biome && resident.arrived <= day.date && !left.has(resident.id));
  const newestToLeave = (living: ResidentRecord[], date: DateString): ResidentRecord | undefined => living.filter((resident) => resident.arrived < date).pop();
  let hunger = 0;
  let atRisk: Residents['atRisk'] = { hunger: 0, leaves: null };
  days.forEach((day, index) => {
    const closed = index < days.length - 1;
    const living = livingOn(day);
    /* a biome left empty has no hunger, so a resident settling into it starts fed, not mid-streak */
    if (!living.some((resident) => resident.arrived < day.date)) hunger = 0;
    if (!living.length || !day.tide) { /* nobody to feed, or nothing committed: no change */ }
    else if (day.tide.pct >= rules.fedAt) hunger = 0;
    else if (closed) {
      hunger++;
      const leaver = hunger >= rules.leaveAt ? newestToLeave(living, day.date) : undefined;
      if (leaver) left.set(leaver.id, day.date);
    }
    if (!closed) {
      const starving = living.length > 0 && !!day.tide && day.tide.pct < rules.fedAt;
      atRisk = { hunger: starving ? hunger + 1 : hunger, leaves: (starving && hunger + 1 >= rules.leaveAt ? newestToLeave(living, day.date)?.id : null) ?? null };
    }
  });
  const biome = days[days.length - 1]?.biome ?? 0;
  const list = sorted.map((resident): ResidentFate => {
    const leftOn = left.get(resident.id);
    return leftOn ? { ...resident, status: 'movedOn', left: leftOn } : { ...resident, status: resident.biome === biome ? 'living' : 'livedHere' };
  });
  const livingCount = list.filter((resident) => resident.status === 'living').length;
  return { hunger, mood: residentMood(hunger), list, room: livingCount < rules.cap, atRisk };
}
