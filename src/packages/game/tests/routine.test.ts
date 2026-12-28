import { describe, expect, it } from "vitest";
import {
  RULES,
  boardNudge,
  boardQueue,
  dayTide,
  eggsOf,
  exoticOwed,
  nextPhase,
  poolNeed,
  residentFates,
  type EggDay,
  type ModelStock,
  type QueueInput,
} from "../index.ts";
import { deriveGame, type GameTask } from "../derive.ts";

const date = (day: number): string => `2026-11-${String(day).padStart(2, "0")}`;

describe("the board's queue (SPEC.md Daily routine)", () => {
  const reef = { biome: 0, phase: 1, phases: RULES.tide.phases };
  const stocked: ModelStock = {
    biomes: [0, 1],
    pool: [
      { id: "crab" },
      { id: "eel", rarity: "common" },
      { id: "ray", rarity: "rare" },
    ],
    scenery: [],
  };
  const quiet: QueueInput = {
    reef,
    stock: stocked,
    residents: [],
    exoticOwed: false,
    riddles: [{ biome: 0, phase: 2 }],
    gardenNeeds: 0,
  };

  it("the riddle wanted is the next phase, or the next biome's first on the final phase", () => {
    expect(nextPhase(reef)).toEqual({ biome: 0, phase: 2 });
    expect(nextPhase({ ...reef, phase: RULES.tide.phases - 1 })).toEqual({
      biome: 1,
      phase: 0,
    });
  });

  it("is empty when the pool keeps pool.common and pool.rare fresh species and nothing else is wanted", () => {
    expect(boardQueue(quiet)).toMatchObject({
      biome: null,
      scenery: [],
      riddle: null,
      empty: true,
      pool: { need: { common: 0, rare: 0, exotic: 0 } },
    });
  });

  it("counts a species as used once a resident of any biome has it, and a hatch waiting for a species as using one", () => {
    const residents = [
      { species: "crab", biome: 0 },
      { species: "ray", biome: 1 },
      { species: "", biome: 0, pending: { rarity: "rare" as const } },
    ];
    expect(
      poolNeed(0, [...stocked.pool, { id: "crab" }], ["crab"], ["rare"], false),
    ).toEqual({
      biome: 0,
      fresh: { common: 1, rare: 0, exotic: 0 },
      need: { common: RULES.pool.common - 1, rare: RULES.pool.rare, exotic: 0 },
      species: ["crab", "eel", "ray"],
    });
    /* ray hatched in biome 1 is used here too, so the waiting rare hatch has none and needs one built */
    expect(boardQueue({ ...quiet, residents }).pool?.need).toEqual({
      common: RULES.pool.common - 1,
      rare: RULES.pool.rare + 1,
      exotic: 0,
    });
    /* an exotic hatch waiting once the biome is no longer owed one still gets its species built */
    expect(poolNeed(0, stocked.pool, [], ["exotic"], false).need.exotic).toBe(
      1,
    );
    expect(boardQueue({ ...quiet, residents }).empty).toBe(false);
  });

  it("wants an exotic species once one is owed, a missing biome, missing scenery, an unwritten riddle and garden plants", () => {
    expect(boardQueue({ ...quiet, exoticOwed: true }).pool?.need.exotic).toBe(
      1,
    );
    expect(
      boardQueue({ ...quiet, stock: { ...stocked, biomes: [1] } }).biome,
    ).toBe(0);
    expect(
      boardQueue({
        ...quiet,
        reef: { ...reef, phase: RULES.tide.phases - 1 },
        stock: { ...stocked, biomes: [0] },
        riddles: [{ biome: 1, phase: 0 }],
      }).biome,
    ).toBe(1);
    expect(
      boardQueue({ ...quiet, stock: { ...stocked, biomes: null } }).biome,
    ).toBeNull();
    expect(
      boardQueue({
        ...quiet,
        stock: { ...stocked, scenery: [{ id: "kelp", biome: 0, phase: 2 }] },
      }).empty,
    ).toBe(false);
    expect(boardQueue({ ...quiet, riddles: [] }).riddle).toEqual({
      biome: 0,
      phase: 2,
    });
    expect(boardQueue({ ...quiet, gardenNeeds: 1 }).empty).toBe(false);
  });

  it("knows nothing of models with the Ecosystem off: only garden plants can queue", () => {
    expect(boardQueue({ ...quiet, stock: null })).toEqual({
      pool: null,
      biome: null,
      scenery: null,
      riddle: null,
      empty: true,
    });
    expect(boardQueue({ ...quiet, stock: null, gardenNeeds: 2 }).empty).toBe(
      false,
    );
  });

  it("owes the biome an exotic from an exotic egg laid there, or an old task finished today, until egg.exoticPerBiome hatch", () => {
    const full = dayTide(2, 2),
      short = dayTide(2, 0);
    const days = (more: Partial<EggDay>[]): EggDay[] =>
      more.map((day, index) => ({
        date: date(index + 1),
        tide: short,
        biome: 0,
        bleached: false,
        finishedAge: 0,
        ...day,
      }));
    const owed = (list: EggDay[], from: string | null = date(1)): boolean =>
      exoticOwed(
        list,
        eggsOf(list, from, () => 0.999),
        0,
        from,
      );
    expect(owed(days([{}, {}]))).toBe(false);
    expect(owed(days([{}, { finishedAge: RULES.egg.agedExotic }]))).toBe(true);
    expect(owed(days([{ finishedAge: RULES.egg.agedExotic }, {}]))).toBe(true);
    expect(
      owed(days([{ finishedAge: RULES.egg.agedExotic }, { tide: full }])),
    ).toBe(false);
    expect(owed(days([{}, { finishedAge: RULES.egg.agedExotic }]), null)).toBe(
      false,
    );
  });
});

