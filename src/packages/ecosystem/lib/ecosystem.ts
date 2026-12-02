/* The Ecosystem: a 3D scene of the current biome, driven by game state. three.js (via the page's import map) loads only once
   the card scrolls into view. Models: roster.json and biomes.json come from MODEL_BASES (tried in order); each roster entry's
   `js` sets window.LB_CREATURES[id] (or LB_SCENERY) to a base64 glb: glTF +X is the head, meters, clips `idle` (loop) and
   `feed`, an empty `mouth` node. */
import { createCard } from './card.ts';
import { buildEngine, type EcosystemDebug, type EcosystemInspect, type EcosystemStats, type Engine, type Manifests } from './engine.ts';
import { loadThreeKit } from './kit.ts';
import { biomeFor, biomeRoster, readBiomes, readRoster, type Biome } from './manifests.ts';
import { infoLine, leavingNotice, livingResidentChip, phaseFill, phaseLabel, pinPhase, residentChip, speciesWords, type SceneResident, type SceneView } from './rules.ts';
import { readSceneHooks } from './url-hooks.ts';
import { createRiddleMarker, type RiddleView } from './riddle-marker.ts';
import { modelStock, type ModelStock } from './stock.ts';
import { conditionText, type WeatherReading } from './weather.ts';

/** the one place the model path lives */
const MODEL_BASES = ['models/'];

export interface Ecosystem {
  readonly element: HTMLElement;
  readonly stats: EcosystemStats;
  /** the newest roster creature of the current biome, by name (its spec name, else its roster id): the week's arrival,
      whoever lives here. null for a forced test resident, or until the scene loads. */
  readonly newestResident: string | null;
  /** that creature's roster id: the species a resident of it records */
  readonly newestSpecies: string | null;
  /** the current biome's roster creatures, the species an egg can hatch; null until the roster has loaded (it starts loading
      with the first setState, before the scene itself) */
  readonly speciesPool: { id: string; rarity?: string | null }[] | null;
  /** called once per departing resident (SceneView.residents.departing), after its leaving has been shown on screen; a
      leaving the viewer didn't see plays again on a later open */
  onResidentLeft(handler: (id: string) => void): void;
  /** a resident in the scene was tapped, or its name label activated (SPEC.md Residents: the resident card) */
  onResidentTap(handler: (id: string) => void): void;
  /** name labels over the residents: `always` keeps them all on (checks/ui_prefs.names) */
  showNames(always: boolean): void;
  /** show one resident's name for a few seconds (just named) */
  flashName(id: string): void;
  /** move the persistent card into a placeholder after each app render */
  mount(slot: Element): void;
  setState(game: SceneView): void;
  /** the board's conditions snapshot, or null */
  setWeather(weather: WeatherReading | null): void;
  /** a task finished or a lesson answered: drop food particles (nearby creatures steer in and eat) and pulse the newest growth */
  feed(particles?: number): void;
  readonly inspect: EcosystemInspect | null;
  debug(): EcosystemDebug | null;
  /** the riddle the daily routine left for what comes next, shown behind a marker in the scene; null hides the marker */
  setRiddle(riddle: RiddleView | null): void;
  /** what the models hold for the board's queue at this biome and phase; null until the roster has loaded */
  stock(biome: number, phase: number): ModelStock | null;
}

async function loadManifests(manifests: Manifests, stats: EcosystemStats): Promise<void> {
  for (const base of MODEL_BASES) {
    try {
      const response = await fetch(base + 'roster.json', { cache: 'no-cache' });
      if (!response.ok) continue;
      const raw: unknown = await response.json();
      manifests.base = base;
      stats.base = base;
      manifests.roster = readRoster(raw);
      try {
        const biomes = await fetch(base + 'biomes.json', { cache: 'no-cache' });
        if (biomes.ok) {
          manifests.biomes = readBiomes(await biomes.json());
          manifests.biomesLoaded = true;
        }
      } catch {
        /* default biome */
      }
      return;
    } catch {
      /* try the next base */
    }
  }
}

