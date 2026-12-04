/* Game: Ecosystem & Garden (each on by default, own switch, synced via checks/ui_prefs). Off: nothing here loads or
   runs (no three.js, no game derivation). The game state is derived from db history (game package deriveGame). */
import { dateOfInstant } from "../../dates/clock.ts";
import { newUlid, validate, type CollectionDoc } from "../../db/schema.ts";
import { useDb } from "../shared/artifact-runtime.ts";
import { clock, minutesNow } from "../shared/clock.ts";
import {
  ecosystemOn,
  gameOn,
  hardModeHistory,
  namesAlwaysOn,
} from "../shared/prefs.ts";
import { render, scheduleRender } from "../shared/redraw.ts";
import { boardRingTally, frozenDays, gameTasks } from "../shared/rings.ts";
import { model, modelRevision, store, viewState } from "../shared/state.ts";
import { toast } from "../shared/toast.ts";
import { deriveGame, type GameState } from "../../game/derive.ts";
import {
  RULES,
  duskWarning,
  hatchSpecies,
  recentLog,
  type DuskWarning,
} from "../../game/index.ts";
import {
  loadGameModules,
  loadedEcosystem,
  loadedGarden,
} from "./game-modules.ts";
import { openResidentCard } from "./resident-card.ts";
import {
  currentRiddle,
  riddleLogInput,
  statusKey,
  statusNudge,
  statusQueue,
} from "./routine-status.ts";
import {
  latestName,
  residentRecord,
  residentRecords,
} from "./resident-records.ts";
import type { Ecosystem, SceneView } from "../../ecosystem/index.ts";
import { playCue } from "../shared/theme.ts";

export const gameRun = {
  loading: null as Promise<void> | null,
  /** the garden and ecosystem packages have loaded */
  ready: false,
  game: null as GameState | null,
  /** the model revision and plant pool version the game was derived from */
  derivedFrom: null as { revision: number; poolVersion: number } | null,
  /** game_state/game.started; undefined until read */
  start: undefined as string | undefined,
  /** residents from before they were stored have been looked for */
  backfilled: false,
  /** hatches whose resident record is being written */
  settling: new Set<string>(),
  /** the Ecosystem has been told where to report a leaving it showed and a tap on a resident */
  leavingHooked: false,
  /** checks/game_status as last written */
  statusKey: null as string | null,
  /** keepsakes/<id>: shelf titles and notes */
  keepsakes: {} as Record<string, CollectionDoc<"keepsakes">>,
};

/** True when a URL is a resident test link or #eco (the ecosystem reads the same hooks). */
export function isGameLink(href: string): boolean {
  try {
    const u = new URL(href),
      h = u.hash.slice(1);
    return (
      h === "eco" ||
      h === "labs" ||
      /^(?:labs-)?resident-[\w-]+$/.test(h) ||
      /(^|[&/])resident=/.test(h) ||
      u.searchParams.has("resident")
    );
  } catch {
    return false;
  }
}

export function loadGameModulesOnce(): Promise<void> {
  if (gameRun.loading) return gameRun.loading;
  gameRun.loading = loadGameModules(location.href, render)
    .then(() => {
      gameRun.ready = true;
      scheduleRender();
    })
    .catch((e: unknown) => {
      console.warn("[game] load failed", e);
      gameRun.loading = null;
    });
  return gameRun.loading;
}

