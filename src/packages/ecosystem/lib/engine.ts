/* The engine: renderer, sky dome, lights, post (MSAA HDR -> bloom -> OutputPass -> grade), the world, the nursery, memorials and creatures,
   game state -> look (scenery by phase and fill, the phase moment), and the render loop (runs only while visible; reduced motion
   renders single frames; render quality follows the measured frame rate, quality.ts). */
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import type { EngineContext, LoadedProps, WorldState } from "./context.ts";
import { createCreatureSim, type CreatureDebug } from "./creatures.ts";
import { FRAMES, LOOKS, PIECE_NAMES } from "./frames.ts";
import { piece, type PieceInfo, type Three, type ThreeKit } from "./kit.ts";
import {
  biomeRoster,
  readSpec,
  sceneKeyOf,
  type Biome,
  type CreatureSpec,
  type Roster,
  type RosterEntry,
} from "./manifests.ts";
import {
  atProgress,
  CAMERA_DISTANCE,
  fieldLook,
  PHASES,
  phaseAt,
  phaseFillAt,
  pieceShown,
  progressAt,
  sceneryChange,
  sceneryPlan,
  sizeAt,
  type FillMode,
  type PhaseAt,
} from "./phases.ts";
import {
  createSeededRandom,
  createWatchTimer,
  fieldOfView,
  groundHeight,
  nextDayRecord,
  readDayRecord,
  residentSpawns,
  rosterIdFor,
  smoothstep,
  spawnsKey,
  speciesWords,
  type ResidentInfo,
  type ResidentSpawn,
  type SceneResident,
  type SceneView,
} from "./rules.ts";
import {
  nextQuality,
  qualityLevels,
  startQuality,
  type RememberedQuality,
} from "./quality.ts";
import { createMemorials, type MemorialsDebug } from "./memorials.ts";
import { createNursery, type NurseryDebug } from "./nursery.ts";
import { createResidentNames, type ResidentNames } from "./resident-names.ts";
import { createShading, FUNCS } from "./shading.ts";
import { createSparkles } from "./sparkles.ts";
import type { SceneHooks } from "./url-hooks.ts";
import { seasonValue, weatherAmounts, type WeatherReading } from "./weather.ts";
import { buildWorld } from "./world.ts";
import { zoomRect, type Zoom } from "./zoom.ts";

declare global {
  interface Window {
    /** creature id -> base64 glb, set by the models/assets/*-glb.js scripts (the model pipeline's seam) */
    LB_CREATURES?: Record<string, string>;
    /** scenery id -> base64 glb, likewise */
    LB_SCENERY?: Record<string, string>;
  }
}

export interface EcosystemStats {
  /** the last measured window, frames per second */
  fps: number | null;
  bloom: boolean;
  pixelRatio: number | null;
  creatures: number;
  loadMs: number | null;
  base: string | null;
}

export interface InspectPoseInput {
  yaw?: number;
  frac?: number;
  pitch?: number;
}

/** QA capture controls (models/shared/tools/capture_ecosystem.ts) */
export interface EcosystemInspect {
  readonly ready: boolean;
  readonly dur: number;
  /** orbit the camera round the inspected prop and set its sway to frac (0..1) of the loop; null releases it */
  pose(pose: InspectPoseInput | null): boolean;
}

/** One scenery entry's pieces in one phase, as drawn now. */
export interface SceneryGroupDebug {
  id: string;
  mode: FillMode;
  phase: number;
  /** pieces showing (a field: its count now) */
  shown: number;
  /** pieces when full (a field: its most) */
  of: number;
  /** a field's piece scale now */
  scale?: number;
}

export interface SceneryDebug {
  /** the phase and fill the scenery shows; it trails the game's while a phase change waits to be seen */
  phase: number;
  fill: number;
  /** floor and camera scale now */
  size: number;
  /** a phase change: waiting for the viewer to see the scene, or playing (size step, landmark rising or sinking) */
  moment: "none" | "waiting" | "playing";
  groups: SceneryGroupDebug[];
  landmarks: {
    id: string;
    phase: number;
    state: "hidden" | "arriving" | "standing" | "leaving";
  }[];
}

export interface EcosystemDebug extends Omit<NurseryDebug, "hatch"> {
  food: number;
  creatures: CreatureDebug[];
  /** a hatch waiting to be seen, or playing */
  hatch: NurseryDebug["hatch"];
  /** growth pieces pulsing (a finished task) */
  pulsing: number;
  scenery: SceneryDebug;
  memorials: MemorialsDebug;
}

export interface Manifests {
  roster: Roster;
  biomes: Biome[];
  biomesLoaded: boolean;
  /** the model base path the roster came from */
  base: string | null;
}

export interface LookState {
  yaw: number;
  pitch: number;
  /** the part of the view that is shown (zoom.ts) */
  zoom: Zoom;
}

export interface EngineHost {
  canvas: HTMLCanvasElement;
  stats: EcosystemStats;
  hooks: SceneHooks;
  look: LookState;
  manifests: Manifests;
  reducedMotion: MediaQueryList;
  isOpen(): boolean;
  inView(): boolean;
  view(): SceneView | null;
  sceneBiomeId(): number;
  biome(id: number): Biome;
  weather(): WeatherReading | null;
  /** the viewer can see the scene: most of it in the viewport, or full screen, on a visible page */
  onScreen(): boolean;
  /** a resident's leaving has played (or, with no travel to show, it is just gone) */
  departed(resident: SceneResident): void;
}

export interface SpeciesInfo {
  /** its spec name, else the roster name, else the id as words */
  name: string;
  /** null = not in the roster */
  rarity: string | null;
}

export interface Engine {
  apply(): void;
  kick(): void;
  /** draw one frame now (after the canvas was moved or cleared) */
  redraw(): void;
  loadCreatures(): Promise<void>;
  dropFood(count: number): void;
  /** the newest grown pieces of the world pulse (a finished task shows) */
  pulse(): void;
  readonly inspect: EcosystemInspect;
  /** the newest roster creature of the scene's biome: its spec name, else its roster id */
  readonly residentName: string | null;
  /** with no residents view: the roster creatures shown */
  readonly residentInfo: ResidentInfo;
  readonly describeSpecies: (species: string) => SpeciesInfo;
  readonly newToday: string[];
  readonly nextUp: string | null;
  /** resident name labels over the scene, and taps on residents */
  readonly names: ResidentNames;
  debug(): EcosystemDebug;
}

const SEEN_KEY = "lb-hab-seen";
const DAY_KEY = "lb-hab-day";
/** the quality this device last ran at (RememberedQuality) */
const QUALITY_KEY = "lb-hab-quality";
/** frame rate is measured over windows this long */
const FPS_WINDOW_MS = 1000;
/** frames skipped before measuring: shaders compile on the first frames */
const WARM_UP_FRAMES = 45;
/** the same skip after a quality change */
const SETTLE_FRAMES = 10;

export function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => {
      resolve();
    };
    script.onerror = () => {
      reject(new Error("load " + src));
    };
    document.head.appendChild(script);
  });
}

const base64Buffer = (base64: string): ArrayBuffer =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)).buffer;

