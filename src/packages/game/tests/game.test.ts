import { describe, expect, it } from "vitest";
import { addDays } from "../../dates/index.ts";
import {
  RULES,
  blight,
  cloudiness,
  dayTide,
  duskWarning,
  growthLoss,
  hardModeChosen,
  hardModeHistoryOf,
  hardModeOn,
  murkWeight,
  namesNow,
  newPlot,
  oneResidentPerSource,
  newReef,
  phaseThresholds,
  reefDay,
  eggsOf,
  hatchSpecies,
  plotWeek,
  rarityOf,
  rareEggChance,
  recentLog,
  residentFates,
  switchHardMode,
  weekResult,
  type BoardLogLine,
  type DayTide,
  paceOf,
  paceOn,
  pacedRings,
  type EggDay,
  type FinishedPlant,
  type ResidentDay,
  type ResidentRecord,
  type WeekResult,
} from "../index.ts";
import {
  daysToFreeze,
  deriveGame,
  type DayResult,
  type GameHabit,
  type GameTask,
} from "../derive.ts";
import { ringPercent } from "../../tasks/index.ts";

const neverMutates = (): number => 0.99;
/** a day in November 2026 */
const date = (day: number): string => `2026-11-${String(day).padStart(2, "0")}`;

/** Runs a fresh plot through the given week results and returns what it finished with. */
function growPlot(results: WeekResult[]): {
  finished: FinishedPlant | null;
  stage: number;
  score: number;
} {
  const plot = newPlot();
  let finished: FinishedPlant | null = null;
  results.forEach((result, week) => {
    finished = plotWeek(plot, result, week, neverMutates) ?? finished;
  });
  return { finished, stage: plot.plant.stage, score: plot.plant.score };
}

describe("weekResult (SPEC.md week result table)", () => {
  it("scores a week against floor and target", () => {
    expect(weekResult(1, 2, 3)).toBe("died");
    expect(weekResult(2, 2, 3)).toBe("floor");
    expect(weekResult(3, 2, 3)).toBe("target");
    expect(weekResult(4, 2, 3)).toBe("above");
  });
});

describe('garden seeds (SPEC.md "When a plant finishes")', () => {
  // A seed blooms after 4 growing weeks, shows a week, then is pressed.
  it("four floor weeks score 4: a common seed", () => {
    const { finished } = growPlot([
      "floor",
      "floor",
      "floor",
      "floor",
      "floor",
    ]);
    expect(finished).toMatchObject({
      bloomed: true,
      score: 4,
      seed: { rarity: "common" },
    });
  });

  it("two weeks at target make it rare", () => {
    expect(
      growPlot(["target", "target", "floor", "floor", "floor"]).finished,
    ).toMatchObject({ score: 6, seed: { rarity: "rare" } });
  });

  it("one week above target makes it rare", () => {
    expect(
      growPlot(["above", "floor", "floor", "floor", "floor"]).finished,
    ).toMatchObject({ score: 6, seed: { rarity: "rare" } });
  });

  it("exotic needs most weeks above target", () => {
    expect(
      growPlot(["above", "above", "above", "floor", "floor"]).finished,
    ).toMatchObject({ score: 10, seed: { rarity: "exotic" } });
    expect(rarityOf(9)).toBe("rare");
  });

  it("a seed waits through missed weeks; a sprouted plant dies and leaves compost", () => {
    expect(growPlot(["died", "died"]).stage).toBe(0);
    const { finished, stage } = growPlot(["floor", "died", "died"]);
    expect(finished).toMatchObject({
      died: true,
      compost: true,
      seed: { rarity: "common" },
    });
    expect(stage).toBe(1);
  });
});

describe("ecosystem growth", () => {
  it("earns ring % x 10 plus 5 for a full ring", () => {
    expect(ringPercent({ done: 3, committed: 4 })).toBe(0.75);
    expect(dayTide(4, 3)).toEqual({
      pct: 0.75,
      full: false,
      pts: 7.5,
      overflow: 0,
    });
    expect(dayTide(4, 4)).toEqual({ pct: 1, full: true, pts: 15, overflow: 0 });
    expect(dayTide(0, 2)).toBeNull();
  });

  it("grows blight from tasks first committed 4+ days ago, full at 10 such tasks", () => {
    expect(blight([1, 3])).toBe(0);
    expect(blight([3, 4, 12])).toBe(0.2);
    expect(blight(Array.from({ length: 12 }, () => 5))).toBe(1);
  });

  it("fouls the water by 1 per overdue task and about a third per push, up to an overdue task", () => {
    expect(cloudiness([1, 1, 1, 1, 1])).toBe(0.5);
    expect(murkWeight(true, 0)).toBe(1);
    expect(murkWeight(false, 0)).toBe(0);
    expect(murkWeight(false, 1)).toBe(0.34);
    expect(murkWeight(false, 3)).toBe(1);
  });

  it("takes Growth back for a day under 25% and for heavy blight, at most 10 a day", () => {
    expect(growthLoss(dayTide(4, 1), 0)).toBe(0);
    expect(growthLoss(dayTide(5, 1), 0)).toBe(5);
    expect(growthLoss(null, 0.4)).toBe(0);
    expect(growthLoss(null, 0.6)).toBe(3);
    expect(growthLoss(dayTide(5, 0), 1)).toBe(10);
  });

  it("reaches one phase a day and carries the rest", () => {
    const reef = newReef();
    reef.th = [10, 20, 30, 40, 50];
    expect(
      reefDay(reef, 0, { pct: 1, full: true, pts: 25, overflow: 0 }),
    ).toEqual(["phase"]);
    expect(reef).toMatchObject({ phase: 1, pts: 25 });
    expect(reefDay(reef, 1, null)).toEqual(["phase"]);
    expect(reef.phase).toBe(2);
  });

  it("loses a phase when Growth falls under it, never the biome start, and nothing while the day is open", () => {
    const reef = newReef();
    reef.th = [10, 20, 30, 40, 50];
    reefDay(reef, 0, { pct: 1, full: true, pts: 12, overflow: 0 });
    expect(reefDay(reef, 1, dayTide(5, 0), 0, false)).toEqual([]);
    expect(reef.pts).toBe(12);
    expect(reefDay(reef, 2, dayTide(5, 0))).toEqual(["phaseLost"]);
    expect(reef).toMatchObject({ phase: 0, pts: 7 });
    reefDay(reef, 3, dayTide(5, 0), 1);
    expect(reef.pts).toBe(0);
  });

  it("lets an open day reach a phase or finish a biome only on the Growth it would keep at close", () => {
    const today = (pts: number, tide: DayTide, blightShare: number) => {
      const reef = newReef();
      reef.th = [10, 20, 30, 40, 50];
      reef.pts = pts;
      reef.phase = reef.th.filter((threshold) => pts >= threshold).length;
      return { events: reefDay(reef, 1, tide, blightShare, false), reef };
    };
    // 18 + 2 reaches 20, but a ring under 25% takes 5 back tonight
    expect(
      today(18, { pct: 0.2, full: false, pts: 2, overflow: 0 }, 0).events,
    ).toEqual([]);
    // with heavy blight, 46 + 8 would finish the biome now and lose the diorama tomorrow
    expect(
      today(46, { pct: 0.8, full: false, pts: 8, overflow: 0 }, 1).reef
        .dioramas,
    ).toEqual([]);
    // closing the ring makes the phase safe
    expect(
      today(18, { pct: 1, full: true, pts: 15, overflow: 0 }, 0).events,
    ).toEqual(["phase"]);
  });

  it("sizes the next biome from committed days only, never under the pace floor", () => {
    const finish = (tides: (DayTide | null)[]): number[] => {
      const reef = newReef();
      reef.th = [1, 2, 3, 4, 5];
      tides.forEach((tide, day) => reefDay(reef, day, tide));
      expect(reef.biome).toBe(1);
      return reef.th;
    };
    const full = dayTide(1, 1);
    // neutral days between full rings don't lower the pace
    expect(
      finish([full, null, full, null, full, null, full, null, full]),
    ).toEqual(phaseThresholds(15));
    // a slack run after a strong start is held at the floor: the lower of minDaily and 75% of the best pace
    const slack = { pct: 0.3, full: false, pts: 3, overflow: 0 };
    const th = finish([full, ...Array.from({ length: 30 }, () => slack)]);
    expect(th).toEqual(phaseThresholds(RULES.tide.minDaily));
  });
});

