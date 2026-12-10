/* Game state derived from db history on every load (SPEC.md "Derived, not stored"). Pure: the page and node share it.
   Choices where the rules leave the mapping open:
   - Tide day = the Today ring: dayTide from the paced ring (pace.ts), or from the day's frozen result (day_results) for a
     day before today. A day with nothing committed is neutral (null). Days run from the first task/session/frozen date
     (max 365 back) to today.
   - Overdue = open tasks whose effective date < today. Murk adds each open task's weight: 1 when overdue, else a share
     per push (pushCount, counted from the game start). Blight uses each open task's age since it was first committed
     (rescheduling doesn't reset it); tasks without committed days use their current date. A past day's blight counts the
     tasks still on the board that were open at the end of that day.
   - Growth loss applies when a day closes, so today never loses anything while it is still in progress.
   - Arrival this week (the species the daily routine adds to the pool on the night before the week starts) = as rare as
     the week's best egg, else 'common'; none while bleached.
   - Garden: weeks run from the garden start; each habit's plot runs plotWeek on finished weeks only (the current week is
     still open). "Thirsty" = this week below floor with <= need+2 days left (the habit rings' rule).
   - plotWeek's random rolls are seeded from the habit key, so reloads agree.
   - Board log: one line per notable thing a day did (board-log.ts); a growth line sums the day's losses (low ring,
     blight drain, skipped breaks); "blight rising" is a day whose blight went up; a riddle line sits on the day it was written. */
import { pushCount, type RingDay } from "../../tasks/index.ts";
import { RULES, type Rarity } from "./rules.ts";
import {
  newPlot,
  plotWeek,
  rarityOf,
  weekResult,
  type Plant,
  type Seed,
} from "./garden-plots.ts";
import {
  residentFates,
  type ResidentDay,
  type ResidentFate,
  type ResidentRecord,
  type Residents,
} from "./residents.ts";
import { eggsOf, exoticOwed, type Egg, type EggDay } from "./eggs.ts";
import {
  cloudiness,
  dayTide,
  growthLoss,
  murkWeight,
  newReef,
  reefDay,
  type DayTide,
  type Diorama,
  type ReefEvent,
} from "./reef.ts";
import {
  MS_PER_DAY,
  dateOfDayNumber,
  dayHistory,
  dayNumber,
  type DayResult,
  type GameTask,
} from "./day-history.ts";
import {
  logLine,
  nameOn,
  riddleLine,
  sortLog,
  type BoardLogLine,
} from "./board-log.ts";
import { biomeHistory } from "./biome-history.ts";
import { hardModeOn, type HardModeEntry } from "./hard-mode.ts";

type DateString = string;

export type { GameTask } from "./day-history.ts";

export interface GameHabit {
  key: string;
  name: string;
  floor: number;
  target: number;
  /** floor/target are per day */
  daily?: boolean;
  /** created date */
  since?: DateString | null;
}

export interface PlantPool {
  n?: number;
  byBiome?: Record<string, string[]>;
  /** roster plants: plot = habit key, gen = which plant of that plot */
  plants?: Record<
    string,
    { added?: string; plot?: string | null; gen?: number | null }
  >;
}

export interface GameInput {
  today: DateString;
  tasks: GameTask[];
  habits?: GameHabit[];
  sessions?: { h: string; date: DateString }[];
  /** the game begins this day at 0; earlier history is ignored */
  start?: DateString | null;
  /** 0 Sunday .. 6 Saturday; default 1 Monday */
  weekStart?: number;
  breakSkips?: DateString[];
  /** may arrive as a string from checks/break_rules */
  skipCost?: number | string;
  lessonDates?: (DateString | null | undefined)[];
  plantPool?: PlantPool | null;
  /** stored residents; who is hungry or moved on is derived from them and the ring history */
  residents?: ResidentRecord[];
  /** the first day with a daily egg; none are derived without it, so a board from before eggs gets no hatches for its past */
  eggsFrom?: DateString | null;
  /** frozen days (day_results) by board day: a day before today with one is scored from it, never from the tasks */
  dayResults?: Readonly<Record<DateString, DayResult>> | null;
  /** hard mode's history (checks/ui_prefs.hardMode, hard-mode.ts): a resident leaving on a day it decides dies */
  hardMode?: readonly HardModeEntry[] | null;
  /** riddles the daily routine wrote (checks/riddles), each on the board day it was written */
  riddles?:
    | readonly {
        biome: number;
        phase: number;
        text: string;
        date: DateString;
      }[]
    | null;
}

