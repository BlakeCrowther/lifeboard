import { describe, expect, it } from "vitest";
import { RULES } from "../../game/index.ts";
import { residentFromUrl } from "../index.ts";
import {
  atProgress,
  biomeFor,
  biomeRoster,
  clearOfNursery,
  createSeededRandom,
  createWatchTimer,
  DEFAULT_SIZES,
  FIELD_CAP,
  fieldLook,
  fieldOfView,
  growOrder,
  hatchPool,
  hookFromUrl,
  infoLine,
  JUVENILE_SCALE,
  landmarkCost,
  leavingNotice,
  livingResidentChip,
  MEMORIAL_CAP,
  memorialKind,
  memorialSpots,
  nextDayRecord,
  NURSERY_SPOT,
  openRadius,
  phaseAt,
  phaseFill,
  phaseLabel,
  pieceShown,
  piecesShown,
  pinPhase,
  placementPhase,
  progressAt,
  readBiomes,
  readRoster,
  readSceneHooks,
  readSpec,
  residentSpawns,
  restSpec,
  rosterIdFor,
  sceneKeyOf,
  sceneryChange,
  sceneryPlan,
  seasonValue,
  sizeAt,
  spawnsKey,
  TRINKET_CAP,
  trinketSpots,
  unlockShare,
  residentChip,
  weatherAmounts,
  YESTERDAY_SPOT,
  FEED_VIEW,
  feedDropPoint,
  hideAction,
  type PhaseAt,
  type ResidentsView,
  type SceneView,
  type Vec3,
} from "../scene-rules.ts";

const PAGE = "https://board.example/";
/** distance between two floor spots */
const apart = (
  a: readonly [number, number],
  b: readonly [number, number],
): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("url hooks", () => {
  it("reads the resident from the query, the hash pair or the plain hash name", () => {
    expect(residentFromUrl(PAGE + "?resident=clownfish")).toBe("clownfish");
    expect(residentFromUrl(PAGE + "#eco&resident=sea-hare")).toBe("sea-hare");
    expect(residentFromUrl(PAGE + "#resident-moon_jelly")).toBe("moon_jelly");
    expect(residentFromUrl(PAGE + "#labs-resident-moon_jelly")).toBe(
      "moon_jelly",
    );
    expect(residentFromUrl(PAGE + "#eco")).toBeNull();
  });
  it("reads a hook as name=value or name-value in the hash", () => {
    expect(hookFromUrl("phase", PAGE + "#phase-3")).toBe("3");
    expect(hookFromUrl("scene", PAGE + "?scene=kelp")).toBe("kelp");
    const hooks = readSceneHooks(
      PAGE +
        "?month=7&perch=1&inspect=sea_fan&inspect_src=out/sea_fan-glb.js#phase=2",
    );
    expect(hooks).toMatchObject({
      forcedPhase: 2,
      forcedMonth: 7,
      forcedPerch: true,
      inspectId: "sea_fan",
      inspectSrc: "out/sea_fan-glb.js",
      forcedScene: null,
      forcedResident: null,
    });
  });
});

describe("weather and season", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  it("turns condition text into amounts", () => {
    expect(
      weatherAmounts(
        { condition: "Light rain showers", at: now - 3600e3 },
        null,
        now,
      ),
    ).toEqual({ cloud: 0.65, rain: 0.65, fog: 0, snow: 0, storm: 0 });
    expect(
      weatherAmounts({ condition: "Thunderstorm", at: now }, null, now),
    ).toEqual({ cloud: 1, rain: 1, fog: 0, snow: 0, storm: 1 });
    expect(weatherAmounts(null, "Mostly cloudy, mist", now)).toEqual({
      cloud: 0.65,
      rain: 0,
      fog: 0.5,
      snow: 0,
      storm: 0,
    });
  });
  it("treats a reading older than 12 hours as clear", () => {
    expect(
      weatherAmounts({ condition: "Snow", at: now - 13 * 3600e3 }, null, now),
    ).toEqual({ cloud: 0, rain: 0, fog: 0, snow: 0, storm: 0 });
  });
  it("maps a forced month to its mid-month season", () => {
    expect(seasonValue(7, new Date(now))).toBeCloseTo(0.9059, 3);
    expect(seasonValue(1, new Date(now))).toBeCloseTo(-0.9052, 3);
  });
});