describe("deriveGame", () => {
  it("blooms a habit kept at floor for four weeks and presses it the week after", () => {
    // Mondays from 2026-10-05; one session a week, floor 1, target 2
    const sessions = [
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
    ].map((date) => ({ h: "read", date }));
    const game = deriveGame({
      today: "2026-11-11",
      tasks: [],
      habits: [{ key: "read", name: "Read", floor: 1, target: 2 }],
      sessions,
    });
    expect(game.history).toHaveLength(1);
    expect(game.history[0]).toMatchObject({
      bloomed: true,
      score: 4,
      earned: { rarity: "common" },
      from: "2026-10-05",
      to: "2026-11-08",
    });
    expect(game.plots[0]).toMatchObject({ gen: 1, stage: 0 });
  });

  it("counts blight from a task pushed since its first commitment", () => {
    const game = deriveGame({
      today: "2026-11-21",
      tasks: [
        { eff: "2026-11-25", done: false, days: ["2026-11-10", "2026-11-18"] },
      ],
    });
    expect(game.blight).toBe(0.1);
    expect(game.overdue).toBe(0);
  });

  it("keeps murk from a task pushed off its day, whether to today or a day still ahead", () => {
    const murkOf = (task: { eff: string; days: string[] }): number =>
      deriveGame({ today: "2026-11-21", tasks: [{ ...task, done: false }] })
        .cloudiness;
    expect(murkOf({ eff: "2026-11-20", days: ["2026-11-20"] })).toBe(0.1);
    expect(murkOf({ eff: "2026-11-25", days: ["2026-11-20"] })).toBeCloseTo(
      0.034,
    );
    expect(
      murkOf({
        eff: "2026-11-21",
        days: ["2026-11-19", "2026-11-20", "2026-11-21"],
      }),
    ).toBeCloseTo(0.068);
    expect(murkOf({ eff: "2026-11-25", days: [] })).toBe(0);
  });

  it("takes Growth back when a low day closes, not while it is today", () => {
    const tasks = [
      {
        eff: "2026-11-19",
        done: true,
        doneDate: "2026-11-19",
        days: ["2026-11-19"],
      },
      ...Array.from({ length: 5 }, () => ({
        eff: "2026-11-20",
        done: false,
        days: ["2026-11-20"],
      })),
    ];
    const during = deriveGame({ today: "2026-11-20", tasks });
    expect(during.reef.pts).toBe(15);
    expect(during.growth).toMatchObject({ lostYesterday: 0, atRisk: 5 });
    const after = deriveGame({ today: "2026-11-21", tasks });
    expect(after.reef.pts).toBe(10);
    expect(after.growth.lostYesterday).toBe(5);
  });
});

describe("deriveGame: a habit created mid-week (SPEC.md Garden)", () => {
  // weeks start Monday; habits created Wednesday 2026-11-04
  const plotOf = (habit: GameHabit, dates: string[]) =>
    deriveGame({
      today: "2026-11-10",
      start: "2026-11-02",
      tasks: [],
      habits: [habit],
      sessions: dates.map((date) => ({ h: habit.key, date })),
    }).plots[0];
  const weekly: GameHabit = {
    key: "run",
    name: "Run",
    floor: 2,
    target: 3,
    since: "2026-11-04",
  };

  it("sprouts when its first partial week hits the floor", () => {
    expect(plotOf(weekly, ["2026-11-05", "2026-11-06"])?.stageName).toBe(
      "sprout",
    );
  });

  it("leaves the seed waiting, alive, when its first partial week misses the floor", () => {
    expect(plotOf(weekly, ["2026-11-05"])).toMatchObject({
      stageName: "seed",
      alive: true,
    });
  });

  it("does not count days before a daily habit existed as misses", () => {
    const daily: GameHabit = {
      key: "read",
      name: "Read",
      floor: 1,
      target: 1,
      daily: true,
      since: "2026-11-04",
    };
    expect(
      plotOf(daily, [
        "2026-11-04",
        "2026-11-05",
        "2026-11-06",
        "2026-11-07",
        "2026-11-08",
      ])?.stageName,
    ).toBe("sprout");
  });
});

describe("deriveGame: the garden opens on the game start day (SPEC.md Game start)", () => {
  // weeks start Monday; game started Thursday 2026-11-05
  const plotOf = (habit: GameHabit, dates: string[]) =>
    deriveGame({
      today: "2026-11-10",
      start: "2026-11-05",
      tasks: [],
      habits: [habit],
      sessions: dates.map((date) => ({ h: habit.key, date })),
    }).plots[0];

  it("sprouts a habit that hits the floor in the start week", () => {
    expect(
      plotOf({ key: "run", name: "Run", floor: 2, target: 3 }, [
        "2026-11-05",
        "2026-11-07",
      ])?.stageName,
    ).toBe("sprout");
  });

  it("sprouts a habit created after the start, within the start week", () => {
    expect(
      plotOf(
        { key: "run", name: "Run", floor: 2, target: 3, since: "2026-11-06" },
        ["2026-11-06", "2026-11-08"],
      )?.stageName,
    ).toBe("sprout");
  });

  it("does not count days before the start as misses for a daily habit", () => {
    const daily: GameHabit = {
      key: "read",
      name: "Read",
      floor: 1,
      target: 1,
      daily: true,
    };
    expect(
      plotOf(daily, ["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"])
        ?.stageName,
    ).toBe("sprout");
  });
});

