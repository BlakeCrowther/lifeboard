/* Every tunable game number. SPEC.md names each leaf as `section.key = value`; tools/spec-check.ts holds them equal.
   Mutable on purpose: the balance sim (tools/sim.ts) overrides entries from its command line. */

export type Rarity = "common" | "rare" | "exotic";
/** A roster entry's rarity: "rare" or "exotic" as written, anything else common. */
export const asRarity = (value: string | null | undefined): Rarity =>
  value === "rare" || value === "exotic" ? value : "common";
export type WeekResult = "died" | "floor" | "target" | "above";

export const RULES = {
  /* one plant at a time per plot (habit): it blooms or dies, shows that for bloomWeeks / restWeeks, is pressed, and a new seed goes in.
     seasons are the real calendar seasons (meteorological, by hemisphere): flavour and reviews only, they don't end plants.
     points: what each growing week adds to the plant's score; rarity: score needed for the next seed. */
  garden: {
    stages: ["seed", "sprout", "leafy", "bud", "bloom"],
    bloomWeeks: 1,
    restWeeks: 1,
    points: { floor: 1, target: 2, above: 3 },
    rarity: { rare: 6, exotic: 10 },
    mutation: 0.05,
    wilt: false,
    hemisphere: "north" as "north" | "south",
  },
  /* the daily ring (SPEC.md Ring %): it closes at the day's pace, the median tasks done on committed days over the last
     paceDays, kept within paceMin..paceMax; paceDefault until paceMinDays committed days are known. Each task done past a
     full ring earns overflowPts Growth, up to overflowCap a day. A day counts at most quickWins quick wins and perParent
     tasks of one parent; the rest count as overflow only. */
  ring: {
    paceDays: 28,
    paceMinDays: 7,
    paceMin: 3,
    paceMax: 8,
    paceDefault: 4,
    overflowPts: 2,
    overflowCap: 10,
    quickWins: 1,
    perParent: 2,
  },
  /* Break into steps (SPEC.md): a task pushed `pushes`+ times shows a Split? chip; Not now hides it for snoozeDays */
  split: { pushes: 3, snoozeDays: 7 },
  /* murkPerPush: murk weight of each push of a task that isn't overdue (an overdue one weighs 1).
     lossBelow/lossPts: a committed day under this ring % takes Growth back; blightDrainAt/blightDrain: so does a day with
     blight at or above this share (blight x blightDrain); lossCap: the most one day can take.
     minDaily/minBestShare: the pace that sizes a biome's phases never falls under the lower of minDaily and this share of
     your best trailing pace, so slack doesn't make the next biome cheaper.
     warnAt/lastChanceAt: the board's local hour from which a ring that isn't full shows the dusk warning, amber then red. */
  tide: {
    perPct: 10,
    fullBonus: 5,
    phases: 5,
    targetWeeks: 4.5,
    defaultDaily: 9,
    trailingDays: 28,
    cloudyAt: 10,
    murkPerPush: 0.34,
    blightAfter: 4,
    blightAt: 10,
    lossBelow: 0.25,
    lossPts: 5,
    blightDrainAt: 0.5,
    blightDrain: 5,
    lossCap: 10,
    minDaily: 9,
    minBestShare: 0.75,
    warnAt: 18,
    lastChanceAt: 21,
  },
  /* the daily egg. rareChance + streakBonus per full-ring day in a row, up to rareMax; agedBonus when a task agedRare+ days old
     was finished the day before; one agedExotic+ days old makes the egg exotic (exoticPerBiome hatched per biome).
     A hatchling is drawn at juvenileScale until it has been fed growDays days. */
  egg: {
    rareChance: 0.1,
    streakBonus: 0.05,
    rareMax: 0.3,
    agedBonus: 0.1,
    agedRare: 7,
    agedExotic: 30,
    exoticPerBiome: 1,
    juvenileScale: 0.5,
    growDays: 7,
  },
  /* fedAt: ring share that feeds every resident; sulkAt, leaveAt: hungry days in a row; cap: residents living in one biome */
  resident: { fedAt: 1, sulkAt: 2, leaveAt: 4, cap: 8 },
  bleach: { days: 14, below: 0.25, recoverDays: 7, recoverAt: 0.5 },
  /* feedings: decks a day, perFeeding cards each; the waking day dayStart..dayEnd (hours) splits evenly between them.
     hideAfter: days without a lesson before creatures hide; lowFill: the pool is low when the next 7 days fill less than this
     share of the feedings' room (SPEC.md Lessons "Pool") */
  lessons: {
    intervals: [3, 7, 21],
    feedings: 2,
    perFeeding: 5,
    dayStart: 6,
    dayEnd: 22,
    hideAfter: 3,
    lowFill: 0.25,
  },
  /* break overlay: each skipped break costs this much growth (never below the current phase) */
  breaks: { skipCost: 5 },
  /* the board's queue: species of each rarity the current biome's pool keeps that no resident there has yet, so an egg always
     hatches something new; the daily routine builds the shortfall */
  pool: { common: 2, rare: 1 },
};

export type GameRules = typeof RULES;
export type LessonRules = GameRules["lessons"];
