/* How a biome's scenery fills its phases (SPEC.md "Ecosystem (rings and tasks)", biomes.json `phases`). A biome's plan comes from
   its `phases` list or, in a board's older biomes.json, its flat `scenery` list. Growth inside the current phase (its fill, 0 at
   the phase's start, 1 at the next threshold) decides how much of each piece shows; earlier phases stay full. Pure: no three.js. */
import type { Biome, Range, SceneryPlacement } from "./manifests.ts";
import {
  clamp,
  inNurseryClearing,
  NURSERY_SPOT,
  phaseFill,
  YESTERDAY_SPOT,
  type SceneView,
} from "./rules.ts";

const FILL_MODES = ["field", "scatter", "cluster", "landmark"] as const;
/** How a scenery entry fills its phase: a carpet that thickens and grows (field), pieces one by one (scatter), pieces outward
    from a centre (cluster), or one piece that arrives as the phase is reached (landmark). */
export type FillMode = (typeof FILL_MODES)[number];
const FLOOR_AREAS = ["floor", "edge", "back"] as const;
/** Where a scatter entry's pieces land: the whole floor, its sides, or a strip at the back. */
export type FloorArea = (typeof FLOOR_AREAS)[number];

/** Phases in a biome: RULES.tide.phases in the game package (SPEC.md), which this package can't import. */
export const PHASES = 5;
/** Most pieces one field entry draws (models/shared/tools/check_biome.py reads this line). */
export const FIELD_CAP = 240;
/** Floor and camera scale per phase when a biome gives none (for an older flat `scenery` biome, its camera only: placeSizes). */
export const DEFAULT_SIZES = [1, 1.08, 1.16, 1.24, 1.32];
/** Radius of the swimming room in the middle of the floor at size 1, for a biome without `space`. */
const OPEN_RADIUS = 1.8;

/** One scenery entry of a plan, in placement order (the seeded layout follows it). */
export interface SceneryEntry {
  id: string;
  mode: FillMode;
  /** the phase its pieces belong to; an older flat entry spreads its copies over [first, last] (placementPhase) */
  phases: Range;
  /** field: pieces at the phase's start and at its end; the others: [n, n], pieces when full */
  count: Range;
  /** field: piece scale at the phase's start and at its end; the others: [min, max] per piece */
  scale: Range;
  area: FloorArea;
  pass_through?: boolean;
  /** an older flat entry with `landmark: true`: its last copy is its phase's landmark */
  lastIsLandmark: boolean;
}

export interface SceneryPlan {
  /** share of the floor kept clear; null = the fixed swimming room (OPEN_RADIUS) */
  space: number | null;
  /** floor and camera scale per phase */
  sizes: number[];
  /** the floor scale each phase's pieces are placed at: `sizes`, or all 1 for an older flat list, so its pieces stand where they
      stood before phases had sizes (the camera still steps out) */
  placeSizes: number[];
  entries: SceneryEntry[];
}

/** Where the scene stands: the current phase (0-based) and how full it is (0..1). */
export interface PhaseAt {
  phase: number;
  fill: number;
}

/** A scatter, cluster or landmark piece's place in its group: the index-th to appear of the `of` pieces its entry has in its phase. */
export interface PieceFill {
  entry: number;
  mode: Exclude<FillMode, "field">;
  index: number;
  of: number;
}

export interface FieldLook {
  count: number;
  scale: number;
}

const isFillMode = (value: unknown): value is FillMode =>
  FILL_MODES.some((mode) => mode === value);
const isFloorArea = (value: unknown): value is FloorArea =>
  FLOOR_AREAS.some((area) => area === value);
const defaultSize = (phase: number): number =>
  DEFAULT_SIZES[Math.min(phase, DEFAULT_SIZES.length - 1)] ?? 1;