describe("residents (SPEC.md Residents)", () => {
  const fed = dayTide(2, 2);
  const starved = dayTide(4, 1);
  /** one tide per day from Nov 1, all in biome 0 unless `biomes` says otherwise; the last day is today */
  const daysOf = (
    tides: ReturnType<typeof dayTide>[],
    biomes: number[] = [],
  ): ResidentDay[] =>
    tides.map((tide, index) => ({
      date: date(index + 1),
      tide,
      biome: biomes[index] ?? 0,
    }));
  const resident = (
    id: string,
    arrived: number,
    biome = 0,
  ): ResidentRecord => ({ id, species: id, biome, arrived: date(arrived) });

  it("counts finished days under a full ring, skips days with nothing committed, and clears on a fed ring", () => {
    expect(
      residentFates([resident("a", 1)], daysOf([starved, null, starved, null]))
        .hunger,
    ).toBe(2);
    expect(
      residentFates(
        [resident("a", 1)],
        daysOf([starved, starved, starved, null]),
      ).mood,
    ).toBe("sulking");
    expect(
      residentFates([resident("a", 1)], daysOf([starved, starved, fed, null]))
        .hunger,
    ).toBe(0);
    expect(
      residentFates(
        [resident("a", 1)],
        daysOf([starved, starved, dayTide(2, 1), null]),
      ).hunger,
    ).toBe(3);
  });

  it("today feeds as soon as the ring is full, and never starves before it ends", () => {
    expect(
      residentFates([resident("a", 1)], daysOf([starved, starved, fed])).hunger,
    ).toBe(0);
    const open = residentFates(
      [resident("a", 1)],
      daysOf([starved, starved, starved, starved]),
    );
    expect(open.hunger).toBe(3);
    expect(open.list[0]?.status).toBe("living");
    expect(open.atRisk).toEqual({ hunger: 4, leaves: "a", dies: false });
  });

  it("sends the newest resident away on the fourth hungry day, then one more each hungry day", () => {
    const records = [
      resident("old", 1),
      resident("mid", 1),
      resident("new", 2),
    ];
    const four = residentFates(
      records,
      daysOf([starved, starved, starved, starved, null]),
    );
    expect(
      four.list.map((entry) => [entry.id, entry.status, entry.left]),
    ).toEqual([
      ["mid", "living", undefined],
      ["old", "living", undefined],
      ["new", "movedOn", date(4)],
    ]);
    const six = residentFates(
      records,
      daysOf([starved, starved, starved, starved, starved, starved, null]),
    );
    expect(
      six.list
        .filter((entry) => entry.status === "movedOn")
        .map((entry) => entry.id),
    ).toEqual(["mid", "old", "new"]);
    expect(six.hunger).toBe(0);
  });

  it("never sends a resident away on the day it arrived: the next newest goes instead", () => {
    const fates = residentFates(
      [resident("old", 1), resident("new", 4)],
      daysOf([starved, starved, starved, starved, null]),
    );
    expect(
      fates.list.map((entry) => [entry.id, entry.status, entry.left]),
    ).toEqual([
      ["old", "movedOn", date(4)],
      ["new", "living", undefined],
    ]);
  });

  it("a resident settling into a biome its last resident just left starts without that hunger", () => {
    const fates = residentFates(
      [resident("a", 1), resident("b", 5)],
      daysOf([starved, starved, starved, starved, starved, starved, null]),
    );
    expect(
      fates.list.map((entry) => [entry.id, entry.status, entry.left]),
    ).toEqual([
      ["a", "movedOn", date(4)],
      ["b", "living", undefined],
    ]);
    expect(fates.hunger).toBe(2);
  });

  it("in hard mode the resident that would move on dies, at the same time; a day hard mode does not decide still sends it away", () => {
    const records = [resident("old", 1), resident("new", 2)];
    const days = daysOf([starved, starved, starved, starved, starved, null]);
    const hard = (from: number): ResidentDay[] =>
      days.map((day, index) => ({ ...day, hardMode: index + 1 >= from }));
    const fates = (walked: ResidentDay[]) =>
      Object.fromEntries(
        residentFates(records, walked).list.map((entry) => [
          entry.id,
          `${entry.status} ${entry.left ?? ""}`,
        ]),
      );
    expect(fates(days)).toEqual({
      new: `movedOn ${date(4)}`,
      old: `movedOn ${date(5)}`,
    });
    expect(fates(hard(1))).toEqual({
      new: `died ${date(4)}`,
      old: `died ${date(5)}`,
    });
    expect(fates(hard(5))).toEqual({
      new: `movedOn ${date(4)}`,
      old: `died ${date(5)}`,
    });
  });

  it("tells whether tonight's leaver dies, only when hard mode decides today", () => {
    const days = daysOf([starved, starved, starved, starved]);
    const tonight = (hardMode: boolean) =>
      residentFates(
        [resident("a", 1)],
        days.map((day, index) => (index === 3 ? { ...day, hardMode } : day)),
      ).atRisk;
    expect(tonight(true)).toEqual({ hunger: 4, leaves: "a", dies: true });
    expect(tonight(false).dies).toBe(false);
    expect(
      residentFates(
        [resident("a", 1)],
        daysOf([starved, fed]).map((day) => ({ ...day, hardMode: true })),
      ).atRisk.dies,
    ).toBe(false);
  });

  it("keeps residents with a finished biome, and the next biome starts without hunger", () => {
    const fates = residentFates(
      [resident("a", 1)],
      daysOf([starved, starved, starved, starved, starved], [0, 0, 0, 1, 1]),
    );
    expect(fates.list[0]?.status).toBe("livedHere");
    expect(fates.hunger).toBe(0);
  });

  it("has room until the biome holds resident.cap living residents", () => {
    const full = Array.from({ length: RULES.resident.cap }, (_, index) =>
      resident(`r${String(index)}`, 1),
    );
    expect(residentFates(full, daysOf([fed, null])).room).toBe(false);
    expect(residentFates(full.slice(1), daysOf([fed, null])).room).toBe(true);
    expect(
      residentFates(
        [...full, resident("elsewhere", 1, 1)].slice(1),
        daysOf([fed, null]),
      ).room,
    ).toBe(true);
  });

  it("a hatch lives from its day on, before and after the board stores it, and starts as a juvenile", () => {
    const days = daysOf([
      fed,
      ...Array.from({ length: RULES.egg.growDays - 2 }, () => fed),
      null,
    ]);
    (days[0] as ResidentDay).hatched = { rarity: "rare", biome: 0 };
    const virtual = residentFates([], days);
    expect(virtual.list).toMatchObject([
      {
        id: "egg:" + date(1),
        species: "",
        arrived: date(1),
        status: "living",
        juvenile: true,
        pending: { rarity: "rare" },
      },
    ]);
    const stored = residentFates(
      [
        {
          id: "x",
          species: "crab",
          biome: 0,
          arrived: date(1),
          source: "egg:" + date(1),
        },
      ],
      days,
    );
    expect(stored.list).toMatchObject([
      { id: "x", status: "living", juvenile: true },
    ]);
    expect(stored.list[0]?.pending).toBeUndefined();
    const grown = residentFates(
      [],
      [
        ...days.slice(0, -1),
        { date: date(days.length), tide: fed, biome: 0 },
        { date: date(days.length + 1), tide: null, biome: 0 },
      ],
    );
    expect(grown.list[0]?.juvenile).toBe(false);
  });

  it("a stored hatch whose ring fell short again (a task added after it filled) is lost with its egg", () => {
    const days = daysOf([fed, starved, null]);
    (days[0] as ResidentDay).hatched = { rarity: "common", biome: 0 };
    (days[1] as ResidentDay).hatched = null;
    const records = [
      {
        id: "a",
        species: "crab",
        biome: 0,
        arrived: date(1),
        source: "egg:" + date(1),
      },
      {
        id: "b",
        species: "eel",
        biome: 0,
        arrived: date(2),
        source: "egg:" + date(2),
      },
    ];
    expect(residentFates(records, days).list.map((entry) => entry.id)).toEqual([
      "a",
    ]);
  });

  it("a hatch into a full biome leaves a trinket instead of a resident", () => {
    const full = Array.from({ length: RULES.resident.cap }, (_, index) =>
      resident(`r${String(index)}`, 1),
    );
    const days = daysOf([fed, fed, null]);
    (days[1] as ResidentDay).hatched = { rarity: "common", biome: 0 };
    const fates = residentFates(full, days);
    expect(fates.trinkets).toEqual([{ date: date(2), biome: 0 }]);
    expect(fates.list).toHaveLength(RULES.resident.cap);
  });

  it("deriveGame logs the day a resident moved on", () => {
    const tasks = [1, 2, 3, 4].map((day) => ({
      eff: date(day),
      done: false,
      days: [date(day)],
    }));
    const game = deriveGame({
      today: date(6),
      start: date(1),
      tasks,
      residents: [resident("old", 1), resident("new", 1)],
    });
    expect(
      game.residents.list.find((entry) => entry.status === "movedOn")?.left,
    ).toBe(date(4));
    expect(game.events.find((entry) => entry.date === date(4))?.ev).toContain(
      "residentLeft",
    );
  });

  it("keeps one record per source, the smallest id, with the names and note given to another copy", () => {
    const copies = [
      {
        id: "01B",
        source: "egg:2026-11-02",
        names: [{ name: "Jeff", at: 20 }],
        note: "named on the phone",
      },
      { id: "01A", source: "egg:2026-11-02", names: [{ name: "Pip", at: 10 }] },
      { id: "01C", source: "egg:2026-11-03" },
    ];
    expect(oneResidentPerSource(copies)).toEqual([
      {
        id: "01A",
        source: "egg:2026-11-02",
        names: [
          { name: "Pip", at: 10 },
          { name: "Jeff", at: 20 },
        ],
        note: "named on the phone",
      },
      { id: "01C", source: "egg:2026-11-03" },
    ]);
    /* once the counted copy holds the merged names and its note was cleared, nothing comes back; the copy keeps its own
       name, which is not listed twice */
    const settled = [
      {
        id: "01A",
        source: "egg:2026-11-02",
        names: [
          { name: "Pip", at: 10 },
          { name: "Jeff", at: 20 },
        ],
        note: null,
      },
      {
        id: "01B",
        source: "egg:2026-11-02",
        names: [{ name: "Jeff", at: 20 }],
        note: "named on the phone",
      },
    ];
    expect(oneResidentPerSource(settled)[0]).toMatchObject({
      names: [
        { name: "Pip", at: 10 },
        { name: "Jeff", at: 20 },
      ],
      note: null,
    });
    /* a name given to the counted copy after the other copy's is the newest (the scene label reads the last one) */
    const later = [
      { id: "01A", source: "egg:2026-11-02", names: [{ name: "Pip", at: 30 }] },
      {
        id: "01B",
        source: "egg:2026-11-02",
        names: [{ name: "Jeff", at: 20 }],
      },
    ];
    expect(
      oneResidentPerSource(later)[0]?.names.map((entry) => entry.name),
    ).toEqual(["Jeff", "Pip"]);
  });

  it("counts each resident's days with you, fed days and sulks (one per run of hungry days at resident.sulkAt)", () => {
    /* sulk runs end on the 3rd and the 6th; today (the 7th) is fed */
    const fates = residentFates(
      [resident("old", 1), resident("late", 4)],
      daysOf([fed, starved, starved, fed, starved, starved, fed]),
    );
    expect(
      fates.list.map(({ id, daysWithYou, fedDays, sulks }) => ({
        id,
        daysWithYou,
        fedDays,
        sulks,
      })),
    ).toEqual([
      { id: "old", daysWithYou: 7, fedDays: 3, sulks: 2 },
      { id: "late", daysWithYou: 4, fedDays: 2, sulks: 1 },
    ]);
  });

  it("counts days with you up to the day it moved on, or the day its biome finished", () => {
    const movedOn = residentFates(
      [resident("a", 1)],
      daysOf([starved, starved, starved, starved, starved, null]),
    ).list[0];
    expect(movedOn).toMatchObject({
      status: "movedOn",
      left: date(4),
      daysWithYou: 4,
      sulks: 1,
    });
    const livedHere = residentFates(
      [resident("a", 1)],
      daysOf([fed, fed, fed, fed, fed], [0, 0, 1, 1, 1]),
    ).list[0];
    expect(livedHere).toMatchObject({ status: "livedHere", daysWithYou: 3 });
  });

  it("deriveGame counts the residents that died in each biome", () => {
    const tasks = [1, 2, 3, 4, 5].map((day) => ({
      eff: date(day),
      done: false,
      days: [date(day)],
    }));
    const game = deriveGame({
      today: date(7),
      start: date(1),
      tasks,
      residents: [resident("old", 1), resident("new", 1)],
      hardMode: [{ on: true, from: date(5) }],
    });
    expect(game.biomes.map((held) => [held.biome, held.died])).toEqual([
      [0, 1],
    ]);
    expect(game.events.find((entry) => entry.date === date(5))?.ev).toContain(
      "residentDied",
    );
  });

  it("deriveGame lists what each biome held: its residents up to the day it finished, and its lost eggs", () => {
    /* a full ring every day from Oct 1 but the 3rd and the 21st (one of two done): biome 0 finishes on Oct 20 */
    const oct = (day: number): string =>
      `2026-10-${String(day).padStart(2, "0")}`;
    const tasks: GameTask[] = Array.from(
      { length: 22 },
      (_, index) => index + 1,
    ).flatMap((day) => [
      { eff: oct(day), done: true, doneDate: oct(day), days: [oct(day)] },
      ...(day === 3 || day === 21
        ? [{ eff: oct(day), done: false, days: [oct(day)] }]
        : []),
    ]);
    const game = deriveGame({
      today: oct(22),
      start: oct(1),
      eggsFrom: oct(1),
      tasks,
    });
    expect(game.reef.dioramas.map((diorama) => diorama.to)).toEqual([oct(20)]);
    expect(game.biomes.map((held) => [held.biome, held.eggsLost])).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(game.biomes[0]?.residents).toHaveLength(RULES.resident.cap);
    expect(game.biomes[0]?.residents[0]).toMatchObject({
      arrived: oct(1),
      status: "livedHere",
      daysWithYou: 20,
    });
    expect(
      game.biomes[1]?.residents.map((entry) => [entry.arrived, entry.status]),
    ).toEqual([[oct(22), "living"]]);
  });
});

