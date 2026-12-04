/* Pure scene rules: no three.js, no DOM. The engine and the card call these; tests pin them. */
import type { Range, RestInput } from "./manifests.ts";

/** The reef fields of the game state the scene reads. */
export interface ReefView {
  biome: number;
  phase: number;
  phases: number;
  pts: number;
  next: number | null;
  prev: number;
  bleached: boolean;
}

/** A resident as the scene shows it. */
export interface SceneResident {
  id: string;
  /** roster creature id */
  species: string;
  name?: string | null;
  /** hatched and not grown yet: drawn smaller */
  juvenile?: boolean;
  /** it died here (hard mode): its leaving plays as a death and leaves a memorial */
  died?: boolean;
}

/** Today's egg as the scene shows it. */
export interface EggView {
  rarity: "common" | "rare" | "exotic";
  /** waiting until the ring fills */
  outcome: "waiting" | "hatched" | "lost";
}

/** The current biome's residents and their shared mood (SPEC.md Residents). */
export interface ResidentsView {
  /** living in the current biome, oldest first */
  living: SceneResident[];
  /** moved on or died, their leaving not shown yet */
  departing: SceneResident[];
  /** hungry days in a row, shared by all */
  hunger: number;
  mood: "fed" | "hungry" | "sulking";
  /** id of the resident that leaves if today closes as it stands */
  leavesTonight?: string | null;
  /** hard mode decides tonight: that resident dies instead of moving on */
  diesTonight?: boolean;
  /** residents that died in this biome, in the order they died: each has a memorial */
  memorials?: string[];
}

/** The game state fields the scene reads, plus the preview pins (`pf` = a fixed progress, `pf0` = its start of day). */
export interface SceneView {
  reef: ReefView;
  pf?: number | null;
  pf0?: number | null;
  /** set when ?phase= pins the phase */
  pinnedPhase?: boolean;
  todayTide: { pct: number; full: boolean } | null;
  overdue: number;
  /** open tasks that aren't overdue but were pushed (they foul the water too) */
  pushed?: number;
  growth?: { lostYesterday: number; atRisk: number };
  breaks: { sad: boolean; skipsToday: number; lost: number };
  lessons: { hide: boolean; daysSince: number | null };
  cloudiness: number;
  blight: number;
  /** who lives in the scene and how they feel. Absent = the scene shows the biome's newest roster creatures, with no
      hunger (capture.html, the preview hooks and tests). */
  residents?: ResidentsView;
  /** today's egg; null or absent = none today */
  egg?: EggView | null;
  /** what is left of yesterday's egg, shown for one day */
  eggYesterday?: "hatched" | "lost" | null;
  /** hatches that found the biome full: small keepsakes in the scene */
  trinkets?: number;
}

/** Seeded mulberry32: the world's layout depends on the exact order of calls, so builders must keep it. */
export interface SeededRandom {
  next: () => number;
  between: (low: number, high: number) => number;
  reset: () => void;
}