describe("riddles in the board log (SPEC.md Riddles)", () => {
  it("puts each stored riddle on the day it was written, as a hint", () => {
    const tasks: GameTask[] = [
      { eff: date(2), done: true, doneDate: date(2), days: [date(2)] },
    ];
    const riddles = [
      {
        biome: 0,
        phase: 2,
        text: "Something tall waits where the light thins.",
        date: date(2),
      },
      { biome: 1, phase: 0, text: "Past the reef, dry ground.", date: date(3) },
      { biome: 0, phase: 3, text: "Not yet.", date: date(9) },
    ];
    const game = deriveGame({ today: date(3), start: date(1), tasks, riddles });
    const hints = game.log.filter((line) => line.kind === "hint");
    expect(hints.map((line) => [line.date, line.text])).toEqual([
      [
        date(2),
        "Riddle for phase 3: “Something tall waits where the light thins.”",
      ],
      [date(3), "Riddle for biome 2: “Past the reef, dry ground.”"],
    ]);
    expect(
      game.log.filter((line) => line.date === date(2)).map((line) => line.what),
    ).toEqual(["fullRing", "riddle"]);
  });
});

describe("the nudge block (SPEC.md Nudges)", () => {
  const residents = residentFates(
    [{ id: "r1", species: "crab", biome: 0, arrived: date(1) }],
    [
      { date: date(1), tide: dayTide(2, 0), biome: 0 },
      { date: date(2), tide: dayTide(4, 1), biome: 0 },
    ],
  );
  const base = {
    today: date(2),
    biome: 0,
    nameOf: (id: string) => (id === "r1" ? "Pip" : null),
    habits: [],
    now: 1,
  };

  it("says what is left today and what finishing it saves: the egg, hungry residents, the dusk level", () => {
    const egg = deriveGame({
      today: date(1),
      start: date(1),
      eggsFrom: date(1),
      tasks: [{ eff: date(1), done: false, days: [date(1)] }],
    }).eggs.today;
    const nudge = boardNudge({
      ...base,
      hour: RULES.tide.warnAt,
      ring: { committed: 9, done: 1, target: 4 },
      egg,
      residents,
    });
    expect(nudge).toMatchObject({
      day: date(2),
      tasks: { committed: 9, done: 1, target: 4, left: 3 },
      egg: { rarity: "common", outcome: "waiting", atRisk: true },
      residents: {
        living: 1,
        hunger: 1,
        hungerTonight: 2,
        toFeed: 3,
        sulk: "starts",
      },
      dusk: {
        level: "amber",
        warnAt: RULES.tide.warnAt,
        lastChanceAt: RULES.tide.lastChanceAt,
      },
      actionable: true,
      updated_at: 1,
    });
  });

  it("names who moves on (or dies, in hard mode) tonight, and leaves the Ecosystem out when it is off", () => {
    const hungry = (hardMode: boolean) =>
      residentFates(
        [{ id: "r1", species: "crab", biome: 0, arrived: date(1) }],
        [1, 2, 3, 4].map((day) => ({
          date: date(day),
          tide: dayTide(2, 0),
          biome: 0,
          hardMode,
        })),
      );
    expect(
      boardNudge({
        ...base,
        today: date(4),
        hour: 9,
        ring: { committed: 2, done: 0 },
        egg: null,
        residents: hungry(false),
      }).residents,
    ).toMatchObject({
      leavesTonight: { id: "r1", name: "Pip", dies: false },
      sulk: "goesOn",
    });
    expect(
      boardNudge({
        ...base,
        today: date(4),
        hour: 9,
        ring: { committed: 2, done: 0 },
        egg: null,
        residents: hungry(true),
      }).residents?.leavesTonight,
    ).toEqual({ id: "r1", name: "Pip", dies: true });
    /* nothing committed today leaves hunger as it is: residents already sulking go on sulking, they don't start */
    const idle = residentFates(
      [{ id: "r1", species: "crab", biome: 0, arrived: date(1) }],
      [
        ...[1, 2].map((day) => ({
          date: date(day),
          tide: dayTide(2, 0),
          biome: 0,
        })),
        { date: date(3), tide: dayTide(0, 0), biome: 0 },
      ],
    );
    expect(
      boardNudge({
        ...base,
        today: date(3),
        hour: 9,
        ring: null,
        egg: null,
        residents: idle,
      }).residents,
    ).toMatchObject({
      hunger: RULES.resident.sulkAt,
      hungerTonight: RULES.resident.sulkAt,
      sulk: "goesOn",
    });
    const off = boardNudge({
      ...base,
      hour: 9,
      ring: null,
      egg: null,
      residents: null,
    });
    expect(off).toMatchObject({
      tasks: { committed: 0, done: 0, left: 0 },
      egg: null,
      residents: null,
      dusk: { level: null },
      actionable: false,
    });
    expect(
      boardNudge({
        ...base,
        hour: 9,
        ring: null,
        egg: null,
        residents: null,
        habits: [{ name: "Stretch", daily: true, need: 1, last: false }],
      }).actionable,
    ).toBe(true);
  });
});