/** The game state for today, recomputed when the model or the plant pool changes; null until it can be derived. */
export function currentGame(): GameState | null {
  const garden = loadedGarden();
  if (!gameRun.ready || !garden || store.state.status !== "ready") return null;
  const startDoc = store.get("game_state", "game");
  if (startDoc?.started) gameRun.start = startDoc.started;
  if (gameRun.start === undefined) {
    recordGameStart();
    return null;
  }
  const pool = garden.plantPool(),
    poolVersion = garden.poolVersion();
  const from = gameRun.derivedFrom;
  if (
    from &&
    from.revision === modelRevision.count &&
    from.poolVersion === poolVersion &&
    gameRun.game &&
    gameRun.game.today === clock.today
  )
    return gameRun.game;
  const tasks = gameTasks();
  const habits = model.habits.map((h) => ({
    key: h.key,
    name: h.name,
    floor: h.floor,
    target: h.target,
    daily: h.daily,
    since: h.doc.created_at ? dateOfInstant(h.doc.created_at) : null,
  }));
  const sessions = model.habitSessions.map((x) => {
    const h = model.habits.find((k) => k.key === x.h || k.id === x.h);
    return { h: h ? h.key : x.h, date: x.date };
  });
  const breakSkips = store
    .all("logs")
    .filter((l) => l.kind === "break" && l.label === "skip")
    .map((l) => l.date);
  const lessonDates = store
    .all("logs")
    .filter((l) => l.kind === "lesson")
    .map((l) => l.date);
  const breakRules = store.get("checks", "break_rules")?.value as
    { skipCost?: unknown } | null | undefined;
  const skipCost =
    breakRules && breakRules.skipCost != null
      ? Number(breakRules.skipCost)
      : undefined;
  try {
    /* names carry the board day each was given, so the log names a resident as it was called that day */
    const residents = residentRecords().map((doc) => ({
      ...doc,
      names: (doc.names ?? []).map((entry) => ({
        name: entry.name,
        date: dateOfInstant(entry.at),
      })),
    }));
    gameRun.game = deriveGame({
      today: clock.today,
      tasks,
      habits,
      sessions,
      start: gameRun.start,
      breakSkips,
      ...(skipCost === undefined ? {} : { skipCost }),
      lessonDates,
      plantPool: pool,
      weekStart: clock.weekStart,
      residents,
      eggsFrom: eggStart(),
      dayResults: frozenDays(),
      hardMode: hardModeHistory(),
      riddles: riddleLogInput(),
    });
  } catch (e) {
    console.warn("[game] derive", e);
    gameRun.game = null;
  }
  gameRun.derivedFrom = { revision: modelRevision.count, poolVersion };
  return gameRun.game;
}

/* The game starts at 0 on the day it is first turned on: game_state/game.started, written once, shared across devices.
   game_state is a store-tracked collection, so it is read only once the db has fully loaded: never overwrite a start
   that exists (an early empty read used to reset it to today on every load). */
let startWrite: Promise<void> | null = null;
function recordGameStart(): void {
  const d = store.get("game_state", "game");
  if (d?.started) {
    gameRun.start = d.started;
    return;
  }
  if (startWrite || store.state.status !== "ready") return;
  const body = { started: clock.today, created_at: Date.now() };
  startWrite = store
    .put("game_state", "game", body)
    .then(() => {
      gameRun.start = clock.today;
    })
    .catch(() => {
      gameRun.start = clock.today; /* no db: start today for this page */
    })
    .finally(() => {
      gameRun.derivedFrom = null;
      scheduleRender();
    });
}

/* Shelf titles and notes: keepsakes/<keepsake id> = { kind, title, note, updated_at }. Listens only with the game on. */
let keepsakesListen: Promise<void> | null = null;
export function listenKeepsakes(): Promise<void> {
  keepsakesListen ??= (async () => {
    try {
      const db = await useDb();
      if (!db) return;
      db.collection("keepsakes").onSnapshot(
        (snap) => {
          const all: Record<string, CollectionDoc<"keepsakes">> = {};
          for (const d of snap.docs)
            all[d.id] = d.data() as CollectionDoc<"keepsakes">;
          gameRun.keepsakes = all;
          scheduleRender();
        },
        () => undefined,
      );
    } catch {
      /* no db: titles stay local to this page */
    }
  })();
  return keepsakesListen;
}
export async function saveKeepsake(
  id: string,
  kind: string,
  title: string,
  note: string,
): Promise<void> {
  const body = { kind, title, note, updated_at: Date.now() };
  viewState.editingKeepsake = null;
  gameRun.keepsakes = {
    ...gameRun.keepsakes,
    [id]: body as CollectionDoc<"keepsakes">,
  };
  render();
  try {
    const why = validate("keepsakes", body);
    if (why) throw new Error(why);
    const db = await useDb();
    if (!db) throw new Error("no db");
    await db.collection("keepsakes").doc(id).set(body);
    toast("Saved to the shelf");
  } catch {
    toast("Could not save that note");
  }
}

