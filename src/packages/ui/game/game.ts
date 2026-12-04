/* Game: Ecosystem & Garden (each on by default, own switch, synced via checks/ui_prefs). Off: nothing here loads or
   runs (no three.js, no game derivation). The game state is derived from db history (game package deriveGame). */
import { dateOfInstant } from '../../dates/clock.ts';
import { newUlid, validate, type CollectionDoc } from '../../db/schema.ts';
import type { StoredDoc } from '../../db/index.ts';
import { useDb } from '../shared/artifact-runtime.ts';
import { clock } from '../shared/clock.ts';
import { effectiveDateOf } from '../shared/tasks.ts';
import { ecosystemOn, gameOn } from '../shared/prefs.ts';
import { render, scheduleRender } from '../shared/redraw.ts';
import { model, modelRevision, store, viewState } from '../shared/state.ts';
import { toast } from '../shared/toast.ts';
import { deriveGame, type GameState } from '../../game/derive.ts';
import { RULES } from '../../game/index.ts';
import { loadGameModules, loadedEcosystem, loadedGarden } from './game-modules.ts';
import type { SceneView } from '../../ecosystem/index.ts';
import { playCue } from '../shared/theme.ts';

export const gameRun = {
  loading: null as Promise<void> | null,
  /** the garden and ecosystem packages have loaded */
  ready: false,
  game: null as GameState | null,
  /** the model revision and plant pool version the game was derived from */
  derivedFrom: null as { revision: number; poolVersion: number } | null,
  /** game_state/game.started; undefined until read */
  start: undefined as string | undefined,
  /** the arrival week already recorded as met */
  metSeenWeek: null as string | null,
  /** the Ecosystem has been told where to report a leaving it showed */
  leavingHooked: false,
  /** checks/game_status as last written */
  statusKey: null as string | null,
  /** keepsakes/<id>: shelf titles and notes */
  keepsakes: {} as Record<string, CollectionDoc<'keepsakes'>>,
};

/** True when a URL is a resident test link or #eco (the ecosystem reads the same hooks). */
export function isGameLink(href: string): boolean {
  try {
    const u = new URL(href), h = u.hash.slice(1);
    return h === 'eco' || h === 'labs' || /^(?:labs-)?resident-[\w-]+$/.test(h) || /(^|[&/])resident=/.test(h) || u.searchParams.has('resident');
  } catch { return false; }
}

export function loadGameModulesOnce(): Promise<void> {
  if (gameRun.loading) return gameRun.loading;
  gameRun.loading = loadGameModules(location.href, render)
    .then(() => { gameRun.ready = true; scheduleRender(); })
    .catch((e: unknown) => { console.warn('[game] load failed', e); gameRun.loading = null; });
  return gameRun.loading;
}

/** The game state for today, recomputed when the model or the plant pool changes; null until it can be derived. */
export function currentGame(): GameState | null {
  const garden = loadedGarden();
  if (!gameRun.ready || !garden || store.state.status !== 'ready') return null;
  const startDoc = store.get('game_state', 'game');
  if (startDoc?.started) gameRun.start = startDoc.started;
  if (gameRun.start === undefined) { recordGameStart(); return null; }
  const pool = garden.plantPool(), poolVersion = garden.poolVersion();
  const from = gameRun.derivedFrom;
  if (from && from.revision === modelRevision.count && from.poolVersion === poolVersion && gameRun.game && gameRun.game.today === clock.today) return gameRun.game;
  const tasks = model.tasks.map((t) => ({ eff: effectiveDateOf(t), done: t.done, doneDate: t.done && t.doneAt ? dateOfInstant(t.doneAt) : null, days: t.days }));
  const habits = model.habits.map((h) => ({ key: h.key, name: h.name, floor: h.floor, target: h.target, daily: h.daily, since: h.doc.created_at ? dateOfInstant(h.doc.created_at) : null }));
  const sessions = model.habitSessions.map((x) => { const h = model.habits.find((k) => k.key === x.h || k.id === x.h); return { h: h ? h.key : x.h, date: x.date }; });
  const breakSkips = store.all('logs').filter((l) => l.kind === 'break' && l.label === 'skip').map((l) => l.date);
  const lessonDates = store.all('logs').filter((l) => l.kind === 'lesson').map((l) => l.date);
  const breakRules = store.get('checks', 'break_rules')?.value as { skipCost?: unknown } | null | undefined;
  const skipCost = breakRules && breakRules.skipCost != null ? Number(breakRules.skipCost) : undefined;
  try {
    gameRun.game = deriveGame({ today: clock.today, tasks, habits, sessions, start: gameRun.start, breakSkips, ...(skipCost === undefined ? {} : { skipCost }), lessonDates, plantPool: pool, weekStart: clock.weekStart, residents: residentRecords() });
  } catch (e) { console.warn('[game] derive', e); gameRun.game = null; }
  gameRun.derivedFrom = { revision: modelRevision.count, poolVersion };
  return gameRun.game;
}

