import { describe, expect, it } from 'vitest';
import { RULES, blight, cloudiness, dayTide, growthLoss, murkWeight, newPlot, newReef, phaseThresholds, reefDay, overdueReward, plotWeek, rarityOf, residentFates, weekResult, type FinishedPlant, type ResidentDay, type ResidentRecord, type WeekResult } from '../index.ts';
import { deriveGame, type GameHabit } from '../derive.ts';
import { ringPercent } from '../../tasks/index.ts';

const neverMutates = (): number => 0.99;

/** Runs a fresh plot through the given week results and returns what it finished with. */
function growPlot(results: WeekResult[]): { finished: FinishedPlant | null; stage: number; score: number } {
  const plot = newPlot();
  let finished: FinishedPlant | null = null;
  results.forEach((result, week) => {
    finished = plotWeek(plot, result, week, neverMutates) ?? finished;
  });
  return { finished, stage: plot.plant.stage, score: plot.plant.score };
}

describe('weekResult (SPEC.md week result table)', () => {
  it('scores a week against floor and target', () => {
    expect(weekResult(1, 2, 3)).toBe('died');
    expect(weekResult(2, 2, 3)).toBe('floor');
    expect(weekResult(3, 2, 3)).toBe('target');
    expect(weekResult(4, 2, 3)).toBe('above');
  });
});

describe('garden seeds (SPEC.md "When a plant finishes")', () => {
  // A seed blooms after 4 growing weeks, shows a week, then is pressed.
  it('four floor weeks score 4: a common seed', () => {
    const { finished } = growPlot(['floor', 'floor', 'floor', 'floor', 'floor']);
    expect(finished).toMatchObject({ bloomed: true, score: 4, seed: { rarity: 'common' } });
  });

  it('two weeks at target make it rare', () => {
    expect(growPlot(['target', 'target', 'floor', 'floor', 'floor']).finished).toMatchObject({ score: 6, seed: { rarity: 'rare' } });
  });

  it('one week above target makes it rare', () => {
    expect(growPlot(['above', 'floor', 'floor', 'floor', 'floor']).finished).toMatchObject({ score: 6, seed: { rarity: 'rare' } });
  });

  it('exotic needs most weeks above target', () => {
    expect(growPlot(['above', 'above', 'above', 'floor', 'floor']).finished).toMatchObject({ score: 10, seed: { rarity: 'exotic' } });
    expect(rarityOf(9)).toBe('rare');
  });

  it('a seed waits through missed weeks; a sprouted plant dies and leaves compost', () => {
    expect(growPlot(['died', 'died']).stage).toBe(0);
    const { finished, stage } = growPlot(['floor', 'died', 'died']);
    expect(finished).toMatchObject({ died: true, compost: true, seed: { rarity: 'common' } });
    expect(stage).toBe(1);
  });
});