export interface CalendarSeason {
  name: string;
  label: string;
  from: DateString;
  ends: DateString;
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** One SVG species per habit, spread by key hash with no repeats until all are used. */
export const PLANT_SPECIES = [
  "daisy",
  "tulip",
  "sunflower",
  "mushroom",
  "cactus",
  "fern",
  "bonsai",
  "lavender",
] as const;
const hashOf = (text: string): number => {
  let hash = 7;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return hash;
};

/** Lessons: creatures hide after RULES.lessons.hideAfter days with no lesson. Dormant until the first lesson. */
function lessonState(
  dates: GameInput["lessonDates"],
  today: number,
): { daysSince: number | null; hide: boolean } {
  const last = (dates ?? [])
    .filter((date): date is string => !!date)
    .map(dayNumber)
    .filter((day) => day <= today)
    .reduce((a, b) => Math.max(a, b), -Infinity);
  if (!isFinite(last)) return { daysSince: null, hide: false };
  const daysSince = today - last;
  return { daysSince, hide: daysSince >= (RULES.lessons.hideAfter || 3) };
}

const SEASONS = ["winter", "spring", "summer", "fall"] as const;

/** The real season a date falls in (meteorological: Mar-May spring, Jun-Aug summer, Sep-Nov fall, Dec-Feb winter; flipped south). */
export function calendarSeason(
  date: DateString,
  hemisphere: "north" | "south",
): CalendarSeason {
  const [year = 0, month = 1] = date.split("-").map(Number);
  const quarter = Math.floor((month % 12) / 3);
  const name =
    SEASONS[hemisphere === "south" ? (quarter + 2) % 4 : quarter] ?? "winter";
  const startMonth = quarter === 0 ? 12 : quarter * 3;
  const startYear =
    quarter === 0 && month === 12 ? year : quarter === 0 ? year - 1 : year;
  const from = `${String(startYear)}-${String(startMonth).padStart(2, "0")}-01`;
  const endMonth = startMonth + 3 > 12 ? startMonth - 9 : startMonth + 3;
  const endYear = startMonth + 3 > 12 ? startYear + 1 : startYear;
  const ends = dateOfDayNumber(
    dayNumber(`${String(endYear)}-${String(endMonth).padStart(2, "0")}-01`) - 1,
  );
  const label =
    name.charAt(0).toUpperCase() +
    name.slice(1) +
    " " +
    (quarter === 0
      ? `${String(startYear)}–${String(endYear).slice(2)}`
      : String(startYear));
  return { name, label, from, ends };
}

export interface PressedPlant {
  id: string;
  kind: "plant";
  key: string;
  name: string;
  gen: number;
  species: string;
  hi: number;
  from: DateString;
  to: DateString;
  season: string;
  biome: number;
  seed: Seed;
  stage: number;
  stageName: string;
  bloomed: boolean;
  died: boolean;
  score: number;
  sessions: number;
  earned: Required<Seed>;
}

const RARITY_RANK: Record<Rarity, number> = { common: 0, rare: 1, exotic: 2 };
const pct = (share: number): string => String(Math.round(share * 100)) + "%";

/** Board log lines about eggs, hunger and residents moving on or dying. `eggs` and `rings` are by day from `first`. */
function residentLog(
  eggs: readonly (Egg | null)[],
  rings: readonly (RingDay | null)[],
  residents: Residents,
  first: number,
): BoardLogLine[] {
  const log: BoardLogLine[] = [];
  /* a resident's id and its name as of the line's day; a hatch not stored yet has no id of its own, so no reference */
  const residentRef = (
    resident: ResidentFate | undefined,
    date: DateString,
  ): BoardLogLine["resident"] =>
    resident && !resident.pending
      ? { id: resident.id, name: nameOn(resident.names, date) }
      : undefined;
  eggs.forEach((egg, index) => {
    if (!egg) return;
    const ring = rings[index];
    const eggName =
      egg.rarity === "common"
        ? "Egg"
        : egg.rarity.charAt(0).toUpperCase() + egg.rarity.slice(1) + " egg";
    if (egg.outcome === "hatched") {
      const trinket = residents.trinkets.some(
        (entry) => entry.date === egg.date,
      );
      const ref = residentRef(
        residents.list.find(
          (resident) => resident.source === "egg:" + egg.date,
        ),
        egg.date,
      );
      log.push(
        logLine(
          egg.date,
          "eggHatched",
          trinket
            ? `${eggName} hatched with no room left: it left a trinket`
            : `${eggName} hatched${ref?.name ? ": " + ref.name : " into a resident"}`,
          ref,
        ),
      );
    } else if (egg.outcome === "lost")
      log.push(
        logLine(
          egg.date,
          "eggLost",
          `${eggName} lost: the ring ended at ${String(ring?.done ?? 0)} of ${String(ring?.target ?? 0)}`,
        ),
      );
    else if (ring)
      log.push(
        logLine(
          egg.date,
          "eggAtRisk",
          `${eggName} at risk tonight: ${String(ring.target - ring.done)} left to fill the ring`,
        ),
      );
  });
  residents.dailyHunger.forEach((hunger, index) => {
    const date = dateOfDayNumber(first + index);
    const what = hunger >= RULES.resident.sulkAt ? "sulking" : "hungry";
    if (index < residents.dailyHunger.length - 1) {
      if (hunger > (residents.dailyHunger[index - 1] ?? 0))
        log.push(
          logLine(
            date,
            what,
            what === "sulking"
              ? `Residents sulking: ${String(hunger)} hungry days in a row`
              : `Residents hungry: the ring ended under ${pct(RULES.resident.fedAt)}`,
          ),
        );
    } else if (hunger > 0) {
      const leaver = residents.list.find(
        (resident) => resident.id === residents.atRisk.leaves,
      );
      const ref = residentRef(leaver, date);
      const fate = residents.atRisk.dies ? "dies" : "moves on";
      log.push(
        logLine(
          date,
          what,
          `Residents ${what} (${String(hunger)} day${hunger > 1 ? "s" : ""}): half a ring today feeds them${leaver ? `; ${ref?.name ?? "the newest"} ${fate} tonight otherwise` : ""}`,
          ref,
        ),
      );
    }
  });
  for (const resident of residents.list) {
    if (!resident.left) continue;
    const ref = residentRef(resident, resident.left);
    const who = ref?.name ?? "A resident";
    log.push(
      resident.status === "died"
        ? logLine(
            resident.left,
            "residentDied",
            `${who} went hungry too long and died`,
            ref,
          )
        : logLine(
            resident.left,
            "residentMovedOn",
            `${who} went hungry too long and moved on`,
            ref,
          ),
    );
  }
  return log;
}

// The returned shape is read by the garden, ecosystem and ui packages as plain data; its field names are that contract.
export function deriveGame(input: GameInput) {
  const weekStart =
    Number.isInteger(input.weekStart) &&
    (input.weekStart ?? -1) >= 0 &&
    (input.weekStart ?? 7) <= 6
      ? (input.weekStart as number)
      : 1;
  const weekStartDay = (day: number): number =>
    day - ((new Date(day * MS_PER_DAY).getUTCDay() - weekStart + 7) % 7);
  const days = dayHistory(input);
  const {
    today,
    start,
    first,
    tasks,
    sessions,
    ringOn,
    blightOn,
    finishedAgeOn,
  } = days;
  const habits = input.habits ?? [];

  /* ---- reef ---- */
  /* skipped breaks cost growth on their day */
  const skipCost =
    input.skipCost != null ? Number(input.skipCost) : RULES.breaks.skipCost;
  const skipsOn: Record<number, number> = {};
  for (const skip of input.breakSkips ?? []) {
    if (skip && (start == null || dayNumber(skip) >= start)) {
      const day = dayNumber(skip);
      skipsOn[day] = (skipsOn[day] ?? 0) + 1;
    }
  }
  let lost = 0;
  const reef = newReef();
  const events: { date: DateString; ev: ReefEvent[] }[] = [];
  const tides: (DayTide | null)[] = [];
  const rings: (RingDay | null)[] = [];
  const biomeAt: Record<number, number> = {};
  const eggDays: EggDay[] = [];
  const log: BoardLogLine[] = (input.riddles ?? [])
    .filter((riddle) => riddle.date <= input.today)
    .map(riddleLine);
  let blightBefore = blightOn(first - 1);
  for (let day = first; day <= today; day++) {
    const date = dateOfDayNumber(day);
    const ring = ringOn(day);
    const tide = ring?.committed
      ? dayTide(ring.committed, ring.done, ring.target, ring.extra)
      : null;
    const closed = day < today;
    const dayBlight = blightOn(day);
    tides.push(tide);
    rings.push(
      ring?.committed
        ? {
            committed: ring.committed,
            done: ring.done,
            target: ring.target,
            extra: ring.extra,
          }
        : null,
    );
    eggDays.push({
      date,
      tide,
      biome: reef.biome,
      bleached: reef.bleached,
      finishedAge: finishedAgeOn(day),
    });
    const biomeBefore = reef.biome;
    const dayEvents = reefDay(reef, day - first, tide, dayBlight, closed);
    const drained = reef.lost[reef.lost.length - 1] ?? 0;
    const skips = skipsOn[day] ?? 0;
    let skipLoss = 0;
    if (skips && skipCost > 0) {
      const phaseFloor = reef.phase ? (reef.th[reef.phase - 1] ?? 0) : 0;
      const before = reef.pts;
      reef.pts = Math.max(phaseFloor, reef.pts - skips * skipCost);
      skipLoss = before - reef.pts;
      if (day === today) lost += skipLoss;
    }
    if (dayEvents.length) events.push({ date, ev: dayEvents });
    biomeAt[day] = reef.biome;
    /* board log: the ring, phases and Growth this day */
    if (tide?.full && ring)
      log.push(
        logLine(
          date,
          "fullRing",
          `Full ring: ${String(ring.done)} of ${String(ring.target)} done${tide.overflow ? `, ${String(tide.overflow)} more` : ""}`,
        ),
      );
    if (dayEvents.includes("biome"))
      log.push(
        logLine(
          date,
          "biomeFinished",
          `Finished biome ${String(biomeBefore + 1)}: its diorama joined the Collection`,
        ),
      );
    else if (dayEvents.includes("phase"))
      log.push(
        logLine(
          date,
          "phaseGained",
          `Reached phase ${String(reef.phase + 1)} of ${String(RULES.tide.phases)}`,
        ),
      );
    const phasesLost = dayEvents.filter(
      (event) => event === "phaseLost",
    ).length;
    if (phasesLost)
      log.push(
        logLine(
          date,
          "phaseLost",
          `Lost ${phasesLost > 1 ? String(phasesLost) + " phases" : "a phase"}: back to phase ${String(reef.phase + 1)} of ${String(RULES.tide.phases)}`,
        ),
      );
    const lostPts = Math.round(drained + skipLoss);
    if (lostPts > 0) {
      const causes = [
        ...(closed && tide && tide.pct < RULES.tide.lossBelow
          ? [`the ring ended under ${pct(RULES.tide.lossBelow)}`]
          : []),
        ...(closed && dayBlight >= RULES.tide.blightDrainAt
          ? ["blight drained it"]
          : []),
        ...(skipLoss > 0
          ? [`skipped ${skips > 1 ? String(skips) + " breaks" : "a break"}`]
          : []),
      ];
      log.push(
        logLine(
          date,
          "growthLost",
          `Lost ${String(lostPts)} Growth${causes.length ? ": " + causes.join(", ") : ""}`,
        ),
      );
    }
    if (dayBlight > blightBefore)
      log.push(
        logLine(
          date,
          "blightRising",
          `Blight rising to ${pct(dayBlight)}: open tasks ${String(RULES.tide.blightAfter)}+ days old`,
        ),
      );
    blightBefore = dayBlight;
  }
  const eggSeed = input.start ?? "";
  const eggs = eggsOf(eggDays, input.eggsFrom ?? null, (date) =>
    seededRandom(hashOf(eggSeed + date))(),
  );
  const residentDays = eggDays.map((day, index): ResidentDay => {
    const egg = eggs[index];
    return {
      date: day.date,
      tide: day.tide,
      biome: biomeAt[first + index] ?? reef.biome,
      hatched:
        egg?.outcome === "hatched"
          ? { rarity: egg.rarity, biome: egg.biome }
          : null,
      hardMode: hardModeOn(input.hardMode, day.date),
    };
  });
  const residents = residentFates(input.residents ?? [], residentDays);
  for (const resident of residents.list) {
    if (!resident.left) continue;
    const event = resident.status === "died" ? "residentDied" : "residentLeft";
    const sameDay = events.find((entry) => entry.date === resident.left);
    if (sameDay) sameDay.ev.push(event);
    else events.push({ date: resident.left, ev: [event] });
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  log.push(...residentLog(eggs, rings, residents, first));
  sortLog(log);
  const thisWeek = weekStartDay(today);
  const weekTides = tides.slice(
    Math.max(0, tides.length - (today - thisWeek + 1)),
  );
  const open = tasks.filter((task) => !task.done);
  const overdueCount = open.filter(
    (task) => task.eff && dayNumber(task.eff) < today,
  ).length;
  const startDate = start != null ? dateOfDayNumber(start) : "";
  const murkWeights = open.map((task) =>
    murkWeight(
      !!task.eff && dayNumber(task.eff) < today,
      pushCount({
        eff: task.eff ?? null,
        days: task.days?.filter((date) => date >= startDate),
      }),
    ),
  );
  const pushedCount = open.filter(
    (task, index) =>
      !(task.eff && dayNumber(task.eff) < today) &&
      (murkWeights[index] ?? 0) > 0,
  ).length;
  /* the species the daily routine adds to the biome's pool on the night before the week starts: as rare as the best egg hatched this week */
  const weekEggs = eggs
    .slice(Math.max(0, eggs.length - (today - thisWeek + 1)))
    .filter((egg): egg is Egg => egg?.outcome === "hatched");
  const arrival = weekEggs.reduce<Rarity>(
    (best, egg) =>
      RARITY_RANK[egg.rarity] > RARITY_RANK[best] ? egg.rarity : best,
    "common",
  );
  const recentEggs = eggs.slice(-14).filter((egg): egg is Egg => egg !== null);
  const todayTide = tides[tides.length - 1] ?? null;

  /* ---- garden ---- */
  /* with a start date the garden opens that day: its first (partial) week is scored like a new habit's, and days before
     the start are never misses. A habit added later gets its plot in the week it was created. */
  const gardenStart = start == null ? null : weekStartDay(start);
  const waiting = start != null && today < start;
  const gardenSessions =
    gardenStart == null
      ? sessions
      : sessions.filter((session) => dayNumber(session.date) >= gardenStart);
  const firstWeek =
    gardenStart ??
    (gardenSessions.length
      ? weekStartDay(
          Math.min(...gardenSessions.map((session) => dayNumber(session.date))),
        )
      : thisWeek);
  const weeksDone = waiting
    ? 0
    : Math.max(0, Math.round((thisWeek - firstWeek) / 7));
  const daysLeft = 7 - (today - thisWeek);
  const meta = input.plantPool?.plants ?? {};
  const biomeOn = (day: number): number =>
    biomeAt[day] ?? (day < first ? 0 : reef.biome);
  const hemisphere = RULES.garden.hemisphere;
  const stages = RULES.garden.stages;
  /* a plant's species: the roster plant made for it (plot + gen), else the plot's SVG species */
  const speciesCount = PLANT_SPECIES.length;
  const used = new Set<string>();
  const speciesOf: Record<string, string> = {};
  for (const habit of habits) {
    if (used.size >= speciesCount) used.clear();
    let index =
      ((hashOf(habit.key) % speciesCount) + speciesCount) % speciesCount;
    while (used.has(PLANT_SPECIES[index] ?? ""))
      index = (index + 1) % speciesCount;
    const species = PLANT_SPECIES[index] ?? "daisy";
    used.add(species);
    speciesOf[habit.key] = species;
  }
  const madeFor: Record<string, string> = {};
  for (const id of Object.keys(meta).sort()) {
    const plant = meta[id];
    if (plant?.plot != null && plant.gen != null)
      madeFor[`${plant.plot}#${String(plant.gen)}`] = id;
  }
  const speciesFor = (key: string, gen: number): string =>
    madeFor[`${key}#${String(gen)}`] ?? speciesOf[key] ?? "daisy";
  const history: PressedPlant[] = [];
  const plots = habits.map((habit, habitIndex) => {
    const perWeek: Record<number, number> = {};
    const perDay: Record<number, number> = {};
    for (const session of gardenSessions) {
      if (session.h !== habit.key) continue;
      const day = dayNumber(session.date);
      const week = weekStartDay(day);
      perWeek[week] = (perWeek[week] ?? 0) + 1;
      perDay[day] = (perDay[day] ?? 0) + 1;
    }
    /* daily habits: a day below the floor kills the plant that week; otherwise the week is scored on its total vs 7x floor/target */
    /* days before the habit existed never count as misses (it can be planted mid-week) */
    const born = Math.max(
      habit.since ? dayNumber(habit.since) : -Infinity,
      start ?? -Infinity,
    );
    const missedIn = (week: number, upto: number): boolean => {
      for (
        let day = Math.max(week, born);
        day < Math.min(week + 7, upto);
        day++
      )
        if ((perDay[day] ?? 0) < habit.floor) return true;
      return false;
    };
    const daysIn = (week: number): number => week + 7 - Math.max(week, born);
    const resultOf = (week: number) =>
      habit.daily
        ? missedIn(week, week + 7)
          ? "died"
          : weekResult(
              perWeek[week] ?? 0,
              daysIn(week) * habit.floor,
              daysIn(week) * habit.target,
            )
        : weekResult(perWeek[week] ?? 0, habit.floor, habit.target);
    const random = seededRandom(hashOf(habit.key));
    /* planted in the week it was created: that partial week is scored against the full floor; a miss leaves the seed waiting */
    const since = habit.since
      ? Math.max(firstWeek, weekStartDay(dayNumber(habit.since)))
      : firstWeek;
    const plot = newPlot();
    let sown = since;
    let sessionsSinceSown = 0;
    for (let week = since; week < thisWeek && !waiting; week += 7) {
      const grewFrom = plot.plant.seed;
      sessionsSinceSown += perWeek[week] ?? 0;
      const result = resultOf(week);
      const finished = plotWeek(
        plot,
        result,
        (week - firstWeek) / 7,
        random,
        habit.daily && result === "died" ? { rest: 0 } : undefined,
      );
      if (finished) {
        const gen = plot.gen - 1;
        history.push({
          id: `plant-${habit.key}-g${String(gen)}`,
          kind: "plant",
          key: habit.key,
          name: habit.name,
          gen,
          species: speciesFor(habit.key, gen),
          hi: habitIndex,
          from: dateOfDayNumber(sown),
          to: dateOfDayNumber(week + 6),
          season: calendarSeason(dateOfDayNumber(sown), hemisphere).name,
          biome: biomeOn(sown),
          seed: grewFrom,
          stage: finished.died ? 0 : 4,
          stageName: finished.died ? "seed" : "bloom",
          bloomed: finished.bloomed,
          died: finished.died,
          score: finished.score,
          sessions: sessionsSinceSown,
          earned: finished.seed,
        });
        sown = week + 7;
        sessionsSinceSown = 0;
      }
    }
    const plant: Plant = plot.plant;
    const week = perWeek[thisWeek] ?? 0;
    const todayCount = perDay[today] ?? 0;
    /* a daily habit that missed a day earlier this week: its growing plant is dead now; the next seed goes in when the week starts */
    const doomed =
      !waiting &&
      !!habit.daily &&
      plot.rest < 0 &&
      plant.alive &&
      plant.stage > 0 &&
      missedIn(thisWeek, today);
    const need = habit.daily
      ? Math.max(1, habit.floor) - todayCount
      : Math.max(1, habit.floor) - week;
    const showing = doomed
      ? "withered"
      : plot.rest > 0
        ? plant.alive
          ? "bloom"
          : "withered"
        : null;
    return {
      key: habit.key,
      name: habit.name,
      gen: plot.gen,
      species: speciesFor(habit.key, plot.gen),
      made: !!madeFor[`${habit.key}#${String(plot.gen)}`],
      sown: dateOfDayNumber(sown),
      biome: biomeOn(sown),
      upcoming: showing
        ? {
            gen: plot.gen + 1,
            made: !!madeFor[`${habit.key}#${String(plot.gen + 1)}`],
            rarity: plant.alive && !doomed ? rarityOf(plant.score) : "common",
            compost: !plant.alive || doomed,
          }
        : null,
      stage: plant.stage,
      stageName: stages[plant.stage],
      alive: plant.alive && !doomed,
      daily: !!habit.daily,
      today: todayCount,
      wilted: !!plant.wilted,
      showing,
      rarity: plant.seed.rarity,
      mutated: !!plant.seed.mutated,
      thirsty:
        !waiting &&
        !showing &&
        plant.alive &&
        plant.stage > 0 &&
        need > 0 &&
        (!!habit.daily || daysLeft <= need + 2),
      week,
      floor: habit.floor,
      target: habit.target,
      seed: plant.seed,
      plant,
      /* this week's floor met: the plant grows a stage when the week closes */
      grows:
        !waiting &&
        !showing &&
        plant.alive &&
        need <= 0 &&
        !(habit.daily && today - thisWeek < 6),
      next: stages[Math.min(4, plant.stage + 1)],
      need: Math.max(0, need),
      waiting,
    };
  });
  history.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0));
  const gardenStats = {
    blooms: history.filter((plant) => plant.bloomed).length,
    withered: history.filter((plant) => plant.died).length,
    rare: history.filter((plant) => plant.earned.rarity === "rare").length,
    exotic: history.filter((plant) => plant.earned.rarity === "exotic").length,
    mutated: history.filter((plant) => plant.earned.mutated).length,
    sessions: gardenSessions.length,
    weeks: weeksDone,
  };
  const season = calendarSeason(input.today, hemisphere);
  return {
    day: today - first,
    today: input.today,
    reef: {
      biome: reef.biome,
      phase: reef.phase,
      phases: RULES.tide.phases,
      pts: reef.pts,
      next: reef.th[reef.phase] ?? null,
      prev: reef.phase ? (reef.th[reef.phase - 1] ?? 0) : 0,
      bleached: reef.bleached,
      from: dateOfDayNumber(first + reef.startDay),
      dioramas: reef.dioramas.map((diorama: Diorama) => ({
        ...diorama,
        from: dateOfDayNumber(first + diorama.start),
        to: dateOfDayNumber(first + diorama.end),
      })),
    },
    todayTide,
    weekTides,
    events,
    /** today's ring (never frozen); null with nothing committed */
    todayRing: rings[rings.length - 1] ?? null,
    /** the board log for the whole history, oldest first (board-log.ts) */
    log,
    lessons: lessonState(input.lessonDates, today),
    breaks: {
      skipsToday: skipsOn[today] ?? 0,
      skipCost,
      lost: Math.round(lost),
      sad: (skipsOn[today] ?? 0) > 0,
    },
    overdue: overdueCount,
    pushed: pushedCount,
    cloudiness: cloudiness(murkWeights),
    blight: blightOn(today),
    /* Growth taken back when yesterday closed, and what today would take if it ended as it stands */
    growth: {
      lostYesterday: Math.round(reef.lost[reef.lost.length - 2] ?? 0),
      atRisk: growthLoss(todayTide, blightOn(today)),
    },
    residents,
    /** what each biome held (residents, eggs lost), by biome index up to the current one, for the Collection */
    biomes: biomeHistory(residents.list, eggs, reef.biome),
    /* today's egg, yesterday's (its shell or its loss shows for a day), the last two weeks for the ring card, and the full-ring run the next egg's odds come from */
    eggs: {
      today: eggs[eggs.length - 1] ?? null,
      yesterday: eggs[eggs.length - 2] ?? null,
      recent: recentEggs,
      /* the current biome's pool should hold an exotic species (the board's queue) */
      exoticOwed: exoticOwed(eggDays, eggs, reef.biome, input.eggsFrom ?? null),
    },
    arrival: reef.bleached ? null : arrival,
    arrivalWeek: dateOfDayNumber(thisWeek),
    season: {
      ...season,
      biome: reef.biome,
      opens: start != null && today < start ? dateOfDayNumber(start) : null,
    },
    start: start != null ? dateOfDayNumber(start) : null,
    plots,
    history,
    gardenStats,
  };
}

export type GameState = ReturnType<typeof deriveGame>;