/* The game starts at 0 on the day it is first turned on: game_state/game.started, written once, shared across devices.
   game_state is a store-tracked collection, so it is read only once the db has fully loaded: never overwrite a start
   that exists (an early empty read used to reset it to today on every load). */
let startWrite: Promise<void> | null = null;
function recordGameStart(): void {
  const d = store.get('game_state', 'game');
  if (d?.started) { gameRun.start = d.started; return; }
  if (startWrite || store.state.status !== 'ready') return;
  const body = { started: clock.today, created_at: Date.now() };
  startWrite = store.put('game_state', 'game', body).then(() => { gameRun.start = clock.today; }).catch(() => { gameRun.start = clock.today; /* no db: start today for this page */ })
    .finally(() => { gameRun.derivedFrom = null; scheduleRender(); });
}

/* Shelf titles and notes: keepsakes/<keepsake id> = { kind, title, note, updated_at }. Listens only with the game on. */
let keepsakesListen: Promise<void> | null = null;
export function listenKeepsakes(): Promise<void> {
  keepsakesListen ??= (async () => {
    try {
      const db = await useDb(); if (!db) return;
      db.collection('keepsakes').onSnapshot((snap) => {
        const all: Record<string, CollectionDoc<'keepsakes'>> = {};
        for (const d of snap.docs) all[d.id] = d.data() as CollectionDoc<'keepsakes'>;
        gameRun.keepsakes = all;
        scheduleRender();
      }, () => undefined);
    } catch { /* no db: titles stay local to this page */ }
  })();
  return keepsakesListen;
}
export async function saveKeepsake(id: string, kind: string, title: string, note: string): Promise<void> {
  const body = { kind, title, note, updated_at: Date.now() };
  viewState.editingKeepsake = null;
  gameRun.keepsakes = { ...gameRun.keepsakes, [id]: body as CollectionDoc<'keepsakes'> };
  render();
  try {
    const why = validate('keepsakes', body);
    if (why) throw new Error(why);
    const db = await useDb();
    if (!db) throw new Error('no db');
    await db.collection('keepsakes').doc(id).set(body);
    toast('Saved to the shelf');
  } catch { toast('Could not save that note'); }
}

/** After each render: mount the Ecosystem card, hand it the state, record arrivals and the status for Claude's weekly run. */
export function afterRenderGame(): void {
  if (!gameOn() || !gameRun.ready) return;
  const ecosystem = loadedEcosystem();
  if (!ecosystemOn() || !ecosystem) { const g0 = currentGame(); if (g0) writeGameStatus(g0); return; }
  const slot = document.querySelector('.eco-slot');
  if (slot) ecosystem.mount(slot);
  const g = currentGame();
  ecosystem.setWeather(model.conditions?.weather ? { condition: model.conditions.weather['condition'], at: model.conditions.fetchedAt } : null);
  if (!gameRun.leavingHooked) { gameRun.leavingHooked = true; ecosystem.onResidentLeft(residentLeavingShown); }
  if (g) { ecosystem.setState({ ...g, residents: sceneResidents(g) }); void recordArrival(g); writeGameStatus(g); }
}