export function createSeededRandom(start = 7): SeededRandom {
  let seed = start;
  const next = (): number => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (low, high) => low + next() * (high - low),
    reset: () => {
      seed = start;
    },
  };
}

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export const smoothstep = (low: number, high: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Sand height at (x, z): gentle ripples plus a mound in front of the camera. */
export function groundHeight(x: number, z: number): number {
  const ripple =
    Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.3 +
    Math.sin(x * 2.3 + z * 1.7) * 0.1 +
    Math.sin(z * 3.1 - x) * 0.04;
  return ripple + 0.6 * Math.exp(-(x * x + (z + 1) * (z + 1)) / 10);
}

/** A hatchling's size until it has grown, as a share of its full size: RULES.egg.juvenileScale (SPEC.md "Daily egg"), copied
    so the scene's chunks share no game code with the page's (scene-rules.test.ts keeps the two equal). */
export const JUVENILE_SCALE = 0.5;

/** Where today's egg sits (x, z): on the ground at the front left, clear of the middle where residents roam and of the front
    lanes where sulking residents gather (the left-most lane is the last one filled). */
export const NURSERY_SPOT: [number, number] = [-1.85, 1.75];
/** What is left of yesterday's egg (x, z): behind and left of today's, so the two never overlap on screen. */
export const YESTERDAY_SPOT: [number, number] = [-2.5, 1.35];
/** Ground cover keeps out of this radius round today's egg and yesterday's (and twice as far toward the camera, so no blade
    stands in front of them), so the nursery reads at card size. */
const NURSERY_CLEARING = 0.7;
/** Trinkets drawn at most; more are kept but not shown. */
export const TRINKET_CAP = 12;

/** Whether (x, z) is in the nursery's clearing. */
export function inNurseryClearing(x: number, z: number): boolean {
  const near = (spot: readonly [number, number], radius: number): boolean => {
    const ahead = z - spot[1];
    return Math.hypot(x - spot[0], ahead > 0 ? ahead / 2 : ahead) < radius;
  };
  return (
    near(NURSERY_SPOT, NURSERY_CLEARING) ||
    near(YESTERDAY_SPOT, NURSERY_CLEARING * 0.65)
  );
}

/** Where the first `count` trinkets lie (x, z), at most TRINKET_CAP: on the ground round the nursery, clear of both eggs and of
    each other. Its own seeded sequence (never the world's), so one more trinket never moves the earlier ones. */
export function trinketSpots(count: number): [number, number][] {
  const random = createSeededRandom(31);
  const wanted = Math.max(0, Math.min(TRINKET_CAP, Math.floor(count)));
  const spots: [number, number][] = [];
  const clear = (
    x: number,
    z: number,
    from: readonly [number, number],
    gap: number,
  ): boolean => Math.hypot(x - from[0], z - from[1]) >= gap;
  for (let tries = 0; spots.length < wanted && tries < 500; tries++) {
    const angle = random.between(-0.6, Math.PI + 0.4);
    const radius = random.between(0.32, 0.85);
    const x = NURSERY_SPOT[0] + Math.cos(angle) * radius;
    const z = NURSERY_SPOT[1] + Math.sin(angle) * radius * 0.8;
    if (
      clear(x, z, NURSERY_SPOT, 0.32) &&
      clear(x, z, YESTERDAY_SPOT, 0.3) &&
      spots.every((spot) => clear(x, z, spot, 0.15))
    )
      spots.push([x, z]);
  }
  return spots;
}

/** Memorials drawn at most; more are kept but not shown. */
export const MEMORIAL_CAP = 12;
/** What a death (hard mode) leaves in the scene, by the biome's medium: an empty shell under water, a fallen feather in the air,
    small bones on land. */
export type MemorialKind = "shell" | "feather" | "bones";
export const memorialKind = (
  medium: string | null | undefined,
): MemorialKind =>
  medium === "air" ? "feather" : medium === "land" ? "bones" : "shell";

/** Where the first `count` memorials lie (x, z), at most MEMORIAL_CAP: on the open ground at the front (in front of the middle's
    scenery, so they read at card size), right of the nursery and its trinkets (the area starts past them), clear of each `keepClear` circle ([x, z, radius]: the world's solid scenery) and of
    each other. Its own seeded sequence, so with the same scenery a new memorial never moves the earlier ones. */
export function memorialSpots(
  count: number,
  keepClear: readonly (readonly [number, number, number])[] = [],
): [number, number][] {
  const random = createSeededRandom(43);
  const wanted = Math.max(0, Math.min(MEMORIAL_CAP, Math.floor(count)));
  const spots: [number, number][] = [];
  const near = (
    x: number,
    z: number,
    from: readonly [number, number],
    gap: number,
  ): boolean => Math.hypot(x - from[0], z - from[1]) < gap;
  for (let tries = 0; spots.length < wanted && tries < 800; tries++) {
    const x = random.between(-0.6, 2.0);
    const z = random.between(1.0, 2.4);
    if (keepClear.some(([cx, cz, radius]) => near(x, z, [cx, cz], radius)))
      continue;
    if (spots.some((spot) => near(x, z, spot, 0.42))) continue;
    spots.push([x, z]);
  }
  return spots;
}

/** The info line's words for the daily egg: today's while there is one, else a lost one from yesterday. null = nothing to say. */
export function eggWords(
  egg: EggView | null | undefined,
  yesterday: SceneView["eggYesterday"],
): string | null {
  if (egg?.outcome === "waiting")
    return `${egg.rarity === "rare" ? "a rare" : egg.rarity === "exotic" ? "an exotic" : "an"} egg hatches when today's ring fills`;
  if (egg?.outcome === "hatched") return "today's egg hatched";
  if (egg?.outcome === "lost") return "today's egg was lost";
  return yesterday === "lost" ? "yesterday's egg was lost" : null;
}

/** The scene's view of the game: ?phase= pins the phase (1-based) on top of the real game. */
export function pinPhase<T extends SceneView>(
  game: T,
  forcedPhase: number | null,
): T {
  if (!forcedPhase) return game;
  return {
    ...game,
    reef: {
      ...game.reef,
      phase: Math.min(forcedPhase, game.reef.phases || 5) - 1,
    },
    pinnedPhase: true,
  };
}

/** Progress at the start of today, kept per viewer (`d` day, `b` biome, `f` start, `fEnd` latest) so "new today" survives reloads. */
export interface DayRecord {
  d: string;
  b: number;
  f: number;
  fEnd?: number;
}

export function readDayRecord(raw: unknown): DayRecord | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Partial<Record<keyof DayRecord, unknown>>;
  if (
    typeof record.d !== "string" ||
    typeof record.b !== "number" ||
    typeof record.f !== "number"
  )
    return null;
  return typeof record.fEnd === "number"
    ? { d: record.d, b: record.b, f: record.f, fEnd: record.fEnd }
    : { d: record.d, b: record.b, f: record.f };
}