function readJsonStore(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as unknown;
  } catch {
    return null;
  }
}
function writeJsonStore(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: the scene works without it */
  }
}

export function buildEngine(kit: ThreeKit, host: EngineHost): Engine {
  const { THREE } = kit;
  const { Vector3 } = THREE;
  const { canvas, stats, hooks, look, manifests } = host;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  /* `camera` is the whole composed view, which everything in the scene steers by; `viewCamera` draws the zoomed part of it */
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 150);
  const viewCamera = camera.clone();
  const random = createSeededRandom(7);
  const shading = createShading(kit);
  const shared = shading.uniforms;
  const world: WorldState = {
    group: null,
    medium: null,
    sceneKey: null,
    key: null,
    frame: FRAMES["reef"] ?? {
      ground: "#d8c290",
      speck: [220, 198, 150, 0.6],
      rock: [0, 0, 0, 0, 0],
      rocks: [],
      cover: null,
      mote: 0xe8fbff,
    },
    frameOverride: {},
    growth: [],
    fields: [],
    sizes: Array.from({ length: PHASES }, () => 1),
    shownAt: null,
    ambient: [],
    coralMaterials: [],
    blightInstances: null,
    blightCopies: [],
    neglectColors: null,
    inspected: null,
    rays: [],
    rockMaterial: null,
    snowUniforms: null,
    colliders: [],
    rocks: [],
    grips: [],
    propMixers: [],
    passKinds: [],
    envDirty: true,
  };
  const rayUniforms = {
    uRay: { value: 0.1 },
    uRayCol: { value: new THREE.Color(0xdffbff) },
  };
  const ctx: EngineContext = {
    kit,
    scene,
    camera,
    random,
    shading,
    rayUniforms,
    world,
    hooks,
    groundNormal: (x, z) => {
      const step = 0.05;
      return new Vector3(
        groundHeight(x - step, z) - groundHeight(x + step, z),
        2 * step,
        groundHeight(x, z - step) - groundHeight(x, z + step),
      ).normalize();
    },
  };

  /* dome: water gradient and Snell's window (water) or a plain sky gradient (land, air) */
  const domeUniforms = {
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uSurfCol: { value: new THREE.Color() },
  };
  const domeMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { ...shared, ...domeUniforms },
    vertexShader:
      "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader:
      FUNCS +
      `uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSurfCol; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); vec3 col = uwWater(d); float win = smoothstep(.5, .92, d.y); vec2 sp = d.xz / max(d.y, .08) * 1.6;
          col += uSurfCol * win * (.25 + uwCaus(sp, uTime * .5) * .55); float s = max(dot(d, uSunDir), 0.); col += uSunCol * (pow(s, 40.) * 2.5 + pow(s, 6.) * .25);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(60, 48, 24),
    domeMaterial,
  );
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentScene = new THREE.Scene();
  environmentScene.add(new THREE.Mesh(dome.geometry, domeMaterial));
  let environmentTarget: Three.WebGLRenderTarget | null = null;
  const bakeEnvironment = (): void => {
    const old = environmentTarget;
    environmentTarget = pmrem.fromScene(environmentScene, 0, 0.1, 100);
    scene.environment = environmentTarget.texture;
    if (old) old.dispose();
  };
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -9,
    right: 9,
    top: 9,
    bottom: -9,
    near: 1,
    far: 40,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const hemisphere = new THREE.HemisphereLight(0xfff8f0, 0xcaa77a, 0.6);
  scene.add(hemisphere);

  /* post: MSAA HDR -> bloom -> OutputPass -> grade (saturation drives "bleached") */
  const composer = new kit.EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }),
  );
  composer.addPass(new kit.RenderPass(scene, viewCamera));
  const bloom = new kit.UnrealBloomPass(
    new THREE.Vector2(256, 256),
    0.3,
    0.55,
    0.9,
  );
  composer.addPass(bloom);
  composer.addPass(new kit.OutputPass());
  const gradeUniforms = {
    tDiffuse: { value: null },
    sat: { value: 1.15 },
    contrast: { value: 1.08 },
    vig: { value: 0.3 },
    tint: { value: new THREE.Color(1, 1, 1) },
  };
  const grade = new kit.ShaderPass({
    uniforms: gradeUniforms,
    vertexShader:
      "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, contrast, vig; uniform vec3 tint; varying vec2 vUv;
        void main(){ vec2 d = vUv - .5; vec3 c = texture2D(tDiffuse, vUv).rgb * tint; float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, sat); c = (c - .5) * contrast + .5; c *= 1. - vig * dot(d, d) * 1.6; gl_FragColor = vec4(clamp(c, 0., 1.), 1.); }`,
  });
  /* ShaderPass clones the uniforms; put the typed ones back so the look writes reach the material */
  Object.assign(grade.uniforms, gradeUniforms);
  composer.addPass(grade);

  /* quality follows the frame rate */
  const levels = qualityLevels(devicePixelRatio);
  /* a QA view (a pinned prop or resident, which the model pipeline's tools photograph and judge) always draws at full quality */
  const qualityPinned = !!hooks.inspectId || !!hooks.forcedResident;
  let quality = startQuality(
    qualityPinned ? null : readJsonStore(QUALITY_KEY),
    levels.length,
    Date.now(),
  );
  function applyQuality(): void {
    const level = levels[quality.level] ?? levels[0];
    if (!level) return;
    /* the renderer resizes its canvas at once, so resize() would see nothing to do: the composer is sized here. Its
       buffers are rebuilt on a size change, which is when a new sample count takes hold. */
    renderer.setPixelRatio(level.pixelRatio);
    composer.renderTarget1.samples = level.samples;
    composer.renderTarget2.samples = level.samples;
    composer.setPixelRatio(level.pixelRatio);
    bloom.enabled = level.bloom;
    sun.castShadow = level.shadows;
    stats.pixelRatio = level.pixelRatio;
    stats.bloom = level.bloom;
    canvas.dataset["quality"] =
      `${String(level.pixelRatio)}x${level.bloom ? " bloom" : ""}${level.shadows ? " shadows" : ""}`;
  }
  applyQuality();

  /* ===== creatures ===== */
  const creatures = createCreatureSim(ctx, {
    passThrough: () => host.biome(host.sceneBiomeId()).pass_through ?? [],
    view: () => host.view(),
    kick: () => {
      kick();
    },
    departed: (resident) => {
      finishLeaving(resident);
    },
  });
  const sparkles = createSparkles(ctx);
  const nursery = createNursery(ctx, sparkles, {
    reduce: () => host.reducedMotion.matches,
  });
  const memorials = createMemorials(ctx, sparkles);
  const names = createResidentNames(
    ctx,
    viewCamera,
    canvas,
    () => host.view(),
    (species) => describeSpecies(species).name,
  );
  /* decoded once per page: two residents of one species share it (spawn clones the scene) */
  const gltfs = new Map<string, Promise<GLTF>>();
  function decode(entry: RosterEntry): Promise<GLTF> {
    let gltf = gltfs.get(entry.id);
    if (!gltf) {
      gltf = (async () => {
        if (!window.LB_CREATURES?.[entry.id])
          await loadScript((manifests.base ?? "") + entry.js);
        const base64 = window.LB_CREATURES?.[entry.id];
        if (!base64) throw new Error("no glb for " + entry.id);
        return new kit.GLTFLoader().parseAsync(base64Buffer(base64), "");
      })();
      gltfs.set(entry.id, gltf);
      void gltf.catch(() =>
        gltfs.delete(entry.id),
      ); /* a failed load is tried again next time */
    }
    return gltf;
  }
  const specs = new Map<string, Promise<CreatureSpec>>();
  /** spec names by roster id, once loaded */
  const specNames = new Map<string, string>();
  function specOf(entry: RosterEntry): Promise<CreatureSpec> {
    let spec = specs.get(entry.id);
    if (!spec) {
      spec = (async (): Promise<CreatureSpec> => {
        if (!entry.spec) return {};
        try {
          const response = await fetch((manifests.base ?? "") + entry.spec);
          return response.ok ? readSpec(await response.json()) : {};
        } catch {
          return {};
        }
      })().then((loaded) => {
        if (loaded.name) specNames.set(entry.id, loaded.name);
        return loaded;
      });
      specs.set(entry.id, spec);
    }
    return spec;
  }
  /* biome scenery (biomes.json `phases`, or an older flat `scenery`): roster glbs of kind scenery, decoded before the world is built */
  const useProps = (biome: Biome): boolean =>
    !hooks.forcedScene && sceneryPlan(biome) !== null;
  async function loadProps(biome: Biome): Promise<LoadedProps> {
    const out: LoadedProps = {};
    const planned = sceneryPlan(biome)?.entries.map((entry) => entry.id) ?? [];
    const ids = [
      ...planned,
      ...(biome.neglect?.blight ? [biome.neglect.blight] : []),
      ...(hooks.inspectId ? [hooks.inspectId] : []),
    ];
    for (const id of [...new Set(ids)]) {
      const fromInspect = id === hooks.inspectId && hooks.inspectSrc;
      const entry: RosterEntry | undefined =
        fromInspect && hooks.inspectSrc
          ? { id, js: hooks.inspectSrc, name: id.replace(/_/g, " ") }
          : manifests.roster.scenery.find((model) => model.id === id);
      if (!entry) {
        console.warn("[ecosystem] scenery not in roster:", id);
        continue;
      }
      try {
        if (!window.LB_SCENERY?.[id])
          await loadScript(
            fromInspect ? entry.js : (manifests.base ?? "") + entry.js,
          );
        const base64 = window.LB_SCENERY?.[id];
        if (!base64) throw new Error("no glb for " + id);
        out[id] = {
          entry,
          gltf: await new kit.GLTFLoader().parseAsync(base64Buffer(base64), ""),
        };
      } catch (error) {
        console.warn("[ecosystem] scenery failed", id, error);
      }
    }
    return out;
  }
  const biomeCreatures = (biomeId: number, medium: string): RosterEntry[] =>
    biomeRoster(manifests.roster, biomeId, medium);
  const sceneMedium = (): { biomeId: number; medium: string } => {
    const biomeId = host.sceneBiomeId();
    return { biomeId, medium: host.biome(biomeId).medium || "water" };
  };
  /* read every frame through the name labels; it changes only when the roster loads or another spec name arrives */
  let candidates: {
    creatures: RosterEntry[];
    names: number;
    list: { id: string; names: string[] }[];
  } | null = null;
  const speciesCandidates = (): { id: string; names: string[] }[] => {
    const creatures = manifests.roster.creatures;
    if (
      candidates?.creatures !== creatures ||
      candidates.names !== specNames.size
    ) {
      candidates = {
        creatures,
        names: specNames.size,
        list: creatures.map((entry) => ({
          id: entry.id,
          names: [entry.name, specNames.get(entry.id)].filter(
            (name): name is string => !!name,
          ),
        })),
      };
    }
    return candidates.list;
  };
  /* a species stored by its spec name ("Gulf Pipefish") is matched once the biome's specs are in */
  async function rosterEntryFor(species: string): Promise<RosterEntry | null> {
    let id = rosterIdFor(species, speciesCandidates());
    if (!id) {
      const { biomeId, medium } = sceneMedium();
      await Promise.all(biomeCreatures(biomeId, medium).map(specOf));
      id = rosterIdFor(species, speciesCandidates());
    }
    return manifests.roster.creatures.find((entry) => entry.id === id) ?? null;
  }
  function describeSpecies(species: string): SpeciesInfo {
    const id = rosterIdFor(species, speciesCandidates());
    const entry = id
      ? manifests.roster.creatures.find((candidate) => candidate.id === id)
      : undefined;
    if (!entry) return { name: speciesWords(species), rarity: null };
    return {
      name: specNames.get(entry.id) || entry.name || speciesWords(entry.id),
      rarity: entry.rarity || "common",
    };
  }
  const seenList = (): string[] => {
    const stored = readJsonStore(SEEN_KEY);
    return Array.isArray(stored)
      ? stored.filter((id): id is string => typeof id === "string")
      : [];
  };

  let residentName: string | null = null;
  let residentInfo: ResidentInfo = { count: 0, rarity: null };
  /* leavings: played on this page (never replayed here, even before the board records them), waiting for the viewer, and
     every resident seen so far, for the notice's name */
  const played = new Set<string>();
  const waitingToLeave = new Set<string>();
  const known = new Map<string, SceneResident>();
  /* who is on screen: the residents view's spawns, or (with none) the biome's newest roster creatures */
  let shownKey: string | null = null;
  let shownMode: "roster" | "residents" | null = null;
  const residentSpawnsNow = (): ResidentSpawn[] | null =>
    residentSpawns(host.view()?.residents, hooks.forcedResident, played);
  /* creature loads run one at a time, so a reload and a resident change never spawn the same creature twice; a failed one
     rejects for its caller and the next still runs */
  let creatureWork: Promise<void> = Promise.resolve();
  let queuedWork = 0;
  function queue(task: () => Promise<void>): Promise<void> {
    queuedWork++;
    const run = creatureWork.then(task).finally(() => {
      queuedWork--;
    });
    creatureWork = run.catch(() => undefined);
    return run;
  }

  async function loadAll(): Promise<void> {
    creatures.clear();
    waitingToLeave.clear();
    residentName = null;
    const { biomeId, medium } = sceneMedium();
    const biome = host.biome(biomeId);
    const props = useProps(biome) ? await loadProps(biome) : null;
    const sceneKey = sceneKeyOf(biome, hooks.forcedScene);
    const worldKey = sceneKey + (props ? "#" + String(biomeId) : "");
    if (medium !== world.medium || worldKey !== world.key) {
      pulses.clear();
      buildWorld(ctx, medium, sceneKey, biome, props);
      nursery.build();
      memorials.build();
      world.key = worldKey;
    }
    nursery.apply(host.view());
    memorials.apply(host.view()?.residents, played);
    const spawns = residentSpawnsNow();
    shownKey = spawnsKey(spawns);
    if (spawns) {
      shownMode = "residents";
      /* the week's arrival is the biome's newest roster creature, whoever lives here */
      const newest = biomeCreatures(biomeId, medium).at(-1);
      if (newest) {
        residentName = (await specOf(newest)).name || newest.id;
      }
      await spawnResidents(spawns);
    } else {
      shownMode = "roster";
      await loadRosterCreatures(biomeId, medium);
    }
    stats.creatures = creatures.count;
  }
  /* no residents view (capture.html, preview hooks, tests): the biome's newest 6 roster creatures, commons doubled, or a forced test resident twice */
  async function loadRosterCreatures(
    biomeId: number,
    medium: string,
  ): Promise<void> {
    const forced = hooks.forcedResident;
    const list = forced
      ? manifests.roster.creatures.filter((entry) => entry.id === forced)
      : biomeCreatures(biomeId, medium);
    if (forced && !list.length)
      console.warn("[ecosystem] resident not in roster:", forced);
    const seen = seenList();
    residentInfo = { count: 0, rarity: null };
    for (const entry of list.slice(-6)) {
      try {
        const [gltf, spec] = await Promise.all([decode(entry), specOf(entry)]);
        const copies = forced ? 2 : entry.rarity === "common" ? 2 : 1;
        const isNew = !!forced || !seen.includes(entry.id);
        for (let copy = 0; copy < copies; copy++)
          creatures.spawn(gltf, entry, spec, copy, isNew, null);
        residentName = spec.name || entry.id;
        residentInfo = {
          count: residentInfo.count + 1,
          rarity: entry.rarity || "common",
        };
        if (!forced && isNew) {
          seen.push(entry.id);
          writeJsonStore(SEEN_KEY, seen);
        }
      } catch (error) {
        console.warn("[ecosystem] creature failed", entry.id, error);
      }
    }
  }
  /* make the creatures match the residents: take out the unlisted ones (a leaving under way finishes), spawn the missing
     ones (one this viewer hasn't seen swims in), and line up the leavings */
  async function spawnResidents(spawns: ResidentSpawn[]): Promise<void> {
    const wanted = new Map(spawns.map((spawn) => [spawn.id, spawn]));
    creatures.removeWhere(
      (resident, leaving) =>
        !leaving && (resident === null || !wanted.has(resident)),
    );
    const present = creatures.residents();
    const seen = seenList();
    for (const [copy, spawn] of spawns.entries()) {
      known.set(spawn.id, spawn);
      if (spawn.leaving && !present.get(spawn.id)) waitingToLeave.add(spawn.id);
      if (present.has(spawn.id)) continue;
      const entry = await rosterEntryFor(spawn.species);
      if (!entry) {
        console.warn(
          "[ecosystem] resident species not in roster:",
          spawn.species,
        );
        continue;
      }
      try {
        const [gltf, spec] = await Promise.all([decode(entry), specOf(entry)]);
        const isNew = !spawn.leaving && !seen.includes(spawn.id);
        /* a hatchling this viewer hasn't seen comes out of today's open egg */
        const hatchling =
          isNew && spawn.juvenile && !host.reducedMotion.matches
            ? nursery.hatchling()
            : null;
        creatures.spawn(gltf, entry, spec, copy, isNew, spawn.id, hatchling);
        if (isNew) {
          seen.push(spawn.id);
          writeJsonStore(SEEN_KEY, seen);
        }
      } catch (error) {
        console.warn("[ecosystem] creature failed", entry.id, error);
      }
    }
    for (const id of waitingToLeave)
      if (!wanted.get(id)?.leaving) waitingToLeave.delete(id);
  }
  async function syncNow(): Promise<void> {
    const spawns = residentSpawnsNow();
    if (!spawns) {
      if (shownMode !== "roster") await loadAll();
      return;
    }
    shownMode = "residents";
    await spawnResidents(spawns);
    stats.creatures = creatures.count;
    kick();
  }
  /* on every state change: reload only when who is on screen changed (a resident settled, moved on, or the view arrived) */
  function syncResidents(): void {
    const key = spawnsKey(residentSpawnsNow());
    if (shownMode === null || key === shownKey)
      return; /* null: the first load is queued and reads the view itself */
    shownKey = key;
    queue(syncNow).catch((error: unknown) => {
      console.warn("[ecosystem] residents", error);
    });
  }

  /* A leaving plays once the scene has been on screen a moment, one at a time. With reduced motion, or when its creature
     couldn't load, there is no travel to show: it is just gone, and the card says so. */
  const leavingWatch = createWatchTimer();
  let nextLeavingAt = 0;
  function stepLeavings(time: number, reduce: boolean): void {
    const watched = leavingWatch.step(
      time,
      waitingToLeave.size > 0 && host.onScreen(),
    );
    if (!waitingToLeave.size || queuedWork || !host.onScreen()) return;
    if (!reduce && (watched < 1500 || time < nextLeavingAt)) return;
    for (const id of waitingToLeave) {
      waitingToLeave.delete(id);
      if (
        !reduce &&
        (known.get(id)?.died ? playDeath(id) : creatures.depart(id))
      ) {
        nextLeavingAt = time + 2500;
        return;
      }
      creatures.removeWhere((resident) => resident === id);
      finishLeaving(id);
    }
  }
  /* a death (hard mode): its creatures stop and the memorials play it out; it counts as played from the start, so a resync
     never spawns it again */
  function playDeath(id: string): boolean {
    const bodies = creatures.release(id);
    if (!bodies.length) return false;
    played.add(id);
    memorials.die(id, bodies, () => {
      finishLeaving(id);
    });
    stats.creatures = creatures.count;
    return true;
  }
  function finishLeaving(id: string): void {
    played.add(id);
    memorials.apply(host.view()?.residents, played);
    stats.creatures = creatures.count;
    const resident = known.get(id);
    if (resident) host.departed(resident);
  }

  /* ===== state -> look ===== */
  const color = (value: Three.ColorRepresentation): Three.Color =>
    new THREE.Color(value);
  const MURK_SHALLOW = color(0x6f8f4a);
  const MURK_DEEP = color(0x23361c);
  const NIGHT_SHALLOW = color(0x0a2a48);
  const NIGHT_DEEP = color(0x01070f);
  const DUSK = color(0xd9906a);
  const BLIGHT = color(0x8fb04a);
  let newToday: string[] = [];
  let nextUp: string | null = null;
  /* progress at the start of today, remembered per viewer, so "new today" and the grow-in survive reloads */
  function dayStart(view: SceneView, progress: number): number {
    if (view.pf != null || view.pinnedPhase) return view.pf0 ?? progress;
    const record = nextDayRecord(
      readDayRecord(readJsonStore(DAY_KEY)),
      new Date().toISOString().slice(0, 10),
      view.reef.biome,
      progress,
    );
    writeJsonStore(DAY_KEY, record);
    return record.f;
  }
  const nameOf = (object: Three.Object3D): string => {
    const info = piece(object);
    const kindName =
      info.kind === "coral" && world.medium !== "water"
        ? "bush"
        : info.kind
          ? PIECE_NAMES[info.kind]
          : undefined;
    return info.name || kindName || "something new";
  };
  /* ===== scenery by phase and fill (lib/phases.ts) ===== */
  const GROW_MS = 1600;
  const LEAVE_MS = 1100;
  const RISE_MS = 2600;
  const SINK_MS = 2200;
  const FIELD_MS = 1400;
  const SIZE_MS = 2800;
  /* floor and camera scale as drawn, animating from `sizeFrom` to `sizeTo` from `sizeStart` (0 = still) */
  let sceneSize = 1;
  let sizeFrom = 1;
  let sizeTo = 1;
  let sizeStart = 0;
  /* a phase change the viewer hasn't seen yet: it plays once the scene is on screen */
  let momentWaiting = false;
  /* the game biome the scenery last showed */
  let shownBiome: number | null = null;
  let fogDensity = 0.042;
  /* the QA capture keeps the plain game camera, so a candidate is judged at the size players first meet it */
  const cameraStep = (): number => (hooks.inspectId ? 1 : sceneSize);
  const showing = (grown: Three.Object3D): boolean =>
    grown.visible && !piece(grown).leaveStart;
  const isShownAt = (info: PieceInfo, at: PhaseAt): boolean =>
    info.fill
      ? pieceShown(info.fill, info.phase ?? 0, at)
      : (info.unlockAt ?? NaN) <= progressAt(at) + 1e-9;
  /* back to its grown scale and resting place */
  const settle = (grown: Three.Object3D): void => {
    const info = piece(grown);
    if (info.base) grown.scale.copy(info.base);
    if (info.rest) grown.position.copy(info.rest);
  };
  const rises = (info: PieceInfo): boolean =>
    info.landmark && info.prop && !!info.rest;
  /* What the scenery shows for the game's phase and fill. Within a phase, pieces grow in and shrink away as Growth comes and
     goes. A changed phase is a moment: the floor and camera step out to the phase's size, its landmark rises (a lost phase's
     sinks). It plays when the viewer can see it; on the first show after a (re)build, and with reduced motion, the scene just
     shows where things stand (today's new pieces still grow in on a load). */
  function showGrowth(view: SceneView, reduce: boolean): void {
    const target = phaseAt(view);
    const phases = view.reef.phases || PHASES;
    const startAt = atProgress(
      dayStart(view, progressAt(target, phases)),
      phases,
    );
    const fresh = world.growth.filter(
      (grown) =>
        isShownAt(piece(grown), target) && !isShownAt(piece(grown), startAt),
    );
    const thicker = world.fields.filter(
      (field) =>
        fieldLook(field.count, field.scale, phaseFillAt(field.phase, target))
          .count >
        fieldLook(field.count, field.scale, phaseFillAt(field.phase, startAt))
          .count,
    );
    newToday = [
      ...new Set([...fresh.map(nameOf), ...thicker.map((field) => field.name)]),
    ];
    const upcoming = world.growth
      .filter((grown) => !isShownAt(piece(grown), target))
      .sort((a, b) => (piece(a).unlockAt ?? 0) - (piece(b).unlockAt ?? 0))[0];
    nextUp = upcoming
      ? nameOf(upcoming) + (piece(upcoming).landmark ? " (landmark)" : "")
      : null;
    const change = sceneryChange(
      world.shownAt,
      shownBiome,
      target,
      view.reef.biome,
      reduce || host.onScreen(),
    );
    if (change === "wait") {
      momentWaiting = true;
      return;
    }
    momentWaiting = false;
    const first = change === "fresh";
    const instant = first || reduce;
    const now = performance.now();
    world.growth.forEach((grown) => {
      const info = piece(grown);
      const on = isShownAt(info, target);
      if (on === showing(grown)) return;
      /* schools and patches built at the origin would scale toward it: they just appear and go */
      const movable = grown.position.lengthSq() > 0 || !!info.rest?.lengthSq();
      if (on) {
        info.leaveStart = 0;
        settle(grown);
        grown.visible = true;
        const grows = first
          ? !info.landmark && !isShownAt(info, startAt)
          : true;
        if (!reduce && movable && grows) {
          info.growStart = now;
          if (!first && rises(info) && info.rest)
            sparkles.burst(
              info.rest.clone().setY(info.rest.y + 0.15),
              [0xfff4d6, 0xe8dcb8, 0xffffff],
              26,
              {
                rise: [0.4, 1.2],
                spread: [0.5, 1.4],
                gravity: 0.5,
                life: 1.6,
                size: 0.08,
              },
            );
        }
      } else {
        info.growStart = 0;
        if (instant || !movable) {
          grown.visible = false;
          settle(grown);
        } else info.leaveStart = now;
      }
    });
    world.fields.forEach((field) => {
      const look = fieldLook(
        field.count,
        field.scale,
        phaseFillAt(field.phase, target),
      );
      if (instant) {
        field.shown = field.from = field.to = look;
        field.start = 0;
        field.draw(look);
      } else if (
        look.count !== field.to.count ||
        look.scale !== field.to.scale
      ) {
        field.from = { ...field.shown };
        field.to = look;
        field.start = now;
      }
    });
    world.shownAt = target;
    shownBiome = view.reef.biome;
    const size = sizeAt(world.sizes, target.phase);
    if (instant) {
      sceneSize = sizeFrom = sizeTo = size;
      sizeStart = 0;
    } else if (size !== sizeTo) {
      sizeFrom = sceneSize;
      sizeTo = size;
      sizeStart = now;
    }
    const reach = 9 * Math.max(1, size);
    if (sun.shadow.camera.right !== reach) {
      Object.assign(sun.shadow.camera, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
      });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }
  /* each frame: grow-ins and landmark rises, shrink-aways and sinks, fields thickening or thinning, the size step */
  function stepGrowth(time: number): void {
    world.growth.forEach((grown) => {
      const info = piece(grown);
      if (!info.base) return;
      if (info.growStart) {
        const rise = rises(info);
        const progress = Math.min(
          1,
          (time - info.growStart) / (rise ? RISE_MS : GROW_MS),
        );
        if (rise && info.rest) {
          /* up through the sand, a touch past its place, and settling back */
          const back = 1.4;
          const eased =
            1 +
            (back + 1) * Math.pow(progress - 1, 3) +
            back * Math.pow(progress - 1, 2);
          grown.scale.copy(info.base);
          grown.position.copy(info.rest);
          grown.position.y -= (info.height ?? 1) * 1.05 * (1 - eased);
        } else {
          const eased =
            progress < 1
              ? 1 -
                Math.pow(1 - progress, 3) * (1 - Math.sin(progress * 9) * 0.15)
              : 1;
          grown.scale.copy(info.base).multiplyScalar(Math.max(0.01, eased));
        }
        if (progress >= 1) {
          info.growStart = 0;
          settle(grown);
        }
      } else if (info.leaveStart) {
        const sink = rises(info);
        const progress = Math.min(
          1,
          (time - info.leaveStart) / (sink ? SINK_MS : LEAVE_MS),
        );
        if (sink && info.rest) {
          grown.scale.copy(info.base).multiplyScalar(1 - 0.25 * progress);
          grown.position.copy(info.rest);
          grown.position.y -= (info.height ?? 1) * 1.1 * progress * progress;
        } else
          grown.scale
            .copy(info.base)
            .multiplyScalar(Math.max(0.01, 1 - smoothstep(0, 1, progress)));
        if (progress >= 1) {
          info.leaveStart = 0;
          grown.visible = false;
          settle(grown);
        }
      }
    });
    world.fields.forEach((field) => {
      if (!field.start) return;
      const progress = Math.min(1, (time - field.start) / FIELD_MS);
      const eased = smoothstep(0, 1, progress);
      field.shown = {
        count: field.from.count + (field.to.count - field.from.count) * eased,
        scale: field.from.scale + (field.to.scale - field.from.scale) * eased,
      };
      field.draw(field.shown);
      if (progress >= 1) field.start = 0;
    });
    if (sizeStart) {
      const progress = Math.min(1, (time - sizeStart) / SIZE_MS);
      sceneSize = sizeFrom + (sizeTo - sizeFrom) * smoothstep(0, 1, progress);
      if (progress >= 1) sizeStart = 0;
    }
  }
  function sceneryDebug(): SceneryDebug {
    const at = world.shownAt ?? { phase: 0, fill: 0 };
    const groups = new Map<string, SceneryGroupDebug>();
    const landmarks: SceneryDebug["landmarks"] = [];
    let moving = sizeStart !== 0;
    world.growth.forEach((grown) => {
      const info = piece(grown);
      const fill = info.fill;
      if (!fill) return;
      const id = info.kind ?? info.name ?? "";
      const phase = info.phase ?? 0;
      if (fill.mode === "landmark") {
        const state = !grown.visible
          ? "hidden"
          : info.growStart
            ? "arriving"
            : info.leaveStart
              ? "leaving"
              : "standing";
        if (state === "arriving" || state === "leaving") moving = true;
        landmarks.push({ id, phase, state });
        return;
      }
      const key = `${String(fill.entry)}:${String(phase)}`;
      const group = groups.get(key) ?? {
        id,
        mode: fill.mode,
        phase,
        shown: 0,
        of: fill.of,
      };
      groups.set(key, group);
      if (showing(grown)) group.shown++;
    });
    world.fields.forEach((field) => {
      if (field.start) moving = true;
      groups.set(`field:${field.id}:${String(field.phase)}`, {
        id: field.id,
        mode: "field",
        phase: field.phase,
        shown: Math.round(field.shown.count),
        of: field.max,
        scale: field.shown.scale,
      });
    });
    return {
      phase: at.phase,
      fill: at.fill,
      size: sceneSize,
      moment: momentWaiting ? "waiting" : moving ? "playing" : "none",
      groups: [...groups.values()],
      landmarks,
    };
  }
  const DEFAULT_VIEW: SceneView = {
    reef: {
      biome: 0,
      phase: 2,
      phases: 5,
      pts: 0,
      next: null,
      prev: 0,
      bleached: false,
    },
    cloudiness: 0,
    blight: 0,
    todayTide: null,
    overdue: 0,
    breaks: { sad: false, skipsToday: 0, lost: 0 },
    lessons: { hide: false, daysSince: null },
  };
  function apply(): void {
    syncResidents();
    const current = host.view();
    nursery.apply(current);
    memorials.apply(current?.residents, played);
    const view = current ?? DEFAULT_VIEW;
    const water = world.medium === "water";
    const cloudiness = view.cloudiness;
    const blight = view.blight;
    const bleached = view.reef.bleached;
    const now = new Date();
    const hour =
      hooks.forcedHour != null
        ? +hooks.forcedHour
        : now.getHours() + now.getMinutes() / 60;
    const weather = weatherAmounts(
      host.weather(),
      hooks.forcedWeather,
      Date.now(),
    ); /* real weather and season: look only, no game effect */
    const season = seasonValue(hooks.forcedMonth, now);
    const dayLength =
      12 + season * 1.8; /* longer summer days, shorter winter ones */
    const sunrise = 12 - dayLength / 2;
    const elevation =
      Math.sin(((hour - sunrise) / dayLength) * Math.PI) *
      (0.85 + season * 0.15);
    const day = Math.max(0, elevation);
    const night = 1 - smoothstep(-0.1, 0.25, elevation);
    const dusk = Math.max(0, 1 - Math.abs(elevation) / 0.3) * (1 - night * 0.6);
    const nightPull = water
      ? 0.72
      : 0.6; /* how far night pulls the colours toward NIGHT_*: moonlit, still readable */
    const sceneLook = {
      ...(LOOKS[world.sceneKey ?? "reef"] ??
        LOOKS["reef"] ?? { shallow: 0x3fd0e4, deep: 0x0a5a86 }),
    }; /* biomes.json frame overrides: water [shallow, deep], dens, light */
    const override = world.frameOverride;
    if (override.water) {
      sceneLook.shallow = override.water[0];
      sceneLook.deep = override.water[1];
    }
    if (override.dens) sceneLook.density = override.dens;
    if (override.light) sceneLook.light = override.light;
    const murk = world.neglectColors;
    shared.uShallow.value.set(sceneLook.shallow);
    shared.uDeep.value.set(sceneLook.deep);
    shared.uShallow.value
      .lerp(color(0x56626c), weather.cloud * 0.45)
      .lerp(color(0xc8d0d4), weather.fog * 0.5)
      .lerp(murk ? murk.shallow : MURK_SHALLOW, cloudiness * 0.65)
      .lerp(murk ? murk.tint : BLIGHT, blight * 0.35)
      .lerp(DUSK, dusk * 0.3)
      .lerp(NIGHT_SHALLOW, night * nightPull);
    shared.uDeep.value
      .lerp(color(0x1e252b), weather.cloud * 0.45)
      .lerp(murk ? murk.deep : MURK_DEEP, cloudiness * 0.6)
      .lerp(NIGHT_DEEP, night * nightPull);
    fogDensity =
      (water ? 0.042 : world.medium === "air" ? 0.05 : 0.018) *
      (sceneLook.density || 1) *
      (1 + cloudiness * 1.4) *
      (1 + night * 0.25) *
      (1 + weather.cloud * 0.3 + weather.fog * 2 + weather.rain * 0.4);
    shared.uDens.value = fogDensity / cameraStep();
    if (water) shared.uAbsorb.value.set(0.035, 0.012, 0.01);
    else shared.uAbsorb.value.set(0, 0, 0);
    shared.uAbsorb.value.multiplyScalar(1 + cloudiness * 0.5);
    const lightScale =
      (1 - cloudiness * 0.45) *
      (sceneLook.light || 1) *
      (1 - weather.cloud * 0.35 - weather.storm * 0.15) *
      (1 + season * 0.06);
    shared.uCaus.value = water
      ? 3.2 *
        Math.pow(day, 0.7) *
        (1 - cloudiness * 0.75) *
        (1 - weather.cloud * 0.6)
      : 0;
    shared.uCausCol.value.set(dusk > 0.4 ? 0xffd6b0 : 0xf4fdff);
    shared.uGlow.value = Math.max(night * 0.9, sceneLook.glow || 0);
    const azimuth = ((hour - sunrise) / dayLength) * Math.PI;
    const sunDirection = new Vector3(
      Math.cos(azimuth) * 0.55,
      Math.max(0.35, elevation) + 0.5,
      -0.35,
    ).normalize();
    sun.position.copy(sunDirection).multiplyScalar(18);
    sun.target.position.set(0, 0, -1);
    sun.color
      .set(night > 0.5 ? 0x8fb8ff : dusk > 0.4 ? 0xffc79a : 0xfff6e8)
      .lerp(color(season < 0 ? 0xcfe0ff : 0xffe2b0), Math.abs(season) * 0.2)
      .lerp(color(0xd8dde2), weather.cloud * 0.5);
    sun.intensity =
      (night > 0.5 ? 0.75 : 0.2 + day * (water ? 3.2 : 2.6)) * lightScale;
    domeUniforms.uSunDir.value.copy(sunDirection);
    domeUniforms.uSunCol.value
      .set(night > 0.5 ? 0x5a7ab0 : dusk > 0.4 ? 0xffb07a : 0xfff4dc)
      .multiplyScalar((night > 0.5 ? 0.4 : 0.4 + day) * lightScale);
    domeUniforms.uSurfCol.value
      .copy(shared.uShallow.value)
      .lerp(color(0xffffff), 0.5)
      .multiplyScalar(water ? (0.25 + day * 0.9) * lightScale : 0);
    scene.environmentIntensity = 0.4 + day * 0.2 + night * 0.15;
    hemisphere.intensity = (0.15 + day * 0.65 + night * 0.2) * lightScale;
    rayUniforms.uRay.value =
      (water ? 0.16 : 0.24) *
      day *
      (1 - cloudiness * 0.7) *
      (1 - weather.cloud * 0.7);
    const snow = world.snowUniforms;
    if (snow) {
      snow.uOp.value = water
        ? 0.45 + cloudiness * 0.5 + weather.rain * 0.25
        : 0.25 + weather.rain * 0.35 + weather.snow * 0.6;
      snow.uCol.value.set(
        water && night > 0.5
          ? 0x7af0ff
          : !water && weather.snow
            ? 0xffffff
            : world.frame.mote,
      );
    }
    if (world.rockMaterial)
      world.rockMaterial.color
        .set(0xffffff)
        .lerp(
          murk ? murk.tint : color(0x9aa060),
          Math.max(cloudiness, blight) * 0.6,
        );
    if (world.blightInstances)
      world.blightInstances.count = Math.round(blight * 270);
    {
      const shownCopies = Math.round(blight * world.blightCopies.length);
      const grow = 0.6 + 0.4 * blight;
      world.blightCopies.forEach((copy, k) => {
        copy.visible = k < shownCopies;
        const base = piece(copy).base;
        if (base) copy.scale.copy(base).multiplyScalar(grow);
      });
    }
    showGrowth(view, host.reducedMotion.matches);
    world.coralMaterials.forEach((material) => {
      material.emissive.set(bleached ? 0x5a5a58 : 0x000000);
    });
    gradeUniforms.sat.value =
      (bleached ? 0.35 : view.breaks.sad ? 0.75 : 1.15) *
      (1 - weather.cloud * 0.3 - weather.fog * 0.15);
    gradeUniforms.tint.value
      .set(1, 1, 1)
      .lerp(murk ? murk.tint : color(0xd8f0b0), blight * 0.5);
    renderer.toneMappingExposure =
      ((water ? 1.05 : 1.0) + night * 0.2) *
      (1 - weather.cloud * 0.22 - weather.storm * 0.1);
    if (stats.bloom) {
      bloom.strength = 0.28 + night * 0.55;
      bloom.threshold = 0.9 - night * 0.5;
    }
    world.envDirty = true;
    kick();
  }

  /* ===== a finished task shows: the newest grown pieces pulse once, with a glint ===== */
  const PULSE_MS = 600;
  /** pulsing pieces: when it started (frame clock ms), the point it swells about, and its resting position */
  const pulses = new Map<
    Three.Object3D,
    { start: number; pivot: Three.Vector3; position: Three.Vector3 }
  >();
  function pulse(): void {
    if (host.reducedMotion.matches) return;
    const latest = world.growth
      .filter(
        (grown) =>
          showing(grown) &&
          piece(grown).base &&
          !piece(grown).growStart &&
          !world.ambient.includes(grown),
      )
      .sort((a, b) => (piece(b).unlockAt ?? 0) - (piece(a).unlockAt ?? 0))
      .slice(0, 2);
    const now = performance.now();
    for (const grown of latest) {
      const running = pulses.get(grown);
      if (running) {
        running.start = now;
        continue;
      }
      grown.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(grown);
      const center = box.getCenter(new Vector3());
      pulses.set(grown, {
        start: now,
        pivot: new Vector3(center.x, box.min.y, center.z),
        position: grown.position.clone(),
      });
      sparkles.burst(
        new Vector3(center.x, box.max.y, center.z),
        [0xffffff, 0xfff2b0],
        12,
        {
          rise: [0.5, 1.1],
          spread: [0.15, 0.5],
          gravity: -0.4,
          life: 0.8,
          size: 0.07,
        },
      );
    }
    kick();
  }
  /* scale about its base point (so a piece built in world space doesn't drift), then back to its resting scale and place */
  function stepPulses(time: number, reduce: boolean): void {
    pulses.forEach((pulsing, grown) => {
      const info = piece(grown);
      const progress = Math.min(
        1,
        Math.max(0, (time - pulsing.start) / PULSE_MS),
      );
      if (
        reduce ||
        progress >= 1 ||
        !info.base ||
        info.growStart ||
        info.leaveStart
      ) {
        if (info.base && !info.growStart && !info.leaveStart)
          grown.scale.copy(info.base);
        grown.position.copy(pulsing.position);
        pulses.delete(grown);
        return;
      }
      const swell =
        1 + 0.14 * Math.sin(Math.PI * progress) * (1 - progress * 0.3);
      grown.scale.copy(info.base).multiplyScalar(swell);
      grown.position
        .copy(pulsing.position)
        .multiplyScalar(swell)
        .addScaledVector(pulsing.pivot, 1 - swell);
    });
  }

  /* ===== loop ===== */
  let frameRequest = 0;
  let lastFrame = 0;
  let environmentTick = 0;
  let framesToSkip = WARM_UP_FRAMES;
  let windowStart = 0;
  let windowFrames = 0;
  /* one frame drawn at `time`: after each full window, quality takes the measured frame rate */
  function measure(time: number): void {
    if (framesToSkip > 0) {
      framesToSkip--;
      windowStart = 0;
      return;
    }
    if (!windowStart) {
      windowStart = time;
      windowFrames = 0;
      return;
    }
    windowFrames++;
    const elapsed = time - windowStart;
    if (elapsed < FPS_WINDOW_MS) return;
    const fps = (windowFrames * 1000) / elapsed;
    stats.fps = Math.round(fps);
    windowStart = time;
    windowFrames = 0;
    const next = nextQuality(quality, fps, levels.length);
    const changed = next.level !== quality.level;
    quality = next;
    if (changed) {
      applyQuality();
      /* the new pixel ratio cleared the canvas after this frame's draw: draw again now, or one frame shows the empty canvas */
      composer.render(0);
      framesToSkip = SETTLE_FRAMES;
      writeJsonStore(QUALITY_KEY, {
        level: quality.level,
        settledAt: quality.settled ? Date.now() : null,
      } satisfies RememberedQuality);
    }
  }
  let aimed: { zoom: Zoom; fov: number; aspect: number } | null = null;
  /* viewCamera: the camera's view, cut down to the zoomed part (look.zoom is replaced, never changed in place) */
  function aimViewCamera(): void {
    viewCamera.position.copy(camera.position);
    viewCamera.quaternion.copy(camera.quaternion);
    if (
      aimed &&
      aimed.zoom === look.zoom &&
      aimed.fov === camera.fov &&
      aimed.aspect === camera.aspect
    )
      return;
    aimed = { zoom: look.zoom, fov: camera.fov, aspect: camera.aspect };
    viewCamera.fov = camera.fov;
    viewCamera.aspect = camera.aspect;
    const rect = zoomRect(look.zoom);
    /* three takes the aspect from the full size of the view offset, so the full view is `aspect` by 1 (not 1 by 1, which
       squares the picture), and the rectangle's x and width are scaled to match */
    const a = camera.aspect;
    if (rect)
      viewCamera.setViewOffset(
        a,
        1,
        rect.x * a,
        rect.y,
        rect.width * a,
        rect.height,
      );
    else viewCamera.clearViewOffset();
    viewCamera.updateProjectionMatrix();
  }
  function resize(): boolean {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = renderer.getPixelRatio();
    if (!width || !height) return false;
    /* floor: the renderer sizes its canvas with Math.floor, so a rounded comparison would see a fractional size as changed every frame */
    if (
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = fieldOfView(width / height);
      camera.updateProjectionMatrix();
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    }
    return true;
  }
  function frame(time: number): void {
    frameRequest = 0;
    const reduce = host.reducedMotion.matches;
    const motion = reduce ? 0 : 1;
    const dt = Math.min(0.05, lastFrame ? (time - lastFrame) / 1000 : 0.016);
    lastFrame = time;
    if (!resize()) return;
    const seconds = time / 1000;
    const inspected = world.inspected;
    const pose = inspected?.pose ?? null;
    shared.uTime.value = pose
      ? 3
      : reduce
        ? 3
        : seconds; /* QA pose: freeze everything else so only the candidate's pose changes */
    if (inspected)
      inspected.timeUniform.value = pose
        ? pose.frac * inspected.duration
        : shared.uTime.value;
    if (world.envDirty && time - environmentTick > 120) {
      bakeEnvironment();
      world.envDirty = false;
      environmentTick = time;
    }
    if (momentWaiting && host.onScreen()) {
      const view = host.view();
      if (view) showGrowth(view, reduce);
    }
    stepGrowth(time);
    const step = cameraStep();
    shared.uDens.value =
      fogDensity /
      step; /* the same haze at the same place on screen as the camera steps out */
    const drift = motion * Math.sin(seconds * 0.1) * 0.22;
    const orbit = drift + look.yaw;
    camera.position.set(
      Math.sin(orbit) * CAMERA_DISTANCE * step,
      (2.1 + look.pitch * 6) * step + motion * Math.sin(seconds * 0.3) * 0.08,
      Math.cos(orbit) * CAMERA_DISTANCE * step,
    );
    camera.lookAt(0, 1.0, -0.6 * step);
    if (inspected && pose) {
      const center = inspected.holder.position;
      const distance = Math.max(0.9, inspected.radius * 3.4);
      const pitch = pose.pitch ?? 0.45;
      camera.position.set(
        center.x + Math.sin(pose.yaw) * Math.cos(pitch) * distance,
        center.y + Math.sin(pitch) * distance,
        center.z + Math.cos(pose.yaw) * Math.cos(pitch) * distance,
      );
      camera.lookAt(center.x, center.y + inspected.radius * 0.4, center.z);
    }
    dome.position.copy(camera.position);
    aimViewCamera();
    /* motes are sized in pixels, so they follow the canvas and the zoom */
    if (world.snowUniforms)
      world.snowUniforms.uPx.value = canvas.height * 0.022 * look.zoom.scale;
    world.propMixers.forEach((mixer) => mixer.update(reduce || pose ? 0 : dt));
    if (inspected?.mixer) {
      if (inspected.pose)
        inspected.mixer.setTime(inspected.pose.frac * inspected.duration);
      else inspected.mixer.update(dt);
    }
    world.ambient.forEach((object) => {
      if (object.visible) piece(object).tick?.(motion ? seconds : 3);
    });
    stepPulses(time, reduce);
    world.rays.forEach((shaft, i) => {
      shaft.lookAt(camera.position.x, shaft.position.y, camera.position.z);
      shaft.rotateZ(
        (piece(shaft).slant ?? 0) + motion * Math.sin(seconds * 0.2 + i) * 0.04,
      );
    });
    stepLeavings(time, reduce);
    nursery.step(seconds, reduce || !!pose, host.onScreen());
    memorials.step(reduce ? 10 : dt);
    sparkles.step(reduce ? 1 : dt);
    creatures.step(
      pose ? 0 : reduce ? 0.016 : dt,
      seconds,
      reduce ? (creatures.foodCount ? 1 : 0) : 1,
    );
    composer.render(dt);
    names.step();
    if (!reduce && !qualityPinned) measure(time);
    if (running() && (!reduce || creatures.foodCount))
      frameRequest = requestAnimationFrame(frame);
  }
  /* draws now, in the caller's task: a canvas that was cleared or moved (a re-render puts the card in a new slot) must not
     wait for the next frame, which comes after a paint of the empty canvas */
  function redraw(): void {
    if (lastFrame === 0) return;
    if (resize()) composer.render(0);
  }
  const running = (): boolean =>
    (host.inView() || host.isOpen()) && document.visibilityState === "visible";
  function kick(): void {
    if (!frameRequest && running()) {
      lastFrame = 0;
      /* the pause is not a slow frame */
      windowStart = 0;
      frameRequest = requestAnimationFrame(frame);
    }
  }
  document.addEventListener("visibilitychange", kick);
  host.reducedMotion.addEventListener("change", kick);
  const inspect: EcosystemInspect = {
    get ready() {
      return !!world.inspected;
    },
    get dur() {
      return world.inspected ? world.inspected.duration : 0;
    },
    pose(input) {
      const inspected = world.inspected;
      if (!inspected) return false;
      inspected.pose = input
        ? { yaw: input.yaw || 0, frac: input.frac || 0, pitch: input.pitch }
        : null;
      kick();
      return true;
    },
  };
  return {
    apply,
    kick,
    redraw,
    loadCreatures: () => queue(loadAll),
    dropFood: (count) => {
      creatures.dropFood(count);
    },
    pulse,
    inspect,
    names,
    get residentName() {
      return residentName;
    },
    describeSpecies,
    get residentInfo() {
      return residentInfo;
    },
    get newToday() {
      return newToday;
    },
    get nextUp() {
      return nextUp;
    },
    debug: () => ({
      food: creatures.foodCount,
      creatures: creatures.debug(),
      ...nursery.debug(),
      pulsing: pulses.size,
      scenery: sceneryDebug(),
      memorials: memorials.debug(),
    }),
  };
}