/* checks/game_status: the ecosystem's biome/phase for Claude's weekly run (weekly-visitor reads it to know when a
   biome is finished and the next one needs designing), and the garden for season-seeds: `needs` = plots whose current plant
   (habit key + gen) has no 3D model yet, i.e. a new habit or a plant pressed this week. Written only when it changes. */
function writeGameStatus(g: GameState): void {
  const r = g.reef, season = g.season, last = g.history.slice(-12);
  /* the plant growing now when it has no model, plus the next one for a plot showing a bloom/withered plant (pressed when the week starts) */
  const needs = g.plots.flatMap((p) => p.upcoming ? (p.upcoming.made ? [] : [{ plot: p.key, habit: p.name, gen: p.upcoming.gen, rarity: p.upcoming.rarity, mutated: false, biome: season.biome, sown: 'next Monday' }])
    : p.made ? [] : [{ plot: p.key, habit: p.name, gen: p.gen, rarity: p.rarity, mutated: p.mutated, biome: p.biome, sown: p.sown }]);
  const garden = { season: season.name, from: season.from, ends: season.ends, opens: season.opens || null, biome: season.biome, plots: g.plots.length, needs,
    pressed: last.map((h) => ({ plot: h.key, gen: h.gen, species: h.species, bloomed: h.bloomed, earned: h.earned.rarity, to: h.to })) };
  const v = { biome: r.biome, phase: r.phase, phases: r.phases, bleached: r.bleached, dioramas: r.dioramas.length, arrival: g.arrival || null, arrivalWeek: g.arrivalWeek || null, garden };
  const cur = store.get('checks', 'game_status'), key = JSON.stringify(v);
  if (!store.ready || (cur && JSON.stringify(cur.value) === key) || gameRun.statusKey === key) return;
  gameRun.statusKey = key;
  store.put('checks', 'game_status', { value: v, updated_at: Date.now() }).catch((e: unknown) => { console.warn('[game] reef status', e); });
}

/** Drops food in the Ecosystem (a task done, a lesson answered). */
export function feedEcosystem(): void {
  const ecosystem = loadedEcosystem();
  if (ecosystemOn() && ecosystem) ecosystem.feed(6);
}
/** A lesson card was answered: drops food, and logs logs kind 'lesson' once a day (days without one make the creatures hide). */
export function lessonAnswered(): void {
  if (store.ready && !store.all('logs').some((l) => l.kind === 'lesson' && l.date === clock.today)) store.create('logs', { kind: 'lesson', label: 'done', date: clock.today }).catch((err: unknown) => { console.warn('[lessons] log failed', err); });
  feedEcosystem();
}

/* Stored residents, one per source: two devices can record the same arrival, and the oldest record (smallest ULID) wins. */
function residentRecords(): StoredDoc<'residents'>[] {
  const bySource = new Map<string, StoredDoc<'residents'>>();
  for (const doc of store.all('residents').slice().sort((a, b) => (a.id < b.id ? -1 : 1))) if (!bySource.has(doc.source)) bySource.set(doc.source, doc);
  return [...bySource.values()];
}
const residentName = (doc: StoredDoc<'residents'> | undefined): string | null => doc?.names?.[doc.names.length - 1]?.name ?? null;