describe("manifests", () => {
  /* a creature of biome 0, one listed for no biome, and one of biome 1 */
  const creatures = readRoster({
    models: [
      { id: "crab", js: "c.js", biome: 0 },
      { id: "drifter", js: "d.js" },
      { id: "fox", js: "f.js", biome: 1 },
    ],
  });
  it("splits a v2 roster by kind and drops entries without an id", () => {
    const roster = readRoster({
      models: [
        { id: "clownfish", js: "assets/c.js", biome: 0 },
        { id: "fern", kind: "plant", js: "p.js" },
        { id: "kelp_stand", kind: "scenery", js: "s.js" },
        { js: "x.js" },
      ],
    });
    expect(roster.creatures.map((entry) => entry.id)).toEqual(["clownfish"]);
    expect(roster.plants.map((entry) => entry.id)).toEqual(["fern"]);
    expect(roster.scenery.map((entry) => entry.id)).toEqual(["kelp_stand"]);
  });
  it("wraps a biome id round the list and falls back by medium for the scene key", () => {
    const biomes = readBiomes({
      biomes: [
        { id: 0, name: "Coral shallows", medium: "water" },
        { id: 1, name: "Meadow", medium: "land" },
      ],
    });
    expect(biomeFor(biomes, true, 3).name).toBe("Meadow");
    expect(biomeFor([], false, 4).name).toBe("Coral shallows");
    expect(biomeFor([], true, 4).name).toBe("Uncharted");
    expect(sceneKeyOf({ id: 1, name: "Meadow", medium: "land" }, null)).toBe(
      "meadow",
    );
    expect(sceneKeyOf({ id: 1, name: "Meadow", medium: "land" }, "kelp")).toBe(
      "kelp",
    );
  });
  it("lists a biome's own creatures, and in water the ones listed for no biome", () => {
    expect(biomeRoster(creatures, 0, "water").map((entry) => entry.id)).toEqual(
      ["crab", "drifter"],
    );
    expect(biomeRoster(creatures, 1, "land").map((entry) => entry.id)).toEqual([
      "fox",
    ]);
  });
  it("hatches from the game biome's creatures, wrapped round the biomes like the scene", () => {
    const biomes = readBiomes({
      biomes: [
        { id: 0, name: "Coral shallows", medium: "water" },
        { id: 1, name: "Meadow", medium: "land" },
      ],
    });
    expect(
      hatchPool(creatures, biomes, true, 3).map((entry) => entry.id),
    ).toEqual(["fox"]);
    expect(
      hatchPool(creatures, biomes, true, 0).map((entry) => entry.id),
    ).toEqual(["crab", "drifter"]);
    expect(hatchPool(creatures, [], false, 2).map((entry) => entry.id)).toEqual(
      ["crab", "drifter"],
    );
  });
  it("reads the shelter from the spec", () => {
    expect(readSpec({ name: "Crab", ecosystem: { anchor: "kelp" } })).toEqual({
      name: "Crab",
      shelter: "kelp",
    });
  });
});

describe("growth", () => {
  const reef = {
    biome: 0,
    phase: 1,
    phases: 5,
    pts: 30,
    next: 40,
    prev: 20,
    bleached: false,
  };
  it("reads the phase and how full it is, from Growth between its thresholds or a preview pin", () => {
    expect(phaseAt({ reef })).toEqual({ phase: 1, fill: 0.5 });
    expect(phaseAt({ reef: { ...reef, pts: 47 } })).toEqual({
      phase: 1,
      fill: 1,
    }); /* one phase a day: Growth past it waits */
    expect(phaseAt({ reef, pf: 0.5 })).toEqual({ phase: 2, fill: 0.5 });
    expect(phaseAt({ reef, pinnedPhase: true })).toEqual({ phase: 1, fill: 1 });
  });
  it("keeps a full phase short of the next in the day record, so reading it back never reaches the next phase's landmark", () => {
    expect(progressAt({ phase: 1, fill: 0.5 })).toBeCloseTo(0.3, 9);
    expect(atProgress(progressAt({ phase: 1, fill: 1 })).phase).toBe(1);
    expect(atProgress(0.4)).toEqual({ phase: 2, fill: 0 });
    expect(atProgress(1)).toEqual({ phase: 4, fill: 1 });
  });
  it("pins the phase from ?phase=", () => {
    const view: SceneView = {
      reef,
      cloudiness: 0,
      blight: 0,
      todayTide: null,
      overdue: 0,
      breaks: { sad: false, skipsToday: 0, lost: 0 },
      lessons: { hide: false, daysSince: null },
    };
    expect(pinPhase(view, 4).reef.phase).toBe(3);
    expect(pinPhase(view, 9).reef.phase).toBe(4);
    expect(pinPhase(view, null)).toBe(view);
  });
  it("remembers the start of the day, carrying yesterday over in the same biome", () => {
    expect(nextDayRecord(null, "2026-11-21", 0, 0.3)).toEqual({
      d: "2026-11-21",
      b: 0,
      f: 0.3,
      fEnd: 0.3,
    });
    expect(
      nextDayRecord(
        { d: "2026-11-21", b: 0, f: 0.2, fEnd: 0.25 },
        "2026-11-21",
        0,
        0.3,
      ),
    ).toEqual({ d: "2026-11-21", b: 0, f: 0.2, fEnd: 0.3 });
    expect(
      nextDayRecord(
        { d: "2026-11-20", b: 0, f: 0.1, fEnd: 0.25 },
        "2026-11-21",
        0,
        0.3,
      ),
    ).toEqual({ d: "2026-11-21", b: 0, f: 0.25, fEnd: 0.3 });
    expect(
      nextDayRecord(
        { d: "2026-11-20", b: 1, f: 0.1, fEnd: 0.25 },
        "2026-11-21",
        0,
        0.3,
      ),
    ).toEqual({ d: "2026-11-21", b: 0, f: 0.3, fEnd: 0.3 });
  });
  it("spreads copies over a phase range and unlocks a phase landmark last", () => {
    expect([0, 1, 2, 3].map((k) => placementPhase([1, 2], k, 4))).toEqual([
      1, 1, 2, 2,
    ]);
    expect(unlockShare(1, 0, 3)).toBeCloseTo(0.2, 9);
    expect(unlockShare(1, 1, 3)).toBeCloseTo(0.26667, 4);
    expect(unlockShare(1, 2, 3)).toBeCloseTo(0.3999, 9);
    expect(unlockShare(2, 0, 1)).toBeCloseTo(0.4, 9);
  });
  it("keeps the seeded layout sequence", () => {
    const random = createSeededRandom(7);
    const first = [random.next(), random.next()];
    random.reset();
    expect([random.next(), random.next()]).toEqual(first);
    expect(first).toEqual([0.011704753153026104, 0.06195825757458806]);
  });
});

