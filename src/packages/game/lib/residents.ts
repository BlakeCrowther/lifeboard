/* Residents (SPEC.md Residents): creatures living in the Ecosystem. Records are stored; hunger and who moved on (or died, in
   hard mode) are derived from the ring history on every load. */
import { RULES, type Rarity } from "./rules.ts";
import type { DayTide } from "./reef.ts";
import { dayNumber } from "./day-history.ts";
import { namesNow } from "./board-log.ts";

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
  /** how it came: 'egg:<day>' for a hatch (it starts as a juvenile), 'arrival:<week>' for one from before eggs */
  source?: string;
  /** every name it was given, with the board day it was given (the board log names it as of each line's day) */
  names?: readonly { name: string; date: DateString }[] | null;
  /** the rarity of the egg it hatched from, or of its species */
  rarity?: Rarity | null | undefined;
}

export interface ResidentDay {
  date: DateString;
  /** null on a day with nothing committed */
  tide: DayTide | null;
  /** the biome the Ecosystem was in at the end of the day */
  biome: number;
  /** the egg that hatched that day, in the biome the day started in; null when the day's egg did not hatch (or it had none) */
  hatched?: { rarity: Rarity; biome: number } | null;
  /** hard mode decides this day's departures (hard-mode.ts): a resident leaving at its close dies */
  hardMode?: boolean;
}

export type ResidentStatus = "living" | "movedOn" | "died" | "livedHere";
export type ResidentMood = "fed" | "hungry" | "sulking";

export interface ResidentFate extends ResidentRecord {
  /** livedHere: its biome finished with it still there */
  status: ResidentStatus;
  /** the day it left: moved on, or died */
  left?: DateString;
  /** hatched from an egg and not yet fed `egg.growDays` days */
  juvenile: boolean;
  /** fed days left before a juvenile grows up; 0 once grown */
  growsIn: number;
  /** its name now and the one before it (namesNow); null while it has none */
  name: string | null;
  was: string | null;
  /** days it was fed (a ring at `resident.fedAt` or more) while it lived in the scene */
  fedDays: number;
  /** times it sulked: each run of hungry days that reached `resident.sulkAt` while it lived in the scene */
  sulks: number;
  /** board days it was with you, first and last included: up to today while living, the day it moved on, or the day its biome finished */
  daysWithYou: number;
  /** a hatch with no stored record yet: `id` is its source, `species` is empty until the board picks one */
  pending?: { rarity: Rarity };
}

export interface Residents {
  /** hungry days in a row, shared by every living resident */
  hunger: number;
  mood: ResidentMood;
  /** every resident ever recorded, oldest first */
  list: ResidentFate[];
  /** the current biome can take another resident */
  room: boolean;
  /** what closing today as it stands would do: the hunger it leaves, who leaves, and whether that one dies (hard mode) */
  atRisk: { hunger: number; leaves: string | null; dies: boolean };
  /** hatches that found their biome full: each left a trinket instead of a resident */
  trinkets: { date: DateString; biome: number }[];
  /** hunger at the end of each day (same index as the days); today's is the hunger so far */
  dailyHunger: number[];
  /** the share of a day's ring that feeds them (resident.fedAt), for what the board shows */
  fedAt: number;
}

export const residentMood = (hunger: number): ResidentMood =>
  hunger >= RULES.resident.sulkAt ? "sulking" : hunger > 0 ? "hungry" : "fed";

/**
 * Walks the days in order; the last one is today and is still open, so it can feed but not starve.
 * A committed day under `resident.fedAt` adds a hungry day; from `resident.leaveAt` each one sends the newest resident away
 * (never on the day it arrived): it moves on, or dies on a day hard mode decides. With nobody living in the current biome
 * there is no hunger.
 * A day's hatch becomes a resident while its biome has room (`resident.cap`), else a trinket.
 */