/** What the scene shows of the residents: who lives here, their shared mood, and leavings not shown yet. */
function sceneResidents(g: GameState): NonNullable<SceneView['residents']> {
  const docs = new Map(residentRecords().map((doc) => [doc.id, doc]));
  const here = g.residents.list.filter((resident) => resident.biome === g.reef.biome);
  const shown = (resident: (typeof here)[number]) => ({ id: resident.id, species: resident.species, name: residentName(docs.get(resident.id)) });
  return {
    living: here.filter((resident) => resident.status === 'living').map(shown),
    departing: here.filter((resident) => resident.status === 'movedOn' && docs.get(resident.id)?.left_seen !== resident.left).map(shown),
    hunger: g.residents.hunger, mood: g.residents.mood, leavesTonight: g.residents.atRisk.leaves,
  };
}
/* The scene played a resident's leaving: remember it, so it is not replayed on the next open. */
function residentLeavingShown(id: string): void {
  const left = gameRun.game?.residents.list.find((resident) => resident.id === id)?.left;
  if (left && store.get('residents', id)) store.patch('residents', id, { left_seen: left }).catch((e: unknown) => { console.warn('[game] resident seen', e); });
}

function settleResident(species: string, biome: number, week: string, rarity: StoredDoc<'residents'>['rarity']): Promise<unknown> {
  return store.create('residents', { species, biome, arrived: clock.today, source: 'arrival:' + week, rarity, created_at: Date.now() }, undefined, newUlid());
}

/* "A new resident arrived": one visitors_met doc per creature per week, written only with the Ecosystem on, and a resident
   record when the biome has room (resident.cap); with no room the arrival only passes through. A board from before residents
   were stored gets its current biome's newest arrivals as residents, settled today so past hungry days don't count.
   visitors_met is read from the db directly so the collection stays out of the store's always-on listeners. */
async function recordArrival(g: GameState): Promise<void> {
  if (!g.arrival || gameRun.metSeenWeek === g.arrivalWeek) return;
  const who = loadedEcosystem()?.newestResident;
  if (!who) return;
  gameRun.metSeenWeek = g.arrivalWeek;
  try {
    const db = await useDb(); if (!db) return;
    const id = (who + '-' + g.arrivalWeek).replace(/[^\w-]/g, '_'), body = { creature: who, met_at: Date.now(), biome: g.reef.biome, week: g.arrivalWeek, rarity: g.arrival };
    if (validate('visitors_met', body)) return;
    const col = db.collection('visitors_met');
    const met = await new Promise<{ id: string; doc: CollectionDoc<'visitors_met'> }[] | null>((resolve) => {
      let off: unknown = null;
      off = col.onSnapshot((snap) => { resolve(snap.docs.map((d) => ({ id: d.id, doc: d.data() as CollectionDoc<'visitors_met'> }))); if (typeof off === 'function') (off as () => void)(); }, () => { resolve(null); });
    });
    if (!met) return;
    const firstMeeting = !met.some((entry) => entry.id === id);
    if (firstMeeting) await col.doc(id).set(body);
    const records = residentRecords();
    if (!records.length) {
      const earlier = met.filter((entry) => entry.doc.biome === g.reef.biome && entry.doc.week && entry.doc.week < g.arrivalWeek && !validate('visitors_met', entry.doc))
        .sort((a, b) => ((a.doc.week ?? '') < (b.doc.week ?? '') ? -1 : 1)).slice(-(RULES.resident.cap - 1));
      for (const entry of earlier) await settleResident(entry.doc.creature, g.reef.biome, entry.doc.week ?? '', entry.doc.rarity === 'legendary' ? 'exotic' : entry.doc.rarity);
    }
    const settled = records.some((record) => record.source === 'arrival:' + g.arrivalWeek);
    if (!settled && g.residents.room) await settleResident(loadedEcosystem()?.newestSpecies ?? who, g.reef.biome, g.arrivalWeek, g.arrival);
    if (firstMeeting) {
      const arrived = settled || g.residents.room;
      toast(arrived ? `A new resident arrived in your Ecosystem: ${who}` : `${who} passed through: your Ecosystem is full`);
      if (arrived) playCue('resident');
    }
  } catch { /* preview only: never block the board */ }
}