/** The record after seeing `progress` today. A new day in the same biome starts from yesterday's last progress. */
export function nextDayRecord(
  previous: DayRecord | null,
  today: string,
  biome: number,
  progress: number,
): DayRecord {
  let record = previous;
  if (
    !record ||
    record.d !== today ||
    record.b !== biome ||
    record.f > progress
  ) {
    const carried =
      record && record.b === biome && record.d !== today
        ? Math.min(record.fEnd ?? progress, progress)
        : progress;
    record = { d: today, b: biome, f: carried };
  }
  return { ...record, fEnd: progress };
}

/** Phase of the k-th of n copies of a scenery piece spread over a phase range. */
export function placementPhase(
  phases: Range,
  index: number,
  count: number,
): number {
  return phases[0] + Math.floor((index * (phases[1] - phases[0] + 1)) / count);
}

/** Share of the biome's progress (0..1) at which the i-th of `count` pieces of a phase unlocks; the last one (the landmark)
    lands as the phase completes. */
export function unlockShare(
  phase: number,
  index: number,
  count: number,
  phases = 5,
): number {
  const last = index === count - 1 && count > 1;
  return last ? (phase + 1) / phases - 1e-4 : (phase + index / count) / phases;
}

export interface RestSpec {
  on: string;
  pose: string;
  share: number;
  bout: Range;
  sessile: boolean;
}

const REST_SURFACES: Record<string, string[]> = {
  lie: ["sand"],
  cling: ["rock", "branch", "prop"],
  hang: ["branch", "prop"],
};

/** A creature's rest (docs/design/creature-rest.md), from the roster entry first (specs aren't published with the board), then the
    spec; ?rest=<on>_<pose> overrides. null = it never rests (unknown pose or a surface that pose can't use). */
export function restSpec(
  fromRoster: RestInput | undefined,
  fromSpec: RestInput | undefined,
  forcedRest: string | null,
  locomotion: string,
): RestSpec | null {
  let rest: RestInput | null = fromRoster ?? fromSpec ?? null;
  if (forcedRest) {
    const [on, pose] = forcedRest.split("_");
    rest = { ...(rest ?? {}) };
    if (on !== undefined) rest.on = on;
    else delete rest.on;
    if (pose !== undefined) rest.pose = pose;
    else delete rest.pose;
  }
  if (!rest?.pose || !rest.on) return null;
  const surfaces = REST_SURFACES[rest.pose];
  if (!surfaces?.includes(rest.on)) return null;
  const share = Math.min(1, Math.max(0.05, rest.share ?? 0.35));
  return {
    on: rest.on,
    pose: rest.pose,
    share,
    bout: rest.bout_s ?? [10, 25],
    sessile: share >= 1 || locomotion === "rooted",
  };
}