function phaseEntry(item: SceneryPlacement, phase: number): SceneryEntry {
  const mode = isFillMode(item.mode) ? item.mode : "scatter";
  const given = item.count;
  let count: Range;
  if (mode === "landmark") count = [1, 1];
  else if (mode === "field")
    count = Array.isArray(given)
      ? [given[0], given[1]]
      : [given ?? 0, given ?? 0];
  else {
    const pieces = Math.max(
      1,
      Math.round(Array.isArray(given) ? given[1] : (given ?? 1)),
    );
    count = [pieces, pieces];
  }
  const scale: Range =
    item.scale ??
    (mode === "field" ? [0.4, 1] : mode === "landmark" ? [1, 1] : [0.85, 1.15]);
  const entry: SceneryEntry = {
    id: item.id,
    mode,
    phases: [phase, phase],
    count,
    scale,
    area: isFloorArea(item.area) ? item.area : "floor",
    lastIsLandmark: false,
  };
  if (item.pass_through !== undefined) entry.pass_through = item.pass_through;
  return entry;
}

/** The older flat entry: `spread` cluster stays a cluster, scatter/edge/back scatter over that area, `landmark: true` makes its
    last copy the landmark of that copy's phase. */
function flatEntry(item: SceneryPlacement): SceneryEntry {
  const pieces =
    typeof item.count === "number" && item.count > 0
      ? Math.round(item.count)
      : 1;
  const entry: SceneryEntry = {
    id: item.id,
    mode: item.spread === "cluster" ? "cluster" : "scatter",
    phases: item.phases ?? [item.phase ?? 0, item.phase ?? 0],
    count: [pieces, pieces],
    scale: item.scale ?? [0.85, 1.15],
    area:
      item.spread === "edge" || item.spread === "back" ? item.spread : "floor",
    lastIsLandmark: item.landmark === true,
  };
  if (item.pass_through !== undefined) entry.pass_through = item.pass_through;
  return entry;
}

/** A biome's scenery plan: its `phases` list, else its flat `scenery` list on the default sizes. null = it names no scenery (the
    scene builder's own pieces fill it). */
export function sceneryPlan(
  biome: Pick<Biome, "phases" | "scenery" | "space">,
  phases = PHASES,
): SceneryPlan | null {
  const listed = biome.phases ?? [];
  if (listed.length) {
    const entries: SceneryEntry[] = [];
    const sizes: number[] = [];
    for (let phase = 0; phase < phases; phase++) {
      const given = listed[phase];
      sizes.push(clamp(given?.size ?? defaultSize(phase), 0.5, 2));
      if (given?.landmark)
        entries.push(
          phaseEntry({ id: given.landmark, mode: "landmark" }, phase),
        );
      for (const item of given?.scenery ?? [])
        entries.push(phaseEntry(item, phase));
    }
    if (!entries.length) return null;
    return {
      space:
        typeof biome.space === "number" ? clamp(biome.space, 0, 0.9) : null,
      sizes,
      placeSizes: sizes,
      entries,
    };
  }
  const flat = biome.scenery ?? [];
  if (!flat.length) return null;
  return {
    space: null,
    sizes: Array.from({ length: phases }, (_, phase) => defaultSize(phase)),
    placeSizes: Array.from({ length: phases }, () => 1),
    entries: flat.map(flatEntry),
  };
}

/** The plan's floor and camera scale at a phase. */
export function sizeAt(sizes: readonly number[], phase: number): number {
  return sizes[clamp(phase, 0, sizes.length - 1)] ?? 1;
}

/** Where the scene stands. A preview pin (`pf`, the biome's progress) gives both; ?phase= pins its phase full. */
export function phaseAt(
  view: Pick<SceneView, "reef" | "pf" | "pinnedPhase">,
): PhaseAt {
  const phases = view.reef.phases || PHASES;
  if (view.pf != null) return atProgress(view.pf, phases);
  return {
    phase: clamp(view.reef.phase, 0, phases - 1),
    fill: view.pinnedPhase ? 1 : phaseFill(view.reef),
  };
}