describe("daily egg (SPEC.md Daily egg)", () => {
  const full = dayTide(2, 2);
  const short = dayTide(4, 1);
  const daysOf = (
    tides: ReturnType<typeof dayTide>[],
    more: Partial<EggDay>[] = [],
  ): EggDay[] =>
    tides.map((tide, index) => ({
      date: date(index + 1),
      tide,
      biome: 0,
      bleached: false,
      finishedAge: 0,
      ...more[index],
    }));
  const never = (): number => 0.999;

  it("lays one egg a day with tasks committed: hatched on a full ring, lost when the day ends short, waiting today", () => {
    const eggs = eggsOf(daysOf([full, short, null, short]), date(1), never);
    expect(eggs.map((egg) => egg?.outcome ?? null)).toEqual([
      "hatched",
      "lost",
      null,
      "waiting",
    ]);
    expect(eggsOf(daysOf([full, full]), date(1), never)[1]?.outcome).toBe(
      "hatched",
    );
  });

  it("lays none before the day eggs began, with no start day, or on a day that started bleached", () => {
    expect(
      eggsOf(daysOf([full, full, full]), date(3), never).map((egg) => !!egg),
    ).toEqual([false, false, true]);
    expect(eggsOf(daysOf([full]), null, never)).toEqual([null]);
    expect(
      eggsOf(daysOf([full, full], [{}, { bleached: true }]), date(1), never)[1],
    ).toBeNull();
  });

  it("a streak of full rings raises the rare chance up to egg.rareMax; a short ring resets it, an empty day pauses it", () => {
    expect(rareEggChance(0, false)).toBeCloseTo(RULES.egg.rareChance);
    expect(rareEggChance(2, false)).toBeCloseTo(
      RULES.egg.rareChance + 2 * RULES.egg.streakBonus,
    );
    expect(rareEggChance(99, true)).toBeCloseTo(
      RULES.egg.rareMax + RULES.egg.agedBonus,
    );
    const between = (): number =>
      RULES.egg.rareChance + 1.5 * RULES.egg.streakBonus;
    expect(
      eggsOf(
        daysOf([full, full, null, full, short, full]),
        date(1),
        between,
      ).map((egg) => egg?.rarity ?? null),
    ).toEqual(["common", "common", null, "rare", "rare", "common"]);
  });

  it("finishing an old task makes the next day's egg rarer: a bonus at egg.agedRare, an exotic at egg.agedExotic, one hatched exotic a biome", () => {
    const justOver = (): number =>
      RULES.egg.rareChance + RULES.egg.agedBonus / 2;
    expect(
      eggsOf(
        daysOf([short, short], [{ finishedAge: RULES.egg.agedRare }]),
        date(1),
        justOver,
      ).map((egg) => egg?.rarity),
    ).toEqual(["common", "rare"]);
    const old = { finishedAge: RULES.egg.agedExotic };
    const lostFirst = eggsOf(
      daysOf([short, short, full, full], [old, old, old]),
      date(1),
      never,
    );
    expect(lostFirst.map((egg) => egg?.rarity)).toEqual([
      "common",
      "exotic",
      "exotic",
      "common",
    ]);
    const nextBiome = eggsOf(
      daysOf([short, full, full, full], [old, old, old, { biome: 1 }]),
      date(1),
      never,
    );
    expect(nextBiome.map((egg) => egg?.rarity)).toEqual([
      "common",
      "exotic",
      "common",
      "exotic",
    ]);
  });

  it("hatches a species of the egg's rarity no resident has been, then one of another rarity, never a repeat", () => {
    const pool = [
      { id: "crab" },
      { id: "eel", rarity: "rare" },
      { id: "ray", rarity: "rare" },
      { id: "cod", rarity: "common" },
    ];
    expect(hatchSpecies(pool, "rare", ["eel"], 0)).toBe("ray");
    expect(hatchSpecies(pool, "rare", ["eel", "ray"], 0.99)).toBe("cod");
    expect(hatchSpecies(pool, "rare", ["eel", "ray", "crab"], 0.5)).toBe("cod");
    expect(
      hatchSpecies(pool, "rare", ["eel", "ray", "crab", "cod"], 0.5),
    ).toBeNull();
    expect(hatchSpecies(pool, "common", [], 0.99)).toBe("cod");
    expect(hatchSpecies(pool, "exotic", [], 0)).toBe("crab");
    expect(hatchSpecies([], "common", [], 0.5)).toBeNull();
  });

  it("deriveGame hatches an egg on a full ring only from the day eggs began, and names the week's arrival after its best egg", () => {
    const tasks = [1, 2, 3].map((day) => ({
      eff: date(day),
      done: true,
      doneDate: date(day),
      days: [date(day)],
    }));
    const off = deriveGame({ today: date(4), start: date(1), tasks });
    expect(off.eggs.recent.filter(Boolean)).toHaveLength(0);
    expect(off.residents.list).toHaveLength(0);
    const on = deriveGame({
      today: date(4),
      start: date(1),
      tasks,
      eggsFrom: date(2),
    });
    expect(on.residents.list.map((entry) => entry.id)).toEqual([
      "egg:" + date(2),
      "egg:" + date(3),
    ]);
    expect(on.eggs.yesterday?.outcome).toBe("hatched");
    expect(on.eggs.today).toBeNull();
    /* a task finished 30+ days into the game makes the next day's egg exotic: the arrival follows it only if it hatched */
    const old = {
      eff: date(2),
      done: true,
      doneDate: date(2),
      days: ["2026-10-01"],
    };
    const third = {
      eff: date(3),
      done: true,
      doneDate: date(3),
      days: [date(3)],
    };
    const hatched = deriveGame({
      today: date(4),
      start: "2026-10-01",
      tasks: [old, third],
      eggsFrom: date(1),
    });
    expect([
      hatched.eggs.yesterday?.rarity,
      hatched.eggs.yesterday?.outcome,
      hatched.arrival,
    ]).toEqual(["exotic", "hatched", "exotic"]);
    const lost = deriveGame({
      today: date(4),
      start: "2026-10-01",
      tasks: [old, third, { ...third, done: false, doneDate: null }],
      eggsFrom: date(1),
    });
    expect([
      lost.eggs.yesterday?.rarity,
      lost.eggs.yesterday?.outcome,
      lost.arrival,
    ]).toEqual(["exotic", "lost", "common"]);
    /* the week's arrival counts the week's first day (Monday, date(2)) and nothing from the Sunday before it */
    const finishOld = (day: string) => ({
      eff: day,
      done: true,
      doneDate: day,
      days: ["2026-10-01"],
    });
    const doneOn = (day: number) => ({
      eff: date(day),
      done: true,
      doneDate: date(day),
      days: [date(day)],
    });
    const monday = deriveGame({
      today: date(3),
      start: "2026-10-01",
      tasks: [finishOld(date(1)), doneOn(2)],
      eggsFrom: "2026-10-31",
    });
    expect([
      monday.eggs.yesterday?.rarity,
      monday.eggs.yesterday?.outcome,
      monday.arrival,
    ]).toEqual(["exotic", "hatched", "exotic"]);
    const sunday = deriveGame({
      today: date(2),
      start: "2026-10-01",
      tasks: [finishOld("2026-10-31"), doneOn(1)],
      eggsFrom: "2026-10-31",
    });
    expect([
      sunday.eggs.yesterday?.rarity,
      sunday.eggs.yesterday?.outcome,
      sunday.arrival,
    ]).toEqual(["exotic", "hatched", "common"]);
  });
});