/** After each render: mount the Ecosystem card, hand it the state and the riddle, settle hatches and write the status for the daily routine. */
export function afterRenderGame(): void {
  if (!gameOn() || !gameRun.ready) return;
  const ecosystem = loadedEcosystem();
  if (!ecosystemOn() || !ecosystem) {
    const g0 = currentGame();
    if (g0) writeGameStatus(g0, null);
    return;
  }
  const slot = document.querySelector(".eco-slot");
  if (slot) ecosystem.mount(slot);
  const g = currentGame();
  ecosystem.setWeather(
    model.conditions?.weather
      ? {
          condition: model.conditions.weather["condition"],
          at: model.conditions.fetchedAt,
        }
      : null,
  );
  if (!gameRun.leavingHooked) {
    gameRun.leavingHooked = true;
    ecosystem.onResidentLeft(residentLeavingShown);
    ecosystem.onResidentTap(openResidentCard);
  }
  ecosystem.showNames(namesAlwaysOn());
  if (g) {
    const yesterday = g.eggs.yesterday?.outcome;
    ecosystem.setState({
      ...g,
      residents: sceneResidents(g),
      egg: g.eggs.today,
      eggYesterday:
        yesterday === "hatched" || yesterday === "lost" ? yesterday : null,
      trinkets: g.residents.trinkets.filter(
        (trinket) => trinket.biome === g.reef.biome,
      ).length,
    });
    ecosystem.setRiddle(currentRiddle(g));
    void backfillResidents(g);
    settleHatches(g);
    writeGameStatus(g, ecosystem);
  }
}

/* checks/game_status, for the daily routine and any Claude session that reads the board: the ecosystem's biome/phase, the
   garden for season-seeds (`needs` = plots whose current plant (habit key + gen) has no 3D model yet, i.e. a new habit or
   a plant pressed this week), `log` (the board log's last BOARD_LOG_DAYS days), `queue` (what the routine has to build) and
   `nudge` (what can still be done today). Written only when it changes; with the Ecosystem on, once its models have loaded.
   Only from data the db confirmed: the nightly routine acts on `queue` unattended, so a saved copy shown on opening (a riddle
   or a resident it hasn't seen) must not ask it for work already done. The page owns the whole doc; the routine never
   writes it. */
function writeGameStatus(g: GameState, ecosystem: Ecosystem | null): void {
  if (store.confirmedSince() == null) return;
  const r = g.reef,
    season = g.season,
    last = g.history.slice(-12);
  /* the plant growing now when it has no model, plus the next one for a plot showing a bloom/withered plant (pressed when the week starts) */
  const needs = g.plots.flatMap((p) =>
    p.upcoming
      ? p.upcoming.made
        ? []
        : [
            {
              plot: p.key,
              habit: p.name,
              gen: p.upcoming.gen,
              rarity: p.upcoming.rarity,
              mutated: false,
              biome: season.biome,
              sown: "next Monday",
            },
          ]
      : p.made
        ? []
        : [
            {
              plot: p.key,
              habit: p.name,
              gen: p.gen,
              rarity: p.rarity,
              mutated: p.mutated,
              biome: p.biome,
              sown: p.sown,
            },
          ],
  );
  const garden = {
    season: season.name,
    from: season.from,
    ends: season.ends,
    opens: season.opens || null,
    biome: season.biome,
    plots: g.plots.length,
    needs,
    pressed: last.map((h) => ({
      plot: h.key,
      gen: h.gen,
      species: h.species,
      bloomed: h.bloomed,
      earned: h.earned.rarity,
      to: h.to,
    })),
  };
  const queue = statusQueue(g, ecosystem, needs.length);
  if (!queue) return;
  const v = {
    biome: r.biome,
    phase: r.phase,
    phases: r.phases,
    bleached: r.bleached,
    dioramas: r.dioramas.length,
    arrival: g.arrival || null,
    arrivalWeek: g.arrivalWeek || null,
    garden,
    log: recentLog(g.log, g.today),
    queue,
    nudge: statusNudge(g, !!ecosystem, residentNameOf),
  };
  const cur = store.get("checks", "game_status"),
    key = statusKey(v);
  if ((cur && statusKey(cur.value) === key) || gameRun.statusKey === key)
    return;
  gameRun.statusKey = key;
  store
    .put("checks", "game_status", { value: v, updated_at: Date.now() })
    .catch((e: unknown) => {
      console.warn("[game] reef status", e);
    });
}