describe("phases fill the scene", () => {
  const phasesFormat = readBiomes({
    biomes: [
      {
        id: 0,
        name: "Lagoon",
        space: 0.2,
        phases: [
          {
            size: 1,
            scenery: [
              { id: "grass", mode: "field", count: [10, 40], scale: [0.3, 1] },
              { id: "shell", mode: "scatter", count: 5, area: "edge" },
            ],
          },
          {
            size: 1.1,
            landmark: "arch",
            scenery: [
              { id: "tuft", mode: "cluster", count: 6, pass_through: true },
            ],
          },
          {
            size: 1.2,
            scenery: [
              { id: "tuft", mode: "landmark", scale: [2, 2.2] },
              { id: "shell", mode: "bogus", count: 3 },
            ],
          },
        ],
      },
    ],
  })[0];
  const flatFormat = readBiomes({
    biomes: [
      {
        id: 0,
        name: "Lagoon",
        scenery: [
          { id: "shell", count: 6, spread: "scatter", phase: 0 },
          {
            id: "tuft",
            count: 5,
            spread: "cluster",
            phase: 0,
            pass_through: true,
          },
          { id: "blades", count: 12, spread: "edge", phases: [1, 3] },
          {
            id: "tuft",
            count: 8,
            spread: "back",
            phases: [3, 4],
            landmark: true,
          },
        ],
      },
    ],
  })[0];
  it("reads the phases format: sizes, swimming room, fill modes, a phase landmark placed first", () => {
    const plan = phasesFormat ? sceneryPlan(phasesFormat) : null;
    expect(plan?.space).toBe(0.2);
    expect(plan?.sizes).toEqual([
      1,
      1.1,
      1.2,
      DEFAULT_SIZES[3],
      DEFAULT_SIZES[4],
    ]);
    expect(plan?.placeSizes).toEqual(plan?.sizes);
    expect(
      plan?.entries.map((entry) => [
        entry.id,
        entry.mode,
        entry.phases[0],
        entry.count,
      ]),
    ).toEqual([
      ["grass", "field", 0, [10, 40]],
      ["shell", "scatter", 0, [5, 5]],
      ["arch", "landmark", 1, [1, 1]],
      ["tuft", "cluster", 1, [6, 6]],
      ["tuft", "landmark", 2, [1, 1]],
      ["shell", "scatter", 2, [3, 3]],
    ]);
    expect(plan?.entries[1]?.area).toBe("edge");
    expect(plan?.entries[3]?.pass_through).toBe(true);
  });
  it("maps an older flat scenery list onto fill modes on the default sizes", () => {
    const plan = flatFormat ? sceneryPlan(flatFormat) : null;
    expect(plan?.space).toBeNull();
    expect(plan?.sizes).toEqual(DEFAULT_SIZES);
    expect(plan?.placeSizes).toEqual([
      1, 1, 1, 1, 1,
    ]); /* its pieces keep the places they had; only the camera steps out */
    expect(
      plan?.entries.map((entry) => [
        entry.mode,
        entry.area,
        entry.phases,
        entry.count[1],
        entry.lastIsLandmark,
      ]),
    ).toEqual([
      ["scatter", "floor", [0, 0], 6, false],
      ["cluster", "floor", [0, 0], 5, false],
      ["scatter", "edge", [1, 3], 12, false],
      ["scatter", "back", [3, 4], 8, true],
    ]);
    expect(sceneryPlan({})).toBeNull();
    expect(openRadius(null, 1)).toBe(
      1.8,
    ); /* the older fixed swimming room, so those layouts keep their place */
  });
  it("shows scatter and cluster pieces one by one through the phase, never a bare phase, and every piece once it has passed", () => {
    const at = (phase: number, fill: number): PhaseAt => ({ phase, fill });
    expect(
      [0, 0.3, 0.5, 0.99, 1].map((fill) => piecesShown("scatter", 4, fill)),
    ).toEqual([1, 2, 3, 4, 4]);
    expect(piecesShown("cluster", 4, null)).toBe(0);
    const third = { entry: 0, mode: "scatter" as const, index: 2, of: 4 };
    expect(
      [at(1, 0.9), at(2, 0.4), at(2, 0.5), at(3, 0)].map((now) =>
        pieceShown(third, 2, now),
      ),
    ).toEqual([false, false, true, true]);
  });
  it("runs in reverse when Growth is lost: pieces leave, a lost phase takes its landmark", () => {
    const landmark = { entry: 1, mode: "landmark" as const, index: 0, of: 1 };
    expect(pieceShown(landmark, 2, { phase: 2, fill: 0 })).toBe(true);
    expect(pieceShown(landmark, 2, { phase: 1, fill: 1 })).toBe(false);
    expect(piecesShown("scatter", 8, 0.8)).toBeGreaterThan(
      piecesShown("scatter", 8, 0.3),
    );
    expect(fieldLook([10, 40], [0.3, 1], 0.2).count).toBeLessThan(
      fieldLook([10, 40], [0.3, 1], 0.9).count,
    );
  });
  it("grows a field from many tiny pieces to its full count and height, capped", () => {
    expect(fieldLook([10, 40], [0.3, 1], 0)).toEqual({ count: 10, scale: 0.3 });
    expect(fieldLook([10, 40], [0.3, 1], 1)).toEqual({ count: 40, scale: 1 });
    expect(fieldLook([10, 40], [0.3, 1], null)).toEqual({ count: 0, scale: 0 });
    expect(fieldLook([10, 900], [0.3, 1], 1).count).toBe(FIELD_CAP);
  });
  it("plays a phase change once it can be seen, and shows a new biome as it stands instead of running the last one backward", () => {
    const full = { phase: 4, fill: 1 };
    expect(sceneryChange(null, null, full, 0, false)).toBe("fresh");
    expect(sceneryChange(full, 0, { phase: 0, fill: 0 }, 1, true)).toBe(
      "fresh",
    );
    expect(
      sceneryChange({ phase: 1, fill: 1 }, 0, { phase: 2, fill: 0 }, 0, false),
    ).toBe("wait");
    expect(
      sceneryChange({ phase: 1, fill: 1 }, 0, { phase: 2, fill: 0 }, 0, true),
    ).toBe("play");
    expect(
      sceneryChange(
        { phase: 1, fill: 0.2 },
        0,
        { phase: 1, fill: 0.6 },
        0,
        false,
      ),
    ).toBe("play");
  });
  it("grows a cluster outward from its centre", () => {
    expect(
      growOrder(
        "cluster",
        [
          [3, 0],
          [0.5, 0],
          [1.5, 0],
        ],
        [0, 0],
      ),
    ).toEqual([1, 2, 0]);
    expect(
      growOrder(
        "scatter",
        [
          [3, 0],
          [0.5, 0],
        ],
        [0, 0],
      ),
    ).toEqual([0, 1]);
  });
  it("steps the floor out with the phase and keeps a lost phase's size with it", () => {
    expect(sizeAt([1, 1.1, 1.2, 1.3, 1.4], 3)).toBe(1.3);
    expect(sizeAt([1, 1.1], 7)).toBe(1.1);
    expect(openRadius(0.3, 1.2)).toBeGreaterThan(openRadius(0.3, 1));
  });
  it("moves a piece out of the nursery's clearing without a random draw, and leaves one outside alone", () => {
    const [x, z] = clearOfNursery(
      NURSERY_SPOT[0] + 0.1,
      NURSERY_SPOT[1] - 0.05,
    );
    expect(
      Math.hypot(x - NURSERY_SPOT[0], z - NURSERY_SPOT[1]),
    ).toBeGreaterThanOrEqual(0.69);
    expect(clearOfNursery(3, -2)).toEqual([3, -2]);
    const [cx, cz] = clearOfNursery(0.2, 2.2, [[0, 2.2, 1.2]]);
    expect(Math.hypot(cx, cz - 2.2)).toBeGreaterThanOrEqual(1.2);
  });
  it("stands a landmark in view: not behind a rock, on one, or in the swimming room", () => {
    const backRock = [[0, -3, 1.5]] as const;
    expect(landmarkCost(4, -5, backRock, 1.8, 1)).toBe(0);
    expect(landmarkCost(0, -5.5, backRock, 1.8, 1)).toBeGreaterThan(0);
    expect(landmarkCost(0.5, -3.2, backRock, 1.8, 1)).toBeGreaterThan(0);
    expect(landmarkCost(0, -5.5, [], 1.8, 1)).toBe(0);
    expect(landmarkCost(0.5, -1.5, [], 1.8, 1)).toBeGreaterThan(0);
  });
});