export function residentFates(
  records: ResidentRecord[],
  days: ResidentDay[],
): Residents {
  const rules = RULES.resident;
  const byArrival = (a: ResidentRecord, b: ResidentRecord): number =>
    a.arrived < b.arrived
      ? -1
      : a.arrived > b.arrived
        ? 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0;
  /* a stored hatch whose day no longer hatched (a task added or unticked after the ring filled) is lost with its egg */
  const unhatched = new Set(
    days.filter((day) => day.hatched === null).map((day) => "egg:" + day.date),
  );
  const kept = records.filter(
    (resident) => !resident.source || !unhatched.has(resident.source),
  );
  const sorted = [...kept].sort(byArrival);
  const sources = new Set(kept.map((resident) => resident.source));
  const pending = new Map<string, Rarity>();
  const trinkets: Residents["trinkets"] = [];
  const fedDays = new Map<string, number>();
  const left = new Map<string, DateString>();
  const died = new Set<string>();
  const livingOn = (day: ResidentDay): ResidentRecord[] =>
    sorted.filter(
      (resident) =>
        resident.biome === day.biome &&
        resident.arrived <= day.date &&
        !left.has(resident.id),
    );
  const newestToLeave = (
    living: ResidentRecord[],
    date: DateString,
  ): ResidentRecord | undefined =>
    living.filter((resident) => resident.arrived < date).pop();
  let hunger = 0;
  let atRisk: Residents["atRisk"] = { hunger: 0, leaves: null, dies: false };
  const dailyHunger: number[] = [];
  /* a sulk is one run of hungry days at sulkAt or more: each resident living through any of its days counts it once */
  let sulkRun = 0;
  const sulkRunOf = new Map<string, number>();
  const sulks = new Map<string, number>();
  days.forEach((day, index) => {
    const closed = index < days.length - 1;
    const source = "egg:" + day.date;
    if (day.hatched && !sources.has(source)) {
      /* a hatch the board has not recorded yet lives from its day on, so the outcome is the same before and after it is stored */
      const hatchBiome = day.hatched.biome;
      const room =
        sorted.filter(
          (resident) =>
            resident.biome === hatchBiome &&
            resident.arrived <= day.date &&
            !left.has(resident.id),
        ).length < rules.cap;
      if (room) {
        sorted.push({
          id: source,
          species: "",
          biome: hatchBiome,
          arrived: day.date,
          source,
        });
        sorted.sort(byArrival);
        pending.set(source, day.hatched.rarity);
      } else trinkets.push({ date: day.date, biome: hatchBiome });
    }
    const living = livingOn(day);
    const hungerBefore = hunger;
    if (day.tide && day.tide.pct >= rules.fedAt)
      for (const resident of living)
        fedDays.set(resident.id, (fedDays.get(resident.id) ?? 0) + 1);
    /* a biome left empty has no hunger, so a resident settling into it starts fed, not mid-streak */
    if (!living.some((resident) => resident.arrived < day.date)) hunger = 0;
    if (!living.length || !day.tide) {
      /* nobody to feed, or nothing committed: no change */
    } else if (day.tide.pct >= rules.fedAt) hunger = 0;
    else if (closed) {
      hunger++;
      const leaver =
        hunger >= rules.leaveAt ? newestToLeave(living, day.date) : undefined;
      if (leaver) left.set(leaver.id, day.date);
      if (leaver && day.hardMode) died.add(leaver.id);
    }
    if (!closed) {
      const starving =
        living.length > 0 && !!day.tide && day.tide.pct < rules.fedAt;
      const leaves =
        (starving && hunger + 1 >= rules.leaveAt
          ? newestToLeave(living, day.date)?.id
          : null) ?? null;
      atRisk = {
        hunger: starving ? hunger + 1 : hunger,
        leaves,
        dies: !!leaves && !!day.hardMode,
      };
    }
    if (hunger >= rules.sulkAt) {
      if (hungerBefore < rules.sulkAt) sulkRun++;
      for (const resident of living) {
        if (sulkRunOf.get(resident.id) === sulkRun) continue;
        sulkRunOf.set(resident.id, sulkRun);
        sulks.set(resident.id, (sulks.get(resident.id) ?? 0) + 1);
      }
    }
    dailyHunger.push(hunger);
  });
  const biome = days[days.length - 1]?.biome ?? 0;
  const today = days[days.length - 1]?.date;
  /* the day a finished biome's residents stopped living in the scene: the day the Ecosystem moved past it */
  const biomeEnd = (resident: ResidentRecord): DateString | undefined =>
    days.find(
      (day) => day.date >= resident.arrived && day.biome > resident.biome,
    )?.date;
  const daysFrom = (
    resident: ResidentRecord,
    until: DateString | undefined,
  ): number =>
    until ? Math.max(0, dayNumber(until) - dayNumber(resident.arrived) + 1) : 0;
  const list = sorted.map((resident): ResidentFate => {
    const leftOn = left.get(resident.id);
    const rarity = pending.get(resident.id);
    const status: ResidentStatus = leftOn
      ? died.has(resident.id)
        ? "died"
        : "movedOn"
      : resident.biome === biome
        ? "living"
        : "livedHere";
    const until =
      leftOn ??
      (status === "livedHere" ? (biomeEnd(resident) ?? today) : today);
    const fed = fedDays.get(resident.id) ?? 0;
    const juvenile =
      !!resident.source?.startsWith("egg:") && fed < RULES.egg.growDays;
    const derived = {
      juvenile,
      growsIn: juvenile ? RULES.egg.growDays - fed : 0,
      fedDays: fed,
      sulks: sulks.get(resident.id) ?? 0,
      daysWithYou: daysFrom(resident, until),
      ...namesNow(resident.names),
      ...(rarity ? { pending: { rarity } } : {}),
    };
    return leftOn
      ? { ...resident, ...derived, status, left: leftOn }
      : { ...resident, ...derived, status };
  });
  const livingCount = list.filter(
    (resident) => resident.status === "living",
  ).length;
  return {
    hunger,
    mood: residentMood(hunger),
    list,
    room: livingCount < rules.cap,
    atRisk,
    trinkets,
    dailyHunger,
    fedAt: rules.fedAt,
  };
}