/** The biome's progress (0..1) at `at`, as the per-viewer day record keeps it. A full phase stays just short of the next one, so
    reading it back never reaches that phase's landmark. */
export function progressAt(at: PhaseAt, phases = PHASES): number {
  return (at.phase + clamp(at.fill, 0, 1 - 1e-6)) / phases;
}

export function atProgress(progress: number, phases = PHASES): PhaseAt {
  const total = clamp(progress, 0, 1) * phases;
  const phase = Math.min(phases - 1, Math.floor(total + 1e-9));
  return { phase, fill: clamp(total - phase, 0, 1) };
}

/** How the scenery moves from what it shows (`shown` in game biome `shownBiome`; null after a (re)build) to `target` in `biome`:
    `fresh` shows where things stand (the first show, or a new biome: finishing one is not a loss, so nothing runs backward),
    `wait` holds a phase change the viewer can't see yet (`canPlay`: on screen, or reduced motion, which never animates), `play`
    animates it. */
export function sceneryChange(
  shown: PhaseAt | null,
  shownBiome: number | null,
  target: PhaseAt,
  biome: number,
  canPlay: boolean,
): "fresh" | "wait" | "play" {
  if (!shown || shownBiome !== biome) return "fresh";
  return shown.phase !== target.phase && !canPlay ? "wait" : "play";
}

/** How full `phase` is when the scene is at `at`: 1 once passed, the fill while current, null before it is reached. */
export function phaseFillAt(phase: number, at: PhaseAt): number | null {
  return phase < at.phase ? 1 : phase === at.phase ? at.fill : null;
}

/** How many of a group's `of` pieces show at `fill` (null = their phase isn't reached). Scatter and cluster pieces appear one by
    one, the first as the phase starts (a reached phase is never bare), the last at fill (of - 1) / of; a landmark is there from
    its phase's start. */
export function piecesShown(
  mode: PieceFill["mode"],
  of: number,
  fill: number | null,
): number {
  if (fill == null || of <= 0) return 0;
  if (mode === "landmark") return of;
  return Math.min(of, Math.floor(clamp(fill, 0, 1) * of + 1e-9) + 1);
}

/** Whether a piece shows when the scene is at `at`. */
export function pieceShown(
  fill: PieceFill,
  phase: number,
  at: PhaseAt,
): boolean {
  return fill.index < piecesShown(fill.mode, fill.of, phaseFillAt(phase, at));
}

/** A field at `fill`: count[0] pieces at scale[0] (a carpet of seedlings) as its phase starts, count[1] at scale[1] when it is
    full; nothing before its phase. */
export function fieldLook(
  count: Range,
  scale: Range,
  fill: number | null,
): FieldLook {
  if (fill == null) return { count: 0, scale: 0 };
  const share = clamp(fill, 0, 1);
  return {
    count: clamp(
      Math.round(count[0] + (count[1] - count[0]) * share),
      0,
      FIELD_CAP,
    ),
    scale: scale[0] + (scale[1] - scale[0]) * share,
  };
}

/** The order a group's pieces appear in: a cluster grows outward from its centre, a scatter in the order it was placed. */
export function growOrder(
  mode: PieceFill["mode"],
  points: readonly (readonly [number, number])[],
  centre: readonly [number, number],
): number[] {
  const order = points.map((_, index) => index);
  if (mode !== "cluster") return order;
  const distance = (index: number): number => {
    const point = points[index];
    return point ? Math.hypot(point[0] - centre[0], point[1] - centre[1]) : 0;
  };
  return order.sort((a, b) => distance(a) - distance(b));
}

/** Where pieces land at floor scale `size`, as x and z ranges. The floor grows sideways and back, never toward the camera, so
    nothing new stands in front of the nursery. `edge` is one side (the placer alternates sides); `cluster` is where a cluster's
    centre can fall, `landmark` the back half where landmarks may stand (`landmarkCost` picks the spot). */
