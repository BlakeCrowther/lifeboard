/* Ecosystem growth from the daily ring: Growth points, adaptive phases, biomes, bleaching, arrivals, murk and blight.
   Days are plain integers. SPEC.md (the Ecosystem growth section). */
import { RULES, type Rarity } from './rules.ts';

export interface DayTide {
  /** ring %, 0..1 */
  pct: number;
  full: boolean;
  /** Growth (life) points the day earns */
  pts: number;
}

export interface Diorama {
  biome: number;
  days: number;
  start: number;
  end: number;
  full: number;
  pts: number;
}

export interface Reef {
  biome: number;
  startDay: number;
  pts: number;
  phase: number;
  /** cumulative points to reach each phase */
  th: number[];
  log: (DayTide | null)[];
  /** Growth taken back each day (same index as log) */
  lost: number[];
  /** best trailing daily pace seen so far (Growth a committed day) */
  bestDaily: number;
  bleached: boolean;
  dioramas: Diorama[];
  /** overdue drops this week (reset each week) */
  weekDrops: number;
  /** exotic overdue drops this biome */
  exotics: number;
}

export type ReefEvent = 'phase' | 'phaseLost' | 'biome' | 'bleach' | 'recover' | 'residentLeft';

/** null = nothing committed: a neutral day, no points, ignored by bleaching. */
export function dayTide(committed: number, done: number): DayTide | null {
  if (!committed) return null;
  const pct = Math.min(1, done / committed);
  const full = pct >= 1;
  return { pct, full, pts: pct * RULES.tide.perPct + (full ? RULES.tide.fullBonus : 0) };
}

/** Cumulative point thresholds per phase, sized so a biome takes targetWeeks at the trailing daily pace. */
export function phaseThresholds(dailyAverage: number): number[] {
  const tide = RULES.tide;
  const perPhase = (Math.max(1, dailyAverage || tide.defaultDaily) * 7 * tide.targetWeeks) / tide.phases;
  return Array.from({ length: tide.phases }, (_, index) => Math.round(perPhase * (index + 1)));
}

export const newReef = (): Reef => ({ biome: 0, startDay: 0, pts: 0, phase: 0, th: phaseThresholds(RULES.tide.defaultDaily), log: [], lost: [], bestDaily: 0, bleached: false, dioramas: [], weekDrops: 0, exotics: 0 });

const averagePct = (tides: DayTide[]): number => (tides.length ? tides.reduce((sum, tide) => sum + tide.pct, 0) / tides.length : 1);

/** Growth a committed day earned on average over the last trailingDays (neutral days don't count); null with none. */
function trailingDaily(log: (DayTide | null)[]): number | null {
  const scored = log.slice(-RULES.tide.trailingDays).filter((entry): entry is DayTide => entry !== null);
  return scored.length ? scored.reduce((sum, entry) => sum + entry.pts, 0) / scored.length : null;
}

/** Growth a day takes back: a committed day under lossBelow, plus blight at or above blightDrainAt, capped at lossCap. */
export function growthLoss(tide: DayTide | null, blightShare: number): number {
  const rules = RULES.tide;
  const lowRing = tide && tide.pct < rules.lossBelow ? rules.lossPts : 0;
  const drain = blightShare >= rules.blightDrainAt ? blightShare * rules.blightDrain : 0;
  return Math.min(rules.lossCap, lowRing + drain);
}

/** One day (mutates the reef). `blightShare` is that day's blight, 0..1. Returns what happened: 'phase', 'phaseLost',
    'biome', 'bleach', 'recover'. At most one phase is reached a day; Growth past it carries to the next day. Growth lost
    never takes the biome below its start, but can take back a phase. `closed: false` is a day still in progress: it
    earns as it goes and loses nothing until it ends, but reaches a phase only on the Growth it would keep if it ended
    now, so a phase or diorama shown today can't vanish without a 'phaseLost' once the day closes. */