describe("resting", () => {
  it("takes the roster rest first and fills the defaults", () => {
    expect(
      restSpec(
        { on: "rock", pose: "cling" },
        { on: "sand", pose: "lie" },
        null,
        "swim",
      ),
    ).toEqual({
      on: "rock",
      pose: "cling",
      share: 0.35,
      bout: [10, 25],
      sessile: false,
    });
  });
  it("is sessile at full share or when rooted, and never rests on a surface its pose cannot use", () => {
    expect(
      restSpec({ on: "rock", pose: "cling", share: 1 }, undefined, null, "swim")
        ?.sessile,
    ).toBe(true);
    expect(
      restSpec({ on: "sand", pose: "lie" }, undefined, null, "rooted")?.sessile,
    ).toBe(true);
    expect(
      restSpec({ on: "rock", pose: "hang" }, undefined, null, "fly"),
    ).toBeNull();
    expect(restSpec(undefined, undefined, null, "swim")).toBeNull();
  });
  it("takes ?rest=<on>_<pose> over the spec", () => {
    expect(
      restSpec(
        { on: "sand", pose: "lie", share: 0.02 },
        undefined,
        "branch_hang",
        "fly",
      ),
    ).toEqual({
      on: "branch",
      pose: "hang",
      share: 0.05,
      bout: [10, 25],
      sessile: false,
    });
  });
});