describe('ecosystem growth', () => {
  it('earns ring % x 10 plus 5 for a full ring', () => {
    expect(ringPercent({ done: 3, committed: 4 })).toBe(0.75);
    expect(dayTide(4, 3)).toEqual({ pct: 0.75, full: false, pts: 7.5 });
    expect(dayTide(4, 4)).toEqual({ pct: 1, full: true, pts: 15 });
    expect(dayTide(0, 2)).toBeNull();
  });

  it('grows blight from tasks first committed 4+ days ago, full at 10 such tasks', () => {
    expect(blight([1, 3])).toBe(0);
    expect(blight([3, 4, 12])).toBe(0.2);
    expect(blight(Array.from({ length: 12 }, () => 5))).toBe(1);
  });

  it('fouls the water by 1 per overdue task and about a third per push, up to an overdue task', () => {
    expect(cloudiness([1, 1, 1, 1, 1])).toBe(0.5);
    expect(murkWeight(true, 0)).toBe(1);
    expect(murkWeight(false, 0)).toBe(0);
    expect(murkWeight(false, 1)).toBe(0.34);
    expect(murkWeight(false, 3)).toBe(1);
  });

  it('takes Growth back for a day under 25% and for heavy blight, at most 10 a day', () => {
    expect(growthLoss(dayTide(4, 1), 0)).toBe(0);
    expect(growthLoss(dayTide(5, 1), 0)).toBe(5);
    expect(growthLoss(null, 0.4)).toBe(0);
    expect(growthLoss(null, 0.6)).toBe(3);
    expect(growthLoss(dayTide(5, 0), 1)).toBe(10);
  });

  it('reaches one phase a day and carries the rest', () => {
    const reef = newReef();
    reef.th = [10, 20, 30, 40, 50];
    expect(reefDay(reef, 0, { pct: 1, full: true, pts: 25 })).toEqual(['phase']);
    expect(reef).toMatchObject({ phase: 1, pts: 25 });
    expect(reefDay(reef, 1, null)).toEqual(['phase']);
    expect(reef.phase).toBe(2);
  });

  it('loses a phase when Growth falls under it, never the biome start, and nothing while the day is open', () => {
    const reef = newReef();
    reef.th = [10, 20, 30, 40, 50];
    reefDay(reef, 0, { pct: 1, full: true, pts: 12 });
    expect(reefDay(reef, 1, dayTide(5, 0), 0, false)).toEqual([]);
    expect(reef.pts).toBe(12);
    expect(reefDay(reef, 2, dayTide(5, 0))).toEqual(['phaseLost']);
    expect(reef).toMatchObject({ phase: 0, pts: 7 });
    reefDay(reef, 3, dayTide(5, 0), 1);
    expect(reef.pts).toBe(0);
  });

  it('lets an open day reach a phase or finish a biome only on the Growth it would keep at close', () => {
    const today = (pts: number, tide: { pct: number; full: boolean; pts: number }, blightShare: number) => {
      const reef = newReef();
      reef.th = [10, 20, 30, 40, 50];
      reef.pts = pts;
      reef.phase = reef.th.filter((threshold) => pts >= threshold).length;
      return { events: reefDay(reef, 1, tide, blightShare, false), reef };
    };
    // 18 + 2 reaches 20, but a ring under 25% takes 5 back tonight
    expect(today(18, { pct: 0.2, full: false, pts: 2 }, 0).events).toEqual([]);
    // with heavy blight, 46 + 8 would finish the biome now and lose the diorama tomorrow
    expect(today(46, { pct: 0.8, full: false, pts: 8 }, 1).reef.dioramas).toEqual([]);
    // closing the ring makes the phase safe
    expect(today(18, { pct: 1, full: true, pts: 15 }, 0).events).toEqual(['phase']);
  });

  it('sizes the next biome from committed days only, never under the pace floor', () => {
    const finish = (tides: ({ pct: number; full: boolean; pts: number } | null)[]): number[] => {
      const reef = newReef();
      reef.th = [1, 2, 3, 4, 5];
      tides.forEach((tide, day) => reefDay(reef, day, tide));
      expect(reef.biome).toBe(1);
      return reef.th;
    };
    const full = dayTide(1, 1);
    // neutral days between full rings don't lower the pace
    expect(finish([full, null, full, null, full, null, full, null, full])).toEqual(phaseThresholds(15));
    // a slack run after a strong start is held at the floor: the lower of minDaily and 75% of the best pace
    const slack = { pct: 0.3, full: false, pts: 3 };
    const th = finish([full, ...Array.from({ length: 30 }, () => slack)]);
    expect(th).toEqual(phaseThresholds(RULES.tide.minDaily));
  });

  it('caps overdue arrival drops at one a week and one exotic a biome', () => {
    const counter = { weekDrops: 0, exotics: 0 };
    expect(overdueReward(counter, 30)).toBe('exotic');
    expect(overdueReward(counter, 30)).toBeNull();
    counter.weekDrops = 0;
    expect(overdueReward(counter, 45)).toBe('rare');
    counter.weekDrops = 0;
    expect(overdueReward(counter, 6)).toBeNull();
  });
});