export function reefDay(reef: Reef, day: number, tide: DayTide | null, blightShare = 0, closed = true): ReefEvent[] {
  const events: ReefEvent[] = [];
  reef.log.push(tide);
  const pace = trailingDaily(reef.log);
  if (pace != null) reef.bestDaily = Math.max(reef.bestDaily, pace);
  if (tide) reef.pts += tide.pts;
  const before = reef.pts;
  reef.pts = Math.max(0, reef.pts - (closed ? growthLoss(tide, blightShare) : 0));
  reef.lost.push(before - reef.pts);
  while (reef.phase > 0 && reef.pts < (reef.th[reef.phase - 1] ?? 0)) {
    reef.phase--;
    events.push('phaseLost');
  }
  const kept = closed ? reef.pts : reef.pts - growthLoss(tide, blightShare);
  if (reef.phase < reef.th.length && kept >= (reef.th[reef.phase] ?? Infinity)) {
    reef.phase++;
    events.push('phase');
    if (reef.phase >= reef.th.length) {
      const days = day + 1 - reef.startDay;
      const span = reef.log.slice(-days);
      reef.dioramas.push({ biome: reef.biome, days, start: reef.startDay, end: day, full: span.filter((entry) => entry?.full).length, pts: Math.round(reef.pts) });
      const floor = Math.min(RULES.tide.minDaily, reef.bestDaily * RULES.tide.minBestShare);
      Object.assign(reef, { biome: reef.biome + 1, startDay: day + 1, pts: 0, phase: 0, th: phaseThresholds(Math.max(pace ?? 0, floor)), exotics: 0 });
      events.push('biome');
    }
  }
  const bleach = RULES.bleach;
  const scored = (days: number): DayTide[] => reef.log.slice(-days).filter((entry): entry is DayTide => entry !== null);
  if (!reef.bleached && reef.log.length >= bleach.days && averagePct(scored(bleach.days)) < bleach.below) {
    reef.bleached = true;
    events.push('bleach');
  } else if (reef.bleached && averagePct(scored(bleach.recoverDays)) >= bleach.recoverAt) {
    reef.bleached = false;
    events.push('recover');
  }
  return events;
}

/** A rare arrival when the week had fullDaysForRare full rings. */
export const weekArrival = (tides: (DayTide | null)[]): Rarity | null => (tides.filter((tide) => tide?.full).length >= RULES.arrival.fullDaysForRare ? 'rare' : null);

/** Arrival earned by finishing a task `age` days after it was first committed. */
export const overdueDrop = (age: number): Rarity | null => (age >= RULES.arrival.exoticOverdue ? 'exotic' : age >= RULES.arrival.rareOverdue ? 'rare' : null);

/** overdueDrop, capped per week (caller resets counter.weekDrops each week) and exotic per biome. Mutates the counter. */
export function overdueReward(counter: { weekDrops: number; exotics: number }, age: number): Rarity | null {
  const arrival = RULES.arrival;
  if (arrival.overdueDropsPerWeek != null && counter.weekDrops >= arrival.overdueDropsPerWeek) return null;
  let drop = overdueDrop(age);
  if (drop === 'exotic' && counter.exotics >= arrival.exoticPerBiome) drop = 'rare';
  if (drop) {
    counter.weekDrops++;
    if (drop === 'exotic') counter.exotics++;
  }
  return drop;
}

/** How much one open task fouls the water: 1 when overdue, else murkPerPush for each time it was pushed, up to 1. */
export const murkWeight = (overdue: boolean, pushes: number): number => (overdue ? 1 : Math.min(1, pushes * RULES.tide.murkPerPush));

/** Murk: 0 clear .. 1 when the open tasks' weights add up to cloudyAt. */
export const cloudiness = (weights: number[]): number => Math.min(1, weights.reduce((sum, weight) => sum + weight, 0) / RULES.tide.cloudyAt);

/** Blight: open tasks first committed blightAfter+ days ago, pushed or not; 1 at blightAt such tasks. */
export const blight = (ages: number[]): number => Math.min(1, ages.filter((age) => age >= RULES.tide.blightAfter).length / RULES.tide.blightAt);