describe("card text", () => {
  const view: SceneView = {
    reef: {
      biome: 0,
      phase: 1,
      phases: 5,
      pts: 30.4,
      next: 40,
      prev: 20,
      bleached: true,
    },
    cloudiness: 0,
    blight: 0,
    todayTide: { pct: 0.8, full: false },
    overdue: 2,
    pushed: 1,
    growth: { lostYesterday: 5, atRisk: 0 },
    breaks: { sad: true, skipsToday: 2, lost: 3 },
    lessons: { hide: true, daysSince: 4 },
  };
  /* the same scene with nothing wrong: no bleaching, murk, Growth lost, skipped breaks or hiding */
  const calm: SceneView = {
    ...view,
    reef: { ...view.reef, bleached: false },
    overdue: 0,
    pushed: 0,
    growth: { lostYesterday: 0, atRisk: 0 },
    breaks: { sad: false, skipsToday: 0, lost: 0 },
    lessons: { hide: false, daysSince: 1 },
  };
  it("labels the phase and fills the bar", () => {
    expect(phaseLabel(view.reef)).toBe("Phase 2 of 5 · bleached");
    expect(phaseFill(view.reef)).toBeCloseTo(0.52, 9);
  });
  it("writes the info line", () => {
    expect(
      infoLine(view, { medium: "land", neglect: { murk_name: "mold" } }, [
        "kelp",
      ]),
    ).toBe(
      "30 / 40 Growth · today 80% · new today: kelp · 2 overdue, 1 pushed: mold clouding the air · lost 5 Growth yesterday · skipped 2 breaks · the fish noticed (−3 growth) · no lessons in 4 days · the fish are hiding",
    );
  });
  it("names the resident", () => {
    expect(residentChip("crab", "Crab", null)).toBe("Resident: crab (test)");
    expect(
      residentChip(null, "Moon jelly", { count: 2, rarity: "exotic" }),
    ).toBe("2 residents · newest Moon jelly · exotic");
    expect(residentChip(null, "Crab", { count: 1, rarity: "common" })).toBe(
      "Resident: Crab",
    );
    expect(residentChip(null, null, null)).toBeNull();
  });
  it("names the residents' mood, its cause, and who moves on tonight", () => {
    const residents: ResidentsView = {
      living: [
        { id: "r1", species: "gulf_pipefish", name: "Pip" },
        { id: "r2", species: "ragged_sea_hare" },
      ],
      departing: [],
      hunger: 0,
      mood: "fed",
    };
    expect(infoLine({ ...calm, residents }, {}, [])).toBe(
      "30 / 40 Growth · today 80%",
    );
    expect(
      infoLine(
        { ...calm, residents: { ...residents, hunger: 1, mood: "hungry" } },
        {},
        [],
      ),
    ).toBe(
      "30 / 40 Growth · today 80% · residents are hungry: 1 day without a fed ring",
    );
    const speciesName = (species: string): string =>
      species === "ragged_sea_hare" ? "Ragged Sea Hare" : species;
    expect(
      infoLine(
        {
          ...calm,
          residents: {
            ...residents,
            hunger: 3,
            mood: "sulking",
            leavesTonight: "r2",
          },
        },
        {},
        [],
        speciesName,
      ),
    ).toBe(
      "30 / 40 Growth · today 80% · residents are sulking: 3 days without a fed ring · finish half of today or the Ragged Sea Hare moves on tonight",
    );
    expect(
      infoLine(
        {
          ...calm,
          residents: {
            ...residents,
            hunger: 3,
            mood: "sulking",
            leavesTonight: "r1",
          },
        },
        {},
        [],
      ),
    ).toMatch(/or Pip moves on tonight$/);
    expect(
      infoLine(
        {
          ...calm,
          residents: {
            ...residents,
            hunger: 3,
            mood: "sulking",
            leavesTonight: "r1",
            diesTonight: true,
          },
        },
        {},
        [],
      ),
    ).toMatch(/or Pip dies tonight$/);
  });
  it("names today's egg by rarity before the murk and hunger, and a lost one from yesterday only when there is no egg today", () => {
    expect(
      infoLine(
        { ...calm, egg: { rarity: "common", outcome: "waiting" } },
        {},
        [],
      ),
    ).toBe(
      "30 / 40 Growth · today 80% · an egg hatches when today's ring fills",
    );
    expect(
      infoLine(
        { ...calm, egg: { rarity: "rare", outcome: "waiting" } },
        {},
        [],
      ),
    ).toMatch(/· a rare egg hatches when today's ring fills$/);
    expect(
      infoLine(
        { ...calm, egg: { rarity: "exotic", outcome: "waiting" } },
        {},
        [],
      ),
    ).toMatch(/· an exotic egg hatches when today's ring fills$/);
    expect(
      infoLine(
        {
          ...calm,
          egg: { rarity: "rare", outcome: "hatched" },
          eggYesterday: "lost",
        },
        {},
        [],
      ),
    ).toBe("30 / 40 Growth · today 80% · today's egg hatched");
    expect(infoLine({ ...calm, egg: null, eggYesterday: "lost" }, {}, [])).toBe(
      "30 / 40 Growth · today 80% · yesterday's egg was lost",
    );
    expect(
      infoLine({ ...calm, egg: null, eggYesterday: "hatched" }, {}, []),
    ).toBe("30 / 40 Growth · today 80%");
    const residents: ResidentsView = {
      living: [{ id: "r1", species: "crab" }],
      departing: [],
      hunger: 2,
      mood: "sulking",
    };
    expect(
      infoLine(
        {
          ...calm,
          overdue: 1,
          egg: { rarity: "common", outcome: "waiting" },
          residents,
        },
        {},
        [],
      ),
    ).toBe(
      "30 / 40 Growth · today 80% · an egg hatches when today's ring fills · 1 overdue: murk clouding the water · residents are sulking: 2 days without a fed ring",
    );
  });
  it("says who moved on, and who died", () => {
    expect(
      leavingNotice({ id: "r1", species: "gulf_pipefish", name: "Pip" }),
    ).toBe("Pip went hungry too long and moved on");
    expect(leavingNotice({ id: "r2", species: "moon_jelly", name: " " })).toBe(
      "The moon jelly went hungry too long and moved on",
    );
    expect(
      leavingNotice({
        id: "r1",
        species: "gulf_pipefish",
        name: "Pip",
        died: true,
      }),
    ).toBe("Pip went hungry too long and died");
  });
  it("times a leaving from when the viewer started watching it, not from an earlier look at the scene", () => {
    const watch = createWatchTimer();
    expect(watch.step(1000, true)).toBe(0);
    expect(watch.step(1016, true)).toBe(16);
    expect(watch.step(3000, false)).toBe(0);
    /* nothing was waiting for a long while: the next leaving starts its own stretch */
    expect(watch.step(60_000, true)).toBe(0);
    expect(watch.step(60_400, true)).toBe(400);
    /* the tab was hidden, so no frames came: the stretch restarts on return */
    expect(watch.step(900_000, true)).toBe(0);
  });
  it("counts the living residents and names the newest", () => {
    const describe = (species: string) =>
      species === "moon_jelly"
        ? { name: "Moon Jelly", rarity: "rare" }
        : { name: "Crab", rarity: "common" };
    const residents: ResidentsView = {
      living: [
        { id: "a", species: "crab" },
        { id: "b", species: "moon_jelly" },
      ],
      departing: [{ id: "c", species: "crab" }],
      hunger: 0,
      mood: "fed",
    };
    const chip = livingResidentChip(residents, describe);
    expect(residentChip(null, chip.name, chip.info)).toBe(
      "2 residents · newest Moon Jelly · rare",
    );
    const named = livingResidentChip(
      {
        ...residents,
        living: [{ id: "b", species: "moon_jelly", name: "Glow" }],
      },
      describe,
    );
    expect(residentChip(null, named.name, named.info)).toBe(
      "Resident: Glow · rare",
    );
    const nobody = livingResidentChip({ ...residents, living: [] }, describe);
    expect(residentChip(null, nobody.name, nobody.info)).toBeNull();
  });
  it("widens the field of view on portrait screens", () => {
    expect(fieldOfView(16 / 9)).toBe(45);
    expect(fieldOfView(0.5)).toBe(90);
    expect(fieldOfView(1)).toBeCloseTo(57.82, 1);
  });
});

describe("residents on screen", () => {
  const residents: ResidentsView = {
    living: [{ id: "a", species: "crab", name: "Sid" }],
    departing: [{ id: "b", species: "moon_jelly" }],
    hunger: 4,
    mood: "sulking",
  };
  it("shows the living and each leaving not yet played on this page; none with no residents view or a forced test resident", () => {
    expect(
      residentSpawns(residents, null, new Set())?.map((spawn) => [
        spawn.id,
        spawn.leaving,
      ]),
    ).toEqual([
      ["a", false],
      ["b", true],
    ]);
    expect(
      residentSpawns(residents, null, new Set(["b"]))?.map((spawn) => spawn.id),
    ).toEqual(["a"]);
    expect(residentSpawns(residents, "crab", new Set())).toBeNull();
    expect(residentSpawns(undefined, null, new Set())).toBeNull();
  });
  it("reloads creatures only when who is shown changes, not on a rename or a new mood", () => {
    const shown = spawnsKey(residentSpawns(residents, null, new Set()));
    expect(
      spawnsKey(
        residentSpawns(
          {
            ...residents,
            living: [{ id: "a", species: "crab", name: "Sidney" }],
            hunger: 1,
            mood: "hungry",
          },
          null,
          new Set(),
        ),
      ),
    ).toBe(shown);
    expect(
      spawnsKey(
        residentSpawns({ ...residents, departing: [] }, null, new Set()),
      ),
    ).not.toBe(shown);
    expect(
      spawnsKey(
        residentSpawns(
          {
            ...residents,
            living: [...residents.living, { id: "b", species: "moon_jelly" }],
            departing: [],
          },
          null,
          new Set(),
        ),
      ),
    ).not.toBe(shown);
    expect(spawnsKey(null)).not.toBe(spawnsKey([]));
  });
  it("keeps a juvenile on screen as it grows up (no reload)", () => {
    const young = spawnsKey(
      residentSpawns(
        {
          ...residents,
          living: [{ id: "a", species: "crab", juvenile: true }],
        },
        null,
        new Set(),
      ),
    );
    expect(
      spawnsKey(
        residentSpawns(
          {
            ...residents,
            living: [{ id: "a", species: "crab", juvenile: false }],
          },
          null,
          new Set(),
        ),
      ),
    ).toBe(young);
  });
  it("finds a resident's creature by roster id, or by a name stored in its place", () => {
    const roster = [
      { id: "gulf_pipefish", names: [] },
      { id: "moon_jelly_b", names: ["Moon Jelly"] },
    ];
    expect(rosterIdFor("gulf_pipefish", roster)).toBe("gulf_pipefish");
    expect(rosterIdFor("Gulf Pipefish", roster)).toBe("gulf_pipefish");
    expect(rosterIdFor("Moon Jelly", roster)).toBe("moon_jelly_b");
    expect(rosterIdFor("kraken", roster)).toBeNull();
  });
});

describe("nursery", () => {
  it("lays trinkets round the nest, clear of both eggs and each other, and draws at most the cap", () => {
    const spots = trinketSpots(40);
    expect(spots).toHaveLength(TRINKET_CAP);
    for (const [i, spot] of spots.entries()) {
      expect(apart(spot, NURSERY_SPOT)).toBeGreaterThanOrEqual(0.32);
      expect(apart(spot, YESTERDAY_SPOT)).toBeGreaterThanOrEqual(0.3);
      expect(apart(spot, NURSERY_SPOT)).toBeLessThan(0.9);
      for (const other of spots.slice(i + 1))
        expect(apart(spot, other)).toBeGreaterThanOrEqual(0.15);
    }
    expect(trinketSpots(0)).toEqual([]);
  });
  it("never moves a trinket when another arrives", () => {
    expect(trinketSpots(5)).toEqual(trinketSpots(TRINKET_CAP).slice(0, 5));
  });
  it("draws a juvenile at the game's egg.juvenileScale", () => {
    expect(JUVENILE_SCALE).toBe(RULES.egg.juvenileScale);
  });
});

describe("memorials", () => {
  it("lays memorials at the front, clear of the nursery, its trinkets, the scenery and each other, and draws at most the cap", () => {
    const rock = [0.9, 1.1, 0.5] as const;
    const spots = memorialSpots(40, [rock]);
    expect(spots).toHaveLength(MEMORIAL_CAP);
    for (const [i, spot] of spots.entries()) {
      expect(apart(spot, NURSERY_SPOT)).toBeGreaterThanOrEqual(1.1);
      expect(apart(spot, YESTERDAY_SPOT)).toBeGreaterThanOrEqual(1.1);
      for (const trinket of trinketSpots(TRINKET_CAP))
        expect(apart(spot, trinket)).toBeGreaterThanOrEqual(0.3);
      expect(apart(spot, [rock[0], rock[1]])).toBeGreaterThanOrEqual(rock[2]);
      expect(spot[1]).toBeGreaterThanOrEqual(1);
      for (const other of spots.slice(i + 1))
        expect(apart(spot, other)).toBeGreaterThanOrEqual(0.42);
    }
    expect(memorialSpots(0)).toEqual([]);
  });
  it("never moves a memorial when another resident dies", () => {
    expect(memorialSpots(3, [[1, 1, 0.4]])).toEqual(
      memorialSpots(MEMORIAL_CAP, [[1, 1, 0.4]]).slice(0, 3),
    );
  });
  it("leaves a shell under water, a feather in the air and bones on land", () => {
    expect([
      memorialKind("water"),
      memorialKind("air"),
      memorialKind("land"),
      memorialKind(null),
    ]).toEqual(["shell", "feather", "bones", "shell"]);
  });
});

/* the engine's camera: 7.4 out on the orbit, 2.1 up, looking at (0, 1, -0.6) */
function boardCamera(orbit: number): { position: Vec3; forward: Vec3 } {
  const position = {
    x: Math.sin(orbit) * 7.4,
    y: 2.1,
    z: Math.cos(orbit) * 7.4,
  };
  const to = { x: -position.x, y: 1 - position.y, z: -0.6 - position.z };
  const length = Math.hypot(to.x, to.y, to.z);
  return {
    position,
    forward: { x: to.x / length, y: to.y / length, z: to.z / length },
  };
}
/** where a world point lands on the card: x and y in -1..1 (y = 1 is the top edge), as the camera sees it */
function project(
  camera: { position: Vec3; forward: Vec3 },
  point: Vec3,
  fov: number,
  aspect: number,
): { x: number; y: number; depth: number } {
  const { position, forward } = camera;
  const length = Math.hypot(forward.x, forward.z);
  const right = { x: -forward.z / length, z: forward.x / length };
  const up = {
    x: -forward.y * right.z,
    y: right.z * forward.x - right.x * forward.z,
    z: forward.y * right.x,
  };
  const d = {
    x: point.x - position.x,
    y: point.y - position.y,
    z: point.z - position.z,
  };
  const depth = d.x * forward.x + d.y * forward.y + d.z * forward.z;
  const tan = Math.tan((fov * Math.PI) / 360);
  return {
    x: (d.x * right.x + d.z * right.z) / (depth * tan * aspect),
    y: (d.x * up.x + d.y * up.y + d.z * up.z) / (depth * tan),
    depth,
  };
}

describe("feeding view", () => {
  const shapes = [
    { name: "phone portrait", aspect: 0.5 },
    { name: "inline 4:3", aspect: 4 / 3 },
    { name: "desktop wide", aspect: 2.4 },
  ];
  for (const shape of shapes) {
    it(`starts the drop on screen, below the top chips (${shape.name})`, () => {
      const fov = fieldOfView(shape.aspect);
      for (const orbit of [-0.22, 0, 0.22]) {
        const camera = boardCamera(orbit);
        for (const column of [
          { x: 0, z: 1 },
          { x: 3.5, z: 3 },
          { x: -4, z: 4.5 },
          { x: 2, z: -3 },
        ]) {
          const start = feedDropPoint(
            camera.position,
            camera.forward,
            fov,
            shape.aspect,
            column,
            { x: 0, z: -0.6 },
          );
          expect(start).not.toBeNull();
          if (!start) continue;
          const seen = project(camera, start, fov, shape.aspect);
          expect(seen.depth).toBeGreaterThan(0);
          expect(seen.y).toBeCloseTo(FEED_VIEW.top, 3);
          expect(Math.abs(seen.x)).toBeLessThanOrEqual(FEED_VIEW.side + 1e-6);
        }
      }
    });
  }
  it("the old fixed 3.6 to 4.4 drop sat under the top edge or past it on the inline card", () => {
    const camera = boardCamera(0);
    const fov = fieldOfView(4 / 3);
    const top = project(camera, { x: 0, y: 4.4, z: 3 }, fov, 4 / 3).y;
    const low = project(camera, { x: 0, y: 3.6, z: 3 }, fov, 4 / 3).y;
    expect(top).toBeGreaterThan(0.85);
    expect(low).toBeGreaterThan(FEED_VIEW.top);
  });
});

describe("hiding", () => {
  const base = { state: "roam", hiding: true, hasFood: false, rooted: false };
  it("tucks in a roaming creature, and a new resident still swimming in, when the lessons lapsed", () => {
    expect(hideAction(base)).toBe("hide");
    expect(hideAction({ ...base, state: "enter" })).toBe("hide");
  });
  it("leaves rooted creatures, creatures busy eating or resting, and a fed scene alone", () => {
    expect(hideAction({ ...base, rooted: true })).toBe("none");
    expect(hideAction({ ...base, state: "eat" })).toBe("none");
    expect(hideAction({ ...base, state: "perched" })).toBe("none");
    expect(hideAction({ ...base, hasFood: true })).toBe("none");
  });
  it("brings a hider out when lessons resume or food drops", () => {
    expect(hideAction({ ...base, state: "hide", hiding: false })).toBe(
      "emerge",
    );
    expect(hideAction({ ...base, state: "hide", hasFood: true })).toBe(
      "emerge",
    );
    expect(hideAction({ ...base, state: "hide" })).toBe("none");
  });
});