describe('deriveGame', () => {
  it('blooms a habit kept at floor for four weeks and presses it the week after', () => {
    // Mondays from 2026-10-05; one session a week, floor 1, target 2
    const sessions = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02'].map((date) => ({ h: 'read', date }));
    const game = deriveGame({ today: '2026-11-11', tasks: [], habits: [{ key: 'read', name: 'Read', floor: 1, target: 2 }], sessions });
    expect(game.history).toHaveLength(1);
    expect(game.history[0]).toMatchObject({ bloomed: true, score: 4, earned: { rarity: 'common' }, from: '2026-10-05', to: '2026-11-08' });
    expect(game.plots[0]).toMatchObject({ gen: 1, stage: 0 });
  });

  it('counts blight from a task pushed since its first commitment', () => {
    const game = deriveGame({ today: '2026-11-21', tasks: [{ eff: '2026-11-25', done: false, days: ['2026-11-10', '2026-11-18'] }] });
    expect(game.blight).toBe(0.1);
    expect(game.overdue).toBe(0);
  });

  it('keeps murk from a task pushed off its day, whether to today or a day still ahead', () => {
    const murkOf = (task: { eff: string; days: string[] }): number => deriveGame({ today: '2026-11-21', tasks: [{ ...task, done: false }] }).cloudiness;
    expect(murkOf({ eff: '2026-11-20', days: ['2026-11-20'] })).toBe(0.1);
    expect(murkOf({ eff: '2026-11-25', days: ['2026-11-20'] })).toBeCloseTo(0.034);
    expect(murkOf({ eff: '2026-11-21', days: ['2026-11-19', '2026-11-20', '2026-11-21'] })).toBeCloseTo(0.068);
    expect(murkOf({ eff: '2026-11-25', days: [] })).toBe(0);
  });

  it('takes Growth back when a low day closes, not while it is today', () => {
    const tasks = [
      { eff: '2026-11-19', done: true, doneDate: '2026-11-19', days: ['2026-11-19'] },
      ...Array.from({ length: 5 }, () => ({ eff: '2026-11-20', done: false, days: ['2026-11-20'] })),
    ];
    const during = deriveGame({ today: '2026-11-20', tasks });
    expect(during.reef.pts).toBe(15);
    expect(during.growth).toMatchObject({ lostYesterday: 0, atRisk: 5 });
    const after = deriveGame({ today: '2026-11-21', tasks });
    expect(after.reef.pts).toBe(10);
    expect(after.growth.lostYesterday).toBe(5);
  });
});

describe('deriveGame: a habit created mid-week (SPEC.md Garden)', () => {
  // weeks start Monday; habits created Wednesday 2026-11-04
  const plotOf = (habit: GameHabit, dates: string[]) =>
    deriveGame({ today: '2026-11-10', start: '2026-11-02', tasks: [], habits: [habit], sessions: dates.map((date) => ({ h: habit.key, date })) }).plots[0];
  const weekly: GameHabit = { key: 'run', name: 'Run', floor: 2, target: 3, since: '2026-11-04' };

  it('sprouts when its first partial week hits the floor', () => {
    expect(plotOf(weekly, ['2026-11-05', '2026-11-06'])?.stageName).toBe('sprout');
  });

  it('leaves the seed waiting, alive, when its first partial week misses the floor', () => {
    expect(plotOf(weekly, ['2026-11-05'])).toMatchObject({ stageName: 'seed', alive: true });
  });

  it('does not count days before a daily habit existed as misses', () => {
    const daily: GameHabit = { key: 'read', name: 'Read', floor: 1, target: 1, daily: true, since: '2026-11-04' };
    expect(plotOf(daily, ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])?.stageName).toBe('sprout');
  });
});