/** `onManifests`: runs once the roster and biomes have loaded (speciesPool is ready), so the board can act on it. */
export function createEcosystem(pageUrl: string, onManifests?: () => void): Ecosystem {
  const href = pageUrl || location.href;
  const hooks = readSceneHooks(href);
  const isPhone = matchMedia('(max-width:699px), (pointer:coarse)').matches;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let engine: Engine | null = null;
  let starting = false;
  let inView = false;
  let game: SceneView | null = null;
  let weather: WeatherReading | null = null;
  let lastBiome: number | null = null;
  let pendingFood = 0;
  /* name settings that arrive before the scene is built */
  let namesAlways = false;
  let onTap: ((id: string) => void) | null = null;
  const stats: EcosystemStats = { fps: null, bloom: true, pixelRatio: null, creatures: 0, loadMs: null, base: null };
  const manifests: Manifests = { roster: { creatures: [], plants: [], scenery: [] }, biomes: [], biomesLoaded: false, base: null };
  let manifestsLoad: Promise<void> | null = null;
  let manifestsLoaded = false;
  const loadManifestsOnce = (): Promise<void> =>
    (manifestsLoad ??= loadManifests(manifests, stats).then(() => {
      manifestsLoaded = true;
      onManifests?.();
    }));
  const card = createCard(() => engine?.kick());
  const riddle = createRiddleMarker(card.canvas.parentElement ?? card.element);
  const forcedResident = hooks.forcedResident;
  /* most of the scene in the viewport (inView's margin also counts the scene just off screen, to start loading early) */
  let mostlyInView = false;
  const onScreen = (): boolean => document.visibilityState === 'visible' && (card.isOpen() || mostlyInView);
  const speciesName = (species: string): string => (engine ? engine.describeSpecies(species).name : speciesWords(species));

  /* leaving notices (moved on, or died), one at a time while the scene is on screen; the board hears of a leaving once its notice is up */
  const NOTICE_MS = 6000;
  const notices: SceneResident[] = [];
  const reportLater: string[] = [];
  let noticeUp = false;
  let onLeft: ((id: string) => void) | null = null;
  function showNextNotice(): void {
    const next = notices[0];
    if (noticeUp || !next || !onScreen()) return;
    notices.shift();
    const note = card.field('note');
    note.textContent = leavingNotice(next, speciesName);
    note.hidden = false;
    noticeUp = true;
    if (onLeft) onLeft(next.id);
    else reportLater.push(next.id);
    setTimeout(() => {
      note.hidden = true;
      noticeUp = false;
      showNextNotice();
    }, NOTICE_MS);
  }
  document.addEventListener('visibilitychange', showNextNotice);

  /* the state the scene draws: the real game, with preview pins on top */
  const view = (): SceneView | null => (game ? pinPhase<SceneView>(game, hooks.forcedPhase) : null);
  const biome = (id: number): Biome => biomeFor(manifests.biomes, manifests.biomesLoaded, id);
  function sceneBiomeId(): number {
    if (hooks.forcedBiome != null) return +hooks.forcedBiome;
    const forcedEntry = forcedResident ? manifests.roster.creatures.find((entry) => entry.id === forcedResident) : undefined;
    if (forcedEntry?.biome != null) return forcedEntry.biome;
    const count = manifests.biomes.length || 1;
    const current = view();
    return current ? current.reef.biome % count : 0;
  }
  function paintInfo(): void {
    const current = view();
    if (!current) return;
    const shownBiome = biome(sceneBiomeId());
    card.field('biome').textContent = shownBiome.name;
    card.field('phase').textContent = phaseLabel(current.reef);
    card.field('bar').style.width = String(Math.round(phaseFill(current.reef) * 100)) + '%';
    card.field('line').textContent = infoLine(current, shownBiome, engine ? engine.newToday : [], speciesName);
    const chip = card.field('resident');
    const living = current.residents && !forcedResident && engine ? livingResidentChip(current.residents, engine.describeSpecies) : null;
    const info = living ? living.info : engine ? engine.residentInfo : null;
    const text = residentChip(forcedResident, living ? living.name : engine ? engine.residentName : null, info);
    chip.hidden = !text;
    if (text) chip.textContent = text;
    chip.dataset['rarity'] = info?.rarity ?? '';
  }

  async function start(): Promise<void> {
    if (engine || starting) return;
    starting = true;
    const startedAt = performance.now();
    const message = card.field('msg');
    message.textContent = 'Loading ecosystem…';
    try {
      const [kit] = await Promise.all([loadThreeKit(), loadManifestsOnce()]);
      const built = buildEngine(kit, {
        canvas: card.canvas, stats, hooks, look: card.look, manifests, isPhone, reducedMotion,
        isOpen: card.isOpen, inView: () => inView, view, sceneBiomeId, biome, weather: () => weather, onScreen,
        departed: (resident) => {
          notices.push(resident);
          showNextNotice();
        },
      });
      engine = built;
      built.names.setAlways(namesAlways);
      if (onTap) built.names.onTap(onTap);
      await built.loadCreatures();
      stats.loadMs = Math.round(performance.now() - startedAt);
      message.hidden = true;
      paintInfo();
      built.apply();
      built.kick();
      if (pendingFood) {
        built.dropFood(Math.min(12, pendingFood));
        pendingFood = 0;
      }
    } catch (error) {
      console.warn('[ecosystem]', error);
      message.hidden = false;
      message.textContent = 'The ecosystem preview could not load here.';
    }
    starting = false;
  }

  /* visibility: lazy start, pause off-screen */
  const observer = new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (inView) {
        if (!engine) void start();
        else engine.kick();
      }
    },
    { rootMargin: '200px 0px' },
  );
  observer.observe(card.element);
  const onScreenObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) mostlyInView = entry.isIntersecting && entry.intersectionRatio >= 0.49;
      if (mostlyInView) {
        engine?.kick();
        showNextNotice();
      }
    },
    { threshold: [0, 0.5, 1] },
  );
  onScreenObserver.observe(card.canvas);

  const weatherKey = (reading: WeatherReading | null): string => (reading?.condition ? `${conditionText(reading.condition)}|${String(reading.at)}` : '');
  return {
    element: card.element,
    stats,
    get newestResident() {
      return forcedResident ? null : engine ? engine.residentName : null;
    },
    get newestSpecies() {
      return forcedResident ? null : engine ? engine.newestSpecies : null;
    },
    get speciesPool() {
      if (!manifestsLoaded) return null;
      const biomeId = sceneBiomeId();
      return biomeRoster(manifests.roster, biomeId, biome(biomeId).medium || 'water').map((entry) => ({ id: entry.id, rarity: entry.rarity ?? null }));
    },
    onResidentLeft(handler) {
      onLeft = handler;
      for (const id of reportLater.splice(0)) handler(id);
    },
    onResidentTap(handler) {
      onTap = handler;
      engine?.names.onTap(handler);
    },
    showNames(always) {
      namesAlways = always;
      engine?.names.setAlways(always);
    },
    flashName(id) {
      engine?.names.flash(id);
    },
    mount(slot) {
      if (card.element.parentNode !== slot) slot.appendChild(card.element);
    },
    setState(next) {
      game = next;
      void loadManifestsOnce();
      paintInfo();
      const running = engine;
      if (!running) return;
      const biomeId = sceneBiomeId();
      if (lastBiome !== null && biomeId !== lastBiome) {
        void running.loadCreatures().then(() => {
          running.apply();
          paintInfo();
        });
      }
      lastBiome = biomeId;
      running.apply();
      paintInfo();
    },
    setWeather(reading) {
      if (weatherKey(reading) === weatherKey(weather)) return;
      weather = reading?.condition ? { condition: reading.condition, at: reading.at } : null;
      engine?.apply();
    },
    get inspect() {
      return engine ? engine.inspect : null;
    },
    feed(particles = 6) {
      if (engine) {
        engine.dropFood(particles);
        engine.pulse();
      } else pendingFood += particles;
    },
    debug: () => (engine ? engine.debug() : null),
    setRiddle: (next) => {
      riddle.set(next);
    },
    stock: (biomeId, phase) => (manifestsLoaded ? modelStock(manifests.roster, manifests.biomesLoaded ? manifests.biomes : null, biomeId, phase) : null),
  };
}