/** Drops food in the Ecosystem (a task done, a lesson answered). */
export function feedEcosystem(): void {
  const ecosystem = loadedEcosystem();
  if (ecosystemOn() && ecosystem) ecosystem.feed(6);
}
/** A lesson card was answered: drops food, and logs logs kind 'lesson' once a day (days without one make the creatures hide). */
export function lessonAnswered(): void {
  if (
    store.ready &&
    !store
      .all("logs")
      .some((l) => l.kind === "lesson" && l.date === clock.today)
  )
    store
      .create("logs", { kind: "lesson", label: "done", date: clock.today })
      .catch((err: unknown) => {
        console.warn("[lessons] log failed", err);
      });
  feedEcosystem();
}

/** A resident's name now, or null while it has none. */
export const residentNameOf = (id: string): string | null =>
  latestName(residentRecord(id)?.names);

/**
 * The dusk warning now (SPEC.md Dusk warning): today's ring at the board's local hour, and with the Ecosystem on, what
 * ending today as it stands would do to the residents. Null before tide.warnAt or once the ring is full.
 */
export function currentDusk(): DuskWarning | null {
  const game = ecosystemOn() ? currentGame() : null;
  return duskWarning(
    Math.floor(minutesNow() / 60),
    boardRingTally()[clock.today],
    game?.residents.atRisk ?? { hunger: 0, leaves: null },
  );
}

/** What the scene shows of the residents: who lives here, their shared mood, leavings not shown yet, and the memorials of
    those that died here (hard mode), in the order they died. */
function sceneResidents(g: GameState): NonNullable<SceneView["residents"]> {
  const docs = new Map(residentRecords().map((doc) => [doc.id, doc]));
  const here = g.residents.list.filter(
    (resident) => resident.biome === g.reef.biome && !resident.pending,
  );
  const shown = (resident: (typeof here)[number]) => ({
    id: resident.id,
    species: resident.species,
    name: latestName(docs.get(resident.id)?.names),
    juvenile: resident.juvenile,
  });
  return {
    living: here.filter((resident) => resident.status === "living").map(shown),
    departing: here
      .filter(
        (resident) =>
          (resident.status === "movedOn" || resident.status === "died") &&
          docs.get(resident.id)?.left_seen !== resident.left,
      )
      .map((resident) =>
        resident.status === "died"
          ? { ...shown(resident), died: true }
          : shown(resident),
      ),
    hunger: g.residents.hunger,
    mood: g.residents.mood,
    leavesTonight: g.residents.atRisk.leaves,
    diesTonight: g.residents.atRisk.dies,
    memorials: here
      .filter((resident) => resident.status === "died")
      .sort((a, b) => (a.left ?? "").localeCompare(b.left ?? ""))
      .map((resident) => resident.id),
  };
}
/* The scene played a resident's leaving: remember it, so it is not replayed on the next open. */
function residentLeavingShown(id: string): void {
  const left = gameRun.game?.residents.list.find(
    (resident) => resident.id === id,
  )?.left;
  if (left && store.get("residents", id))
    store.patch("residents", id, { left_seen: left }).catch((e: unknown) => {
      console.warn("[game] resident seen", e);
    });
}

/* The first day with a daily egg: game_state/eggs.started, written once. A new board gets it with the game start; a board
   from before eggs gets it on its first load with them, so its past full rings hatch nothing. */