describe('deriveGame: the garden opens on the game start day (SPEC.md Game start)', () => {
  // weeks start Monday; game started Thursday 2026-11-05
  const plotOf = (habit: GameHabit, dates: string[]) =>
    deriveGame({ today: '2026-11-10', start: '2026-11-05', tasks: [], habits: [habit], sessions: dates.map((date) => ({ h: habit.key, date })) }).plots[0];

  it('sprouts a habit that hits the floor in the start week', () => {
    expect(plotOf({ key: 'run', name: 'Run', floor: 2, target: 3 }, ['2026-11-05', '2026-11-07'])?.stageName).toBe('sprout');
  });

  it('sprouts a habit created after the start, within the start week', () => {
    expect(plotOf({ key: 'run', name: 'Run', floor: 2, target: 3, since: '2026-11-06' }, ['2026-11-06', '2026-11-08'])?.stageName).toBe('sprout');
  });

  it('does not count days before the start as misses for a daily habit', () => {
    const daily: GameHabit = { key: 'read', name: 'Read', floor: 1, target: 1, daily: true };
    expect(plotOf(daily, ['2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])?.stageName).toBe('sprout');
  });
});

describe('residents (SPEC.md Residents)', () => {
  const fed = dayTide(2, 2);
  const starved = dayTide(4, 1);
  const date = (day: number): string => `2026-11-${String(day).padStart(2, '0')}`;
  /** one tide per day from Nov 1, all in biome 0 unless `biomes` says otherwise; the last day is today */
  const daysOf = (tides: (ReturnType<typeof dayTide>)[], biomes: number[] = []): ResidentDay[] => tides.map((tide, index) => ({ date: date(index + 1), tide, biome: biomes[index] ?? 0 }));
  const resident = (id: string, arrived: number, biome = 0): ResidentRecord => ({ id, species: id, biome, arrived: date(arrived) });

  it('counts finished days under half a ring, skips days with nothing committed, and clears on a fed ring', () => {
    expect(residentFates([resident('a', 1)], daysOf([starved, null, starved, null])).hunger).toBe(2);
    expect(residentFates([resident('a', 1)], daysOf([starved, starved, starved, null])).mood).toBe('sulking');
    expect(residentFates([resident('a', 1)], daysOf([starved, starved, fed, null])).hunger).toBe(0);
    expect(residentFates([resident('a', 1)], daysOf([starved, starved, dayTide(2, 1), null])).hunger).toBe(0);
  });

  it('today feeds as soon as the ring reaches half, and never starves before it ends', () => {
    expect(residentFates([resident('a', 1)], daysOf([starved, starved, fed])).hunger).toBe(0);
    const open = residentFates([resident('a', 1)], daysOf([starved, starved, starved, starved]));
    expect(open.hunger).toBe(3);
    expect(open.list[0]?.status).toBe('living');
    expect(open.atRisk).toEqual({ hunger: 4, leaves: 'a' });
  });

  it('sends the newest resident away on the fourth hungry day, then one more each hungry day', () => {
    const records = [resident('old', 1), resident('mid', 1), resident('new', 2)];
    const four = residentFates(records, daysOf([starved, starved, starved, starved, null]));
    expect(four.list.map((entry) => [entry.id, entry.status, entry.left])).toEqual([['mid', 'living', undefined], ['old', 'living', undefined], ['new', 'movedOn', date(4)]]);
    const six = residentFates(records, daysOf([starved, starved, starved, starved, starved, starved, null]));
    expect(six.list.filter((entry) => entry.status === 'movedOn').map((entry) => entry.id)).toEqual(['mid', 'old', 'new']);
    expect(six.hunger).toBe(0);
  });

  it('never sends a resident away on the day it arrived: the next newest goes instead', () => {
    const fates = residentFates([resident('old', 1), resident('new', 4)], daysOf([starved, starved, starved, starved, null]));
    expect(fates.list.map((entry) => [entry.id, entry.status, entry.left])).toEqual([['old', 'movedOn', date(4)], ['new', 'living', undefined]]);
  });

  it('a resident settling into a biome its last resident just left starts without that hunger', () => {
    const fates = residentFates([resident('a', 1), resident('b', 5)], daysOf([starved, starved, starved, starved, starved, starved, null]));
    expect(fates.list.map((entry) => [entry.id, entry.status, entry.left])).toEqual([['a', 'movedOn', date(4)], ['b', 'living', undefined]]);
    expect(fates.hunger).toBe(2);
  });

  it('keeps residents with a finished biome, and the next biome starts without hunger', () => {
    const fates = residentFates([resident('a', 1)], daysOf([starved, starved, starved, starved, starved], [0, 0, 0, 1, 1]));
    expect(fates.list[0]?.status).toBe('livedHere');
    expect(fates.hunger).toBe(0);
  });

  it('has room until the biome holds resident.cap living residents', () => {
    const full = Array.from({ length: RULES.resident.cap }, (_, index) => resident(`r${String(index)}`, 1));
    expect(residentFates(full, daysOf([fed, null])).room).toBe(false);
    expect(residentFates(full.slice(1), daysOf([fed, null])).room).toBe(true);
    expect(residentFates([...full, resident('elsewhere', 1, 1)].slice(1), daysOf([fed, null])).room).toBe(true);
  });

  it('deriveGame logs the day a resident moved on', () => {
    const tasks = [1, 2, 3, 4].map((day) => ({ eff: date(day), done: false, days: [date(day)] }));
    const game = deriveGame({ today: date(6), start: date(1), tasks, residents: [resident('old', 1), resident('new', 1)] });
    expect(game.residents.list.find((entry) => entry.status === 'movedOn')?.left).toBe(date(4));
    expect(game.events.find((entry) => entry.date === date(4))?.ev).toContain('residentLeft');
  });
});