/** 45° vertical at 4:3 and wider; narrower (portrait) screens keep that horizontal view and see more above and below. */
export function fieldOfView(aspect: number): number {
  const base = (45 * Math.PI) / 180;
  const reference = 4 / 3;
  return aspect >= reference
    ? 45
    : Math.min(
        90,
        (2 * Math.atan((Math.tan(base / 2) * reference) / aspect) * 180) /
          Math.PI,
      );
}

export function phaseLabel(reef: ReefView): string {
  return `Phase ${String(Math.min(reef.phase + 1, reef.phases))} of ${String(reef.phases)}${reef.bleached ? " · bleached" : ""}`;
}

/** Fill of the progress bar toward the next phase, 0..1. */
export function phaseFill(reef: ReefView): number {
  const span = (reef.next ?? reef.pts) - reef.prev;
  const fill = span > 0 ? (reef.pts - reef.prev) / span : 1;
  return Math.max(0, Math.min(1, fill));
}

/** A species as words when nothing better is known: a roster id reads as its words (moon_jelly -> moon jelly). */
export const speciesWords = (species: string): string =>
  species.replace(/_/g, " ");

/** How a resident is named in a sentence: its own name, else "the <species>". */
function residentLabel(
  resident: SceneResident,
  speciesName: (species: string) => string = speciesWords,
): string {
  return resident.name?.trim() || `the ${speciesName(resident.species)}`;
}