describe("frozen days (SPEC.md Frozen days)", () => {
  const start = date(18);
  /* Nov 20: two tasks committed, one finished that day, one missed */
  const finished: GameTask = {
    eff: date(20),
    done: true,
    doneDate: date(20),
    days: [date(20)],
  };
  const missed: GameTask = { eff: date(20), done: false, days: [date(20)] };
  const frozenFrom = (
    tasks: GameTask[],
    today: string,
  ): Record<string, DayResult> =>
    Object.fromEntries(
      daysToFreeze({ today, tasks, start }).map((day) => [day.date, day]),
    );
  const fullRingDays = (game: ReturnType<typeof deriveGame>): string[] =>
    game.log
      .filter((line) => line.what === "fullRing")
      .map((line) => line.date);

  it("freezes every day before today from the game start, never today", () => {
    const days = daysToFreeze({
      today: date(22),
      tasks: [finished, missed],
      start,
    });
    expect(days.map((day) => day.date)).toEqual([
      date(18),
      date(19),
      date(20),
      date(21),
    ]);
    expect(days.find((day) => day.date === date(20))).toMatchObject({
      committed: 2,
      done: 1,
    });
    expect(
      daysToFreeze({
        today: date(22),
        tasks: [finished, missed],
        start,
        dayResults: { [date(20)]: { committed: 2, done: 1 } },
      }).map((day) => day.date),
    ).not.toContain(date(20));
  });

  it("freezing the closed days changes nothing on the day it runs, also when the first task came after the game start", () => {
    const later: GameTask[] = [date(24), date(25), date(26)].flatMap((day) => [
      { eff: day, done: true, doneDate: day, days: [day] },
      { eff: day, done: false, days: [day] },
    ]);
    const today = date(28);
    const plain = deriveGame({ today, start, tasks: later, eggsFrom: start });
    const frozen = deriveGame({
      today,
      start,
      tasks: later,
      eggsFrom: start,
      dayResults: frozenFrom(later, today),
    });
    expect(frozen.reef).toEqual(plain.reef);
    expect([frozen.log, frozen.eggs, frozen.blight]).toEqual([
      plain.log,
      plain.eggs,
      plain.blight,
    ]);
  });

  it("a frozen day wins over later task edits: deleting the missed task or ticking it late never fills that ring", () => {
    const frozen = frozenFrom([finished, missed], date(21));
    expect(
      fullRingDays(deriveGame({ today: date(22), start, tasks: [finished] })),
    ).toContain(date(20));
    expect(
      fullRingDays(
        deriveGame({
          today: date(22),
          start,
          tasks: [finished],
          dayResults: frozen,
        }),
      ),
    ).not.toContain(date(20));
    /* ticked the morning after: missed on the 20th, done late on the 21st */
    const late = deriveGame({
      today: date(22),
      start,
      tasks: [finished, { ...missed, done: true, doneDate: date(21) }],
      dayResults: frozen,
      eggsFrom: start,
    });
    expect(fullRingDays(late)).not.toContain(date(20));
    expect(
      late.log.find((line) => line.what === "eggLost" && line.date === date(20))
        ?.text,
    ).toBe("Egg lost: the ring ended at 1 of 2");
  });

  it("an unfrozen past day still derives from the tasks", () => {
    const other: GameTask = {
      eff: date(19),
      done: true,
      doneDate: date(19),
      days: [date(19)],
    };
    const game = deriveGame({
      today: date(22),
      start,
      tasks: [finished, missed, other],
      dayResults: { [date(20)]: { committed: 2, done: 1 } },
    });
    expect(fullRingDays(game)).toEqual([date(19)]);
  });

  it("today is never read from a frozen result", () => {
    const today: GameTask = {
      eff: date(22),
      done: true,
      doneDate: date(22),
      days: [date(22)],
    };
    const game = deriveGame({
      today: date(22),
      start,
      tasks: [today],
      dayResults: { [date(22)]: { committed: 5, done: 0 } },
    });
    expect(game.todayRing).toEqual({
      committed: 1,
      done: 1,
      target: 1,
      extra: 0,
    });
    expect(game.todayTide?.full).toBe(true);
  });
});