export function areaBounds(
  area: FloorArea | "cluster" | "landmark",
  size: number,
): { x: Range; z: Range } {
  switch (area) {
    case "edge":
      return { x: [4.2 * size, 6.8 * size], z: [-5 * size, 2] };
    case "back":
      return { x: [-6 * size, 6 * size], z: [-6.5 * size, -3.8 * size] };
    case "cluster":
      return { x: [-4.5 * size, 4.5 * size], z: [-3.5 * size, 1.5] };
    case "landmark":
      return { x: [-5.5 * size, 5.5 * size], z: [-6 * size, -2 * size] };
    default:
      return { x: [-6 * size, 6 * size], z: [-4.5 * size, 3] };
  }
}

/** Radius of the swimming room round the middle of the floor (0, -1) at `size`: `space` (share of the floor kept clear) as a
    circle, or the fixed room for a biome without it. */
export function openRadius(space: number | null, size: number): number {
  if (space == null) return OPEN_RADIUS * size;
  const floor = areaBounds("floor", size);
  const area = (floor.x[1] - floor.x[0]) * (floor.z[1] - floor.z[0]);
  return Math.sqrt((clamp(space, 0, 0.9) * area) / Math.PI);
}

/** The camera's distance from the middle of the floor at size 1; it steps out with the size. */
export const CAMERA_DISTANCE = 7.4;

/** How poorly a landmark at (x, z) would stand at floor scale `size`: 0 when it is clear of every rock (`rocks`: [x, z, radius]),
    no rock stands between it and the camera, and it is outside the swimming room (radius `open`); more the worse. A landmark
    has to read from the front, not show only its tip over a rock. */
export function landmarkCost(
  x: number,
  z: number,
  rocks: readonly (readonly [number, number, number])[],
  open: number,
  size: number,
): number {
  const cameraZ = CAMERA_DISTANCE * size;
  const towardX = x;
  const towardZ = z - cameraZ;
  const lengthSq = towardX * towardX + towardZ * towardZ;
  let cost = Math.max(0, open - Math.hypot(x, z + 1));
  for (const [rockX, rockZ, radius] of rocks) {
    cost += Math.max(0, radius + 0.4 - Math.hypot(x - rockX, z - rockZ));
    const along = (rockX * towardX + (rockZ - cameraZ) * towardZ) / lengthSq;
    if (along > 0 && along < 1)
      cost += Math.max(
        0,
        radius * 0.9 -
          Math.hypot(
            towardX * along - rockX,
            cameraZ + towardZ * along - rockZ,
          ),
      );
  }
  return cost;
}

/** (x, z) moved straight out of the nursery's clearing and any `keepClear` circle ([x, z, radius]), without a random draw, so
    the seeded layout after it stays put. */
export function clearOfNursery(
  x: number,
  z: number,
  keepClear: readonly (readonly [number, number, number])[] = [],
): [number, number] {
  const blocking = (
    px: number,
    pz: number,
  ): readonly [number, number] | null => {
    const circle = keepClear.find(
      ([cx, cz, radius]) => Math.hypot(px - cx, pz - cz) < radius,
    );
    if (circle) return [circle[0], circle[1]];
    if (!inNurseryClearing(px, pz)) return null;
    return Math.hypot(px - NURSERY_SPOT[0], pz - NURSERY_SPOT[1]) <=
      Math.hypot(px - YESTERDAY_SPOT[0], pz - YESTERDAY_SPOT[1])
      ? NURSERY_SPOT
      : YESTERDAY_SPOT;
  };
  let px = x;
  let pz = z;
  for (let step = 0; step < 80; step++) {
    const from = blocking(px, pz);
    if (!from) break;
    const length = Math.hypot(px - from[0], pz - from[1]);
    px += length > 1e-6 ? ((px - from[0]) / length) * 0.05 : 0.05;
    pz += length > 1e-6 ? ((pz - from[1]) / length) * 0.05 : 0;
  }
  return [px, pz];
}