/** The card's notice once a resident's leaving has played: it moved on, or (hard mode) died. */
export function leavingNotice(
  resident: SceneResident,
  speciesName: (species: string) => string = speciesWords,
): string {
  const who = residentLabel(resident, speciesName);
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} went hungry too long and ${resident.died ? "died" : "moved on"}`;
}

/** Frames further apart than this mean the scene stopped drawing (hidden tab, scrolled away) in between. */
const WATCH_GAP_MS = 500;

/**
 * How long the viewer has been watching something in one unbroken stretch. `step(time, watching)` is called per frame
 * with the frame clock in ms and returns the stretch so far in ms; the stretch restarts when `watching` was false or
 * frames stopped arriving, so time the scene spent out of sight never counts.
 */
export function createWatchTimer(): {
  step(time: number, watching: boolean): number;
} {
  let since = 0;
  let last = 0;
  return {
    step(time, watching) {
      if (!watching) {
        since = 0;
        return 0;
      }
      if (!since || time - last > WATCH_GAP_MS) since = time;
      last = time;
      return time - since;
    },
  };
}

/** The info line under the scene. `speciesName` names a resident with no name of its own. */
export function infoLine(
  view: SceneView,
  biome: { medium?: string; neglect?: { murk_name?: string } },
  newToday: string[],
  speciesName: (species: string) => string = speciesWords,
): string {
  const reef = view.reef;
  const tide = view.todayTide;
  const bits = [
    view.pf != null
      ? `preview: day ${String(Math.round(view.pf * 31.5))} of ~32`
      : `${String(Math.round(reef.pts))} / ${reef.next != null ? String(reef.next) : "–"} Growth`,
  ];
  bits.push(
    tide
      ? `today ${String(Math.round(tide.pct * 100))}%${tide.full ? ", full day" : ""}`
      : "today neutral",
  );
  const egg = eggWords(view.egg, view.eggYesterday);
  if (egg) bits.push(egg);
  if (newToday.length) bits.push(`new today: ${newToday.join(", ")}`);
  const fouling = [
    view.overdue ? `${String(view.overdue)} overdue` : "",
    view.pushed ? `${String(view.pushed)} pushed` : "",
  ]
    .filter(Boolean)
    .join(", ");
  if (fouling)
    bits.push(
      `${fouling}: ${biome.neglect?.murk_name || "murk"} clouding the ${biome.medium === "water" || !biome.medium ? "water" : "air"}`,
    );
  if (view.growth?.lostYesterday)
    bits.push(`lost ${String(view.growth.lostYesterday)} Growth yesterday`);
  const residents = view.residents;
  if (residents && residents.mood !== "fed")
    bits.push(
      `residents are ${residents.mood}: ${String(residents.hunger)} day${residents.hunger === 1 ? "" : "s"} without a fed ring`,
    );
  if (residents?.leavesTonight) {
    const leaver = residents.living.find(
      (resident) => resident.id === residents.leavesTonight,
    );
    bits.push(
      `finish half of today or ${leaver ? residentLabel(leaver, speciesName) : "a resident"} ${residents.diesTonight ? "dies" : "moves on"} tonight`,
    );
  }
  if (view.breaks.sad) {
    const skipped =
      view.breaks.skipsToday > 1
        ? `${String(view.breaks.skipsToday)} breaks`
        : "a break";
    bits.push(
      `skipped ${skipped} · the fish noticed${view.breaks.lost ? ` (−${String(view.breaks.lost)} growth)` : ""}`,
    );
  }
  if (view.lessons.hide)
    bits.push(
      `no lessons in ${String(view.lessons.daysSince)} days · the fish are hiding`,
    );
  return bits.join(" · ");
}

export interface ResidentInfo {
  count: number;
  rarity: string | null;
}

/** The resident chip's text: a forced test resident, else the newest resident with the count and a rare/exotic tag. */
export function residentChip(
  forcedResident: string | null,
  residentName: string | null,
  info: ResidentInfo | null,
): string | null {
  const who = forcedResident || residentName;
  if (!who) return null;
  if (forcedResident) return `Resident: ${forcedResident} (test)`;
  const tag =
    info?.rarity === "rare" || info?.rarity === "exotic"
      ? ` · ${info.rarity}`
      : "";
  return `${info && info.count > 1 ? `${String(info.count)} residents · newest ` : "Resident: "}${who}${tag}`;
}

/** residentChip's name and count from the residents view: the newest living resident (its name, else its species) and how
    many live here. No one living = no name, so no chip. */
export function livingResidentChip(
  residents: ResidentsView,
  describe: (species: string) => { name: string; rarity: string | null },
): { name: string | null; info: ResidentInfo } {
  const newest = residents.living[residents.living.length - 1];
  if (!newest) return { name: null, info: { count: 0, rarity: null } };
  const species = describe(newest.species);
  return {
    name: newest.name?.trim() || species.name,
    info: { count: residents.living.length, rarity: species.rarity },
  };
}

/** A creature the scene keeps for a resident; `leaving` = it plays its leaving once the scene is on screen. */
export interface ResidentSpawn extends SceneResident {
  leaving: boolean;
}

/** Who the scene shows: every living resident, then every departing one whose leaving hasn't played on this page (`played`).
    null = no residents view, or a forced test resident: the scene shows the biome's newest roster creatures instead. */
export function residentSpawns(
  residents: ResidentsView | undefined,
  forcedResident: string | null,
  played: ReadonlySet<string>,
): ResidentSpawn[] | null {
  if (!residents || forcedResident) return null;
  const spawns = new Map<string, ResidentSpawn>();
  for (const resident of residents.living)
    spawns.set(resident.id, { ...resident, leaving: false });
  for (const resident of residents.departing)
    if (!played.has(resident.id))
      spawns.set(resident.id, { ...resident, leaving: true });
  return [...spawns.values()];
}

/** Changes only when who is on screen (or who is leaving) changes, so a rename or a change of mood never reloads a creature. */
export function spawnsKey(spawns: ResidentSpawn[] | null): string {
  return spawns
    ? spawns
        .map((spawn) => spawn.id + (spawn.leaving ? ">" : ""))
        .sort()
        .join(",")
    : "roster";
}

const speciesKey = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "_");

/** The roster creature a resident's species names: its id, else an id or a name that reads the same once case, spaces and
    underscores are ignored (a species stored as "Gulf Pipefish" is gulf_pipefish). null = not in the roster. */
export function rosterIdFor(
  species: string,
  creatures: { id: string; names: string[] }[],
): string | null {
  if (creatures.some((creature) => creature.id === species)) return species;
  const key = speciesKey(species);
  return (
    creatures.find(
      (creature) =>
        speciesKey(creature.id) === key ||
        creature.names.some((name) => speciesKey(name) === key),
    )?.id ?? null
  );
}

/** How fast the creatures move: a skipped break or residents sulking from hunger slow them a lot, mild hunger a little. */
export function scenePace(
  view: Pick<SceneView, "breaks" | "residents"> | null,
): number {
  if (!view) return 1;
  if (view.breaks.sad || view.residents?.mood === "sulking") return 0.45;
  return view.residents?.mood === "hungry" ? 0.75 : 1;
}

/** What a creature does about hiding this frame: `hide` = tuck in by its shelter, `emerge` = come back out, `none` = nothing.
 *  Hiding applies from `roam` and from `enter` (a new resident swimming in), never to rooted creatures, and food brings everyone out. */
export function hideAction(input: {
  state: string;
  hiding: boolean;
  hasFood: boolean;
  rooted: boolean;
}): "hide" | "emerge" | "none" {
  if (
    input.hiding &&
    !input.hasFood &&
    !input.rooted &&
    (input.state === "roam" || input.state === "enter")
  )
    return "hide";
  if (input.state === "hide" && (!input.hiding || input.hasFood))
    return "emerge";
  return "none";
}

/** Where `feedDropPoint` aims: the column's height in the view (NDC, 1 = top edge) and its widest sideways reach. Below the chips along the top. */
export const FEED_VIEW = { top: 0.5, side: 0.6 };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Where food starts falling so the drop is on screen at any card shape: above the creatures' column, at `FEED_VIEW.top` of the way
 * up the camera's view, and no further sideways than `FEED_VIEW.side`. `forward` is the camera's unit view direction, `fov` its vertical
 * field of view (degrees), `aspect` width / height. World up is +Y. Null when the camera looks straight up or down.
 */
export function feedDropPoint(
  camera: Vec3,
  forward: Vec3,
  fov: number,
  aspect: number,
  column: { x: number; z: number },
  anchor: { x: number; z: number },
): Vec3 | null {
  const length = Math.hypot(forward.x, forward.z);
  if (length < 1e-6) return null;
  const tanV = Math.tan((fov * Math.PI) / 360);
  const tanH = tanV * aspect;
  /* camera basis: right = forward x up, up = right x forward */
  const right = { x: -forward.z / length, y: 0, z: forward.x / length };
  const up = {
    x: -forward.y * right.z,
    y: right.z * forward.x - right.x * forward.z,
    z: forward.y * right.x,
  };
  const at = { x: column.x, z: column.z };
  const view = (point: Vec3): { x: number; y: number; depth: number } => {
    const d = {
      x: point.x - camera.x,
      y: point.y - camera.y,
      z: point.z - camera.z,
    };
    return {
      x: d.x * right.x + d.z * right.z,
      y: d.x * up.x + d.y * up.y + d.z * up.z,
      depth: d.x * forward.x + d.y * forward.y + d.z * forward.z,
    };
  };
  /* pull the column toward the anchor until it fits sideways */
  for (let i = 0; i < 8; i++) {
    const probe = view({ x: at.x, y: camera.y, z: at.z });
    if (
      probe.depth > 0.5 &&
      Math.abs(probe.x / (probe.depth * tanH)) <= FEED_VIEW.side
    )
      break;
    at.x += (anchor.x - at.x) * 0.3;
    at.z += (anchor.z - at.z) * 0.3;
  }
  const dx = at.x - camera.x;
  const dz = at.z - camera.z;
  const k = FEED_VIEW.top * tanV;
  const denominator = up.y - k * forward.y;
  if (Math.abs(denominator) < 1e-6) return null;
  const y =
    camera.y +
    (k * (dx * forward.x + dz * forward.z) - (dx * up.x + dz * up.z)) /
      denominator;
  return { x: at.x, y, z: at.z };
}