describe("board log (SPEC.md Board log)", () => {
  /* Nov 1 a full ring hatches an egg; Nov 2-5 end at 0 of 2, so the resident goes hungry, sulks and moves on on the 5th.
     It was named Pip on the 3rd and renamed Jeff on the 7th; today (the 8th) has an egg waiting on one task. */
  const tasks: GameTask[] = [
    { eff: date(1), done: true, doneDate: date(1), days: [date(1)] },
    ...[2, 3, 4, 5].flatMap((day) => [
      { eff: date(day), done: false, days: [date(day)] },
      { eff: date(day), done: false, days: [date(day)] },
    ]),
    { eff: date(8), done: false, days: [date(8)] },
  ];
  const hatchling = {
    id: "01KTEST",
    species: "crab",
    biome: 0,
    arrived: date(1),
    source: "egg:" + date(1),
    names: [
      { name: "Jeff", date: date(7) },
      { name: "Pip", date: date(3) },
    ],
  };
  const game = deriveGame({
    today: date(8),
    start: date(1),
    eggsFrom: date(1),
    tasks,
    residents: [hatchling],
  });
  const on = (day: number): string[] =>
    game.log.filter((line) => line.date === date(day)).map((line) => line.what);

  it("turns each day into lines: good, then warnings, then losses", () => {
    expect(on(1)).toEqual(["fullRing", "eggHatched"]);
    expect(on(2)).toEqual(["hungry", "eggLost", "growthLost"]);
    expect(on(3)).toEqual(["sulking", "eggLost", "growthLost"]);
    expect(on(5)).toEqual(["sulking", "eggLost", "residentMovedOn"]);
    expect(on(8)).toContain("eggAtRisk");
    expect(game.log.find((line) => line.what === "blightRising")?.date).toBe(
      date(6),
    );
    expect(
      game.log.every(
        (line) =>
          line.kind ===
          {
            fullRing: "good",
            eggHatched: "good",
            hungry: "warning",
            sulking: "warning",
            eggAtRisk: "warning",
            blightRising: "warning",
            eggLost: "loss",
            growthLost: "loss",
            residentMovedOn: "loss",
          }[line.what as string],
      ),
    ).toBe(true);
    expect(game.log.find((line) => line.what === "growthLost")?.text).toBe(
      `Lost ${String(RULES.tide.lossPts)} Growth: the ring ended under 25%`,
    );
  });

  it("names a resident as it was called on the line's day, by its id", () => {
    expect(
      game.log.find((line) => line.what === "eggHatched")?.resident,
    ).toEqual({ id: "01KTEST", name: null });
    const left = game.log.find((line) => line.what === "residentMovedOn");
    expect(left?.resident).toEqual({ id: "01KTEST", name: "Pip" });
    expect(left?.text).toBe("Pip went hungry too long and moved on");
  });

  it('names a resident now by its newest name and the different one before it ("Jeff (was Pip)")', () => {
    expect(namesNow(hatchling.names)).toEqual({ name: "Jeff", was: "Pip" });
    expect(
      namesNow([
        { name: "Pip", date: date(1) },
        { name: "Jeff", date: date(2) },
        { name: "Jeff", date: date(3) },
      ]),
    ).toEqual({ name: "Jeff", was: "Pip" });
    expect(namesNow([{ name: "Pip", date: date(1) }])).toEqual({
      name: "Pip",
      was: null,
    });
    expect(namesNow(null)).toEqual({ name: null, was: null });
  });

  it("keeps the last 14 days for checks/game_status, today included", () => {
    const line = (d: string): BoardLogLine => ({
      date: d,
      kind: "good",
      what: "fullRing",
      text: "",
    });
    const lines = ["2026-10-31", date(1), date(14), date(15)].map(line);
    expect(recentLog(lines, date(14)).map((entry) => entry.date)).toEqual([
      date(1),
      date(14),
    ]);
  });
});