let eggStartWrite: Promise<unknown> | null = null;
function eggStart(): string | null {
  const started = store.get("game_state", "eggs")?.started;
  if (started) return started;
  if (!eggStartWrite && store.state.status === "ready") {
    eggStartWrite = store
      .put("game_state", "eggs", {
        started: clock.today,
        created_at: Date.now(),
      })
      .catch(() => undefined)
      .finally(() => {
        gameRun.derivedFrom = null;
        scheduleRender();
      });
  }
  return null;
}

/* A hatch becomes a stored resident: the species is drawn from the biome's pool by the egg's rarity, seeded by the egg's
   day so two devices pick the same one. Its id is a new ULID (the resident's identity); a second page writing the same
   hatch is dropped by residentRecords. Hatches of a biome that has ended are left as they are (its pool is not loaded). */
function settleHatches(g: GameState): void {
  const pool = loadedEcosystem()?.speciesPool(g.reef.biome);
  if (!pool?.length) return;
  const hatchedSpecies = g.residents.list
    .filter((resident) => resident.biome === g.reef.biome && resident.species)
    .map((resident) => resident.species);
  for (const hatch of g.residents.list) {
    const source = hatch.source;
    if (
      !hatch.pending ||
      hatch.biome !== g.reef.biome ||
      !source ||
      gameRun.settling.has(source)
    )
      continue;
    const species = hatchSpecies(
      pool,
      hatch.pending.rarity,
      hatchedSpecies,
      hashShare(source),
    );
    if (!species) continue;
    gameRun.settling.add(source);
    hatchedSpecies.push(species);
    if (hatch.arrived === clock.today)
      playCue(
        "resident",
      ); /* today's hatch, not one caught up on from an earlier day */
    store
      .create(
        "residents",
        {
          species,
          biome: hatch.biome,
          arrived: hatch.arrived,
          source,
          rarity: hatch.pending.rarity,
          created_at: Date.now(),
        },
        undefined,
        newUlid(),
      )
      .catch((e: unknown) => {
        console.warn("[game] hatch", e);
        gameRun.settling.delete(source);
      });
  }
}
/** 0..1 from a string, the same on every device */
function hashShare(text: string): number {
  let hash = 7;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  /* mixed so days next to each other land far apart */
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/* A board from before residents were stored gets its current biome's newest arrivals (visitors_met, one doc per creature
   per week) as residents, settled today so past hungry days don't count. Runs once, only while no resident is stored.
   visitors_met is read from the db directly so the collection stays out of the store's always-on listeners. */
async function backfillResidents(g: GameState): Promise<void> {
  if (gameRun.backfilled || store.state.status !== "ready") return;
  gameRun.backfilled = true;
  if (store.all("residents").length) return;
  try {
    const db = await useDb();
    if (!db) return;
    const col = db.collection("visitors_met");
    const met = await new Promise<CollectionDoc<"visitors_met">[]>(
      (resolve) => {
        let off: unknown = null;
        off = col.onSnapshot(
          (snap) => {
            resolve(
              snap.docs.map((d) => d.data() as CollectionDoc<"visitors_met">),
            );
            if (typeof off === "function") (off as () => void)();
          },
          () => {
            resolve([]);
          },
        );
      },
    );
    const earlier = met
      .filter(
        (doc) =>
          doc.biome === g.reef.biome &&
          doc.week &&
          !validate("visitors_met", doc),
      )
      .sort((a, b) => ((a.week ?? "") < (b.week ?? "") ? -1 : 1))
      .slice(-RULES.resident.cap);
    for (const doc of earlier) {
      await store.create(
        "residents",
        {
          species: doc.creature,
          biome: g.reef.biome,
          arrived: clock.today,
          source: "arrival:" + (doc.week ?? ""),
          rarity: doc.rarity === "legendary" ? "exotic" : doc.rarity,
          created_at: Date.now(),
        },
        undefined,
        newUlid(),
      );
    }
  } catch {
    /* preview only: never block the board */
  }
}