interface StoredResident {
  id: string;
  source: string;
  names?: readonly { name: string; at: number }[] | null | undefined;
  note?: string | null | undefined;
}

/**
 * One record per source (SPEC.md Residents): two open pages can each store the same hatch, and the record with the smallest
 * id counts. A name or note given to another copy (named on a page that had not yet seen the first) is kept on the one that
 * counts: names from every copy, oldest first; the counted copy's note (null once cleared), else another copy's.
 */
export function oneResidentPerSource<T extends StoredResident>(
  docs: readonly T[],
): T[] {
  const bySource = new Map<string, T[]>();
  for (const doc of [...docs].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  )) {
    const copies = bySource.get(doc.source);
    if (copies) copies.push(doc);
    else bySource.set(doc.source, [doc]);
  }
  return [...bySource.values()].flatMap(([counted, ...copies]) => {
    if (!counted) return [];
    if (!copies.length) return [counted];
    const names = [counted, ...copies].flatMap((doc) => doc.names ?? []);
    const unique = names
      .filter(
        (entry, index) =>
          names.findIndex(
            (other) => other.name === entry.name && other.at === entry.at,
          ) === index,
      )
      .sort((a, b) => a.at - b.at);
    /* a note cleared on the counted copy is null, not absent: it stays cleared */
    const note =
      counted.note !== undefined
        ? counted.note
        : copies.find((doc) => doc.note)?.note;
    return [
      {
        ...counted,
        ...(unique.length ? { names: unique } : {}),
        ...(note !== undefined ? { note } : {}),
      },
    ];
  });
}