describe("hard mode (SPEC.md Residents, Hard mode)", () => {
  /* Nov 1-5 end at 0 of 1: the newer resident leaves on the 4th and the older on the 5th */
  const tasks: GameTask[] = [1, 2, 3, 4, 5].map((day) => ({
    eff: date(day),
    done: false,
    days: [date(day)],
  }));
  const older = { id: "old", species: "crab", biome: 0, arrived: date(1) };
  const newer = { id: "new", species: "eel", biome: 0, arrived: date(2) };
  const residents = [older, newer];
  const fates = (stored: unknown, today = date(7)) =>
    Object.fromEntries(
      deriveGame({
        today,
        start: date(1),
        tasks,
        residents,
        hardMode: hardModeHistoryOf({ hardMode: stored }),
      }).residents.list.map((entry) => [entry.id, entry.status]),
    );

  it("a switch made today decides from tomorrow: tonight keeps the setting the day started with", () => {
    expect(switchHardMode([], true, date(4))).toEqual([
      { on: true, from: date(5) },
    ]);
    expect(fates(switchHardMode([], true, date(4)))).toEqual({
      new: "movedOn",
      old: "died",
    });
    const on = [{ on: true, from: date(2) }];
    expect(fates(switchHardMode(on, false, date(4)))).toEqual({
      new: "died",
      old: "movedOn",
    });
  });

  it("switching never changes a departure already made, either way", () => {
    const before = fates([{ on: true, from: date(2) }]);
    expect(before).toEqual({ new: "died", old: "died" });
    expect(
      fates(switchHardMode([{ on: true, from: date(2) }], false, date(6))),
    ).toEqual(before);
    expect(fates(switchHardMode([], true, date(6)))).toEqual({
      new: "movedOn",
      old: "movedOn",
    });
  });

  it("switching back the same day leaves the history as it was, and the switch shows the newest choice", () => {
    const on = switchHardMode([], true, date(4));
    expect(switchHardMode(on, false, date(4))).toEqual([]);
    expect(switchHardMode(on, true, date(9))).toEqual(on);
    expect(hardModeChosen(hardModeHistoryOf({ hardMode: on }))).toBe(true);
    expect(hardModeOn(hardModeHistoryOf({ hardMode: on }), date(4))).toBe(
      false,
    );
    expect(
      hardModeChosen(
        hardModeHistoryOf({ hardMode: switchHardMode(on, false, date(9)) }),
      ),
    ).toBe(false);
  });

  it("switches on the history as stored: keeps every entry another device stored, and what it can't read", () => {
    const stored = [
      { on: true, from: date(2) },
      { on: "yes", from: date(3) },
      { on: false, from: date(4) },
    ];
    expect(switchHardMode(stored, true, date(4))).toEqual([
      ...stored,
      { on: true, from: date(5) },
    ]);
    expect(switchHardMode(stored, false, date(4))).toEqual(stored);
    expect(
      switchHardMode([...stored, { on: true, from: date(5) }], false, date(4)),
    ).toEqual(stored);
    expect(
      switchHardMode([...stored, { on: true, from: date(7) }], false, date(5)),
    ).toEqual(stored);
    expect(switchHardMode({ broken: true }, true, date(4))).toEqual([
      { on: true, from: date(5) },
    ]);
  });

  it("two entries from the same day: the one stored last decides", () => {
    expect(
      hardModeOn(
        hardModeHistoryOf({
          hardMode: [
            { on: true, from: date(3) },
            { on: false, from: date(3) },
          ],
        }),
        date(3),
      ),
    ).toBe(false);
    expect(
      hardModeOn(
        hardModeHistoryOf({
          hardMode: [
            { on: false, from: date(3) },
            { on: true, from: date(3) },
          ],
        }),
        date(3),
      ),
    ).toBe(true);
  });

  it("reads the stored history oldest first and leaves out anything it can't read, so hard mode stays off", () => {
    expect(
      hardModeHistoryOf({
        hardMode: [
          { on: false, from: date(9) },
          { on: true, from: date(3) },
          { on: "yes", from: date(4) },
          { on: true, from: "soon" },
          null,
        ],
      }),
    ).toEqual([
      { on: true, from: date(3) },
      { on: false, from: date(9) },
    ]);
    expect(hardModeHistoryOf({ hardMode: true })).toEqual([]);
    expect(hardModeHistoryOf(null)).toEqual([]);
    expect(fates(hardModeHistoryOf({ hardMode: true }))).toEqual({
      new: "movedOn",
      old: "movedOn",
    });
  });

  it("a resident that died frees its place: the next hatch settles instead of leaving a trinket", () => {
    const full = Array.from({ length: RULES.resident.cap }, (_, n) => ({
      id: `r${String(n)}`,
      species: "crab",
      biome: 0,
      arrived: date(1),
    }));
    const days: ResidentDay[] = [1, 2, 3, 4, 5, 6].map((n) => ({
      date: date(n),
      tide: n <= 4 ? dayTide(4, 1) : dayTide(1, 1),
      biome: 0,
      hardMode: true,
      hatched: n === 5 ? { rarity: "common", biome: 0 } : null,
    }));
    const fates = residentFates(full, days);
    expect(
      fates.list.filter((resident) => resident.status === "died"),
    ).toHaveLength(1);
    expect(fates.trinkets).toEqual([]);
    expect(
      fates.list.find((resident) => resident.id === `egg:${date(5)}`)?.status,
    ).toBe("living");
  });

  it("logs a death as a loss, by name, and warns that the hungry resident dies tonight", () => {
    const named = [
      older,
      { ...newer, names: [{ name: "Pip", date: date(1) }] },
    ];
    const game = deriveGame({
      today: date(5),
      start: date(1),
      tasks,
      residents: named,
      hardMode: [{ on: true, from: date(1) }],
    });
    const died = game.log.find((line) => line.what === "residentDied");
    expect(died).toMatchObject({
      date: date(4),
      kind: "loss",
      text: "Pip went hungry too long and died",
      resident: { id: "new", name: "Pip" },
    });
    expect(
      game.log.find((line) => line.date === date(5) && line.what === "sulking")
        ?.text,
    ).toMatch(/; the newest dies tonight otherwise$/);
    expect(
      deriveGame({
        today: date(5),
        start: date(1),
        tasks,
        residents: named,
      }).log.find((line) => line.date === date(5) && line.what === "sulking")
        ?.text,
    ).toMatch(/; the newest moves on tonight otherwise$/);
  });
});

describe("dusk warning (SPEC.md Dusk warning)", () => {
  const calm = { hunger: 0, leaves: null };
  it("warns amber from tide.warnAt and red from tide.lastChanceAt while today's ring is short", () => {
    expect(
      duskWarning(RULES.tide.warnAt - 1, { committed: 4, done: 1 }, calm),
    ).toBeNull();
    expect(
      duskWarning(RULES.tide.warnAt, { committed: 4, done: 1 }, calm),
    ).toEqual({
      level: "amber",
      left: 3,
      toFeed: 0,
      hunger: 0,
      leaves: null,
      dies: false,
      sulk: null,
    });
    expect(
      duskWarning(RULES.tide.lastChanceAt, { committed: 4, done: 1 }, calm)
        ?.level,
    ).toBe("red");
  });

  it("says nothing with nothing committed or a full ring", () => {
    expect(duskWarning(22, null, calm)).toBeNull();
    expect(duskWarning(22, { committed: 0, done: 0 }, calm)).toBeNull();
    expect(duskWarning(22, { committed: 3, done: 3 }, calm)).toBeNull();
  });

  it("counts the tasks that would feed hungry residents, and who moves on tonight", () => {
    expect(
      duskWarning(
        21,
        { committed: 4, done: 1 },
        { hunger: RULES.resident.leaveAt, leaves: "r1" },
      ),
    ).toEqual({
      level: "red",
      left: 3,
      toFeed: 3,
      hunger: RULES.resident.leaveAt,
      leaves: "r1",
      dies: false,
      sulk: "goesOn",
    });
    expect(
      duskWarning(
        21,
        { committed: 4, done: 1 },
        { hunger: RULES.resident.leaveAt, leaves: "r1", dies: true },
      )?.dies,
    ).toBe(true);
    expect(
      duskWarning(
        21,
        { committed: 4, done: 1 },
        { hunger: 1, leaves: null, dies: true },
      )?.dies,
    ).toBe(false);
    expect(
      duskWarning(19, { committed: 5, done: 0 }, { hunger: 1, leaves: null })
        ?.toFeed,
    ).toBe(5);
    expect(
      duskWarning(
        19,
        { committed: 9, done: 1, target: 4 },
        { hunger: 1, leaves: null },
      ),
    ).toMatchObject({ left: 3, toFeed: 3 });
  });

  it("says whether a short ring starts the sulk tomorrow or the residents are already sulking", () => {
    /* `hungry` finished days under resident.fedAt, then today still short */
    const tonight = (hungry: number) => {
      const days: ResidentDay[] = Array.from(
        { length: hungry + 1 },
        (_, index) => ({
          date: date(index + 2),
          tide: dayTide(4, 1),
          biome: 0,
        }),
      );
      return duskWarning(
        20,
        { committed: 4, done: 1 },
        residentFates(
          [{ id: "a", species: "crab", biome: 0, arrived: date(1) }],
          days,
        ).atRisk,
      )?.sulk;
    };
    expect(tonight(RULES.resident.sulkAt - 2)).toBeNull();
    expect(tonight(RULES.resident.sulkAt - 1)).toBe("starts");
    expect(tonight(RULES.resident.sulkAt)).toBe("goesOn");
  });
});

describe("pace ring (SPEC.md Ring %)", () => {
  const ring = (committed: number, done: number) => ({
    committed,
    done,
    target: committed,
    extra: 0,
  });

  it("is the median done on committed days, within paceMin..paceMax, and paceDefault before paceMinDays", () => {
    expect(paceOf([ring(9, 4), ring(9, 5), null])).toBe(RULES.ring.paceDefault);
    expect(paceOf(Array.from({ length: 7 }, (_, i) => ring(9, i)))).toBe(3);
    expect(paceOf(Array.from({ length: 7 }, () => ring(20, 15)))).toBe(
      RULES.ring.paceMax,
    );
    expect(paceOf(Array.from({ length: 7 }, () => ring(1, 0)))).toBe(
      RULES.ring.paceMin,
    );
    expect(
      paceOf([...Array.from({ length: 7 }, () => ring(9, 5)), ring(0, 0)]),
    ).toBe(5);
  });

  it("closes an over-committed day at its pace and counts the rest as overflow", () => {
    const tasks = Array.from({ length: 9 }, (_, i) => ({
      eff: date(1),
      doneDate: i < 6 ? date(1) : null,
      days: [date(1)],
    }));
    const day = pacedRings(tasks, date(2))[date(1)];
    expect(day).toMatchObject({ committed: 9, done: 6, target: 4, pace: 4 });
    const tide = dayTide(9, 6, 4);
    expect(tide).toMatchObject({ pct: 1, full: true, overflow: 2 });
    expect(tide?.pts).toBe(
      RULES.tide.perPct + RULES.tide.fullBonus + 2 * RULES.ring.overflowPts,
    );
    expect(dayTide(20, 20, 4)?.pts).toBe(
      RULES.tide.perPct + RULES.tide.fullBonus + RULES.ring.overflowCap,
    );
    expect(dayTide(9, 3, 4)).toMatchObject({ full: false, overflow: 0 });
  });

  it("counts one quick win and two steps of one parent a day; the rest only as overflow", () => {
    const quick = (n: number) =>
      Array.from({ length: n }, () => ({
        eff: date(1),
        doneDate: date(1),
        created: date(1),
      }));
    expect(pacedRings(quick(3), date(2))[date(1)]).toMatchObject({
      done: 1,
      committed: 1,
      extra: 2,
    });
    const steps = Array.from({ length: 3 }, () => ({
      eff: date(1),
      doneDate: date(1),
      days: [date(1)],
      parent: "cap",
    }));
    expect(pacedRings(steps, date(2))[date(1)]).toMatchObject({
      done: 2,
      extra: 1,
    });
    /* a step broken out of an older task keeps its commitments, so it is no quick win */
    expect(
      pacedRings(
        [
          ...quick(1),
          {
            eff: date(1),
            doneDate: date(1),
            created: date(1),
            days: ["2026-10-31"],
          },
        ],
        date(2),
      )[date(1)],
    ).toMatchObject({ done: 2, extra: 0 });
  });

  it("keeps a frozen day's stored pace, and a day frozen before paces keeps its old ring", () => {
    const rings = pacedRings([], date(5), {
      [date(1)]: { committed: 9, done: 4 },
      [date(2)]: { committed: 9, done: 4, pace: 4 },
    });
    expect(ringPercent(rings[date(1)])).toBeCloseTo(4 / 9);
    expect(ringPercent(rings[date(2)])).toBe(1);
  });

  it("paces every day from only the paceDays days before it, across gaps", () => {
    /* 60 days with gaps, done 3..8: each day's pace must match paceOn over exactly its own window */
    const tasks = Array.from({ length: 60 }, (_, d) => d)
      .filter((d) => d % 7 !== 3)
      .flatMap((d) =>
        Array.from({ length: 9 }, (_, i) => ({
          eff: addDays("2026-09-01", d),
          doneDate: i < 3 + (d % 6) ? addDays("2026-09-01", d) : null,
          days: [addDays("2026-09-01", d)],
        })),
      );
    const rings = pacedRings(tasks, "2026-11-15");
    for (const [day, r] of Object.entries(rings))
      expect([day, r.pace]).toEqual([day, paceOn(rings, day)]);
  });

  it("fixes today's pace from the days before, so finishing more today doesn't raise it", () => {
    const history = Array.from({ length: 10 }, (_, i) => ({
      eff: date(i + 1),
      doneDate: date(i + 1),
      days: [date(i + 1)],
    }));
    const busyToday = Array.from({ length: 8 }, () => ({
      eff: date(11),
      doneDate: date(11),
      days: [date(11)],
    }));
    expect(
      pacedRings([...history, ...busyToday], date(11))[date(11)],
    ).toMatchObject({ pace: RULES.ring.paceMin, target: RULES.ring.paceMin });
  });
});
