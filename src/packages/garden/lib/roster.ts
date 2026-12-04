/* Readers for the model pipeline's JSON (models/roster.json, models/biomes.json) and the plant pool built from them. */
import type { PlantPool } from "../../game/derive.ts";
import { speciesNames } from "./labels.ts";
import { requestRerender } from "./rerender.ts";

export interface RosterModel {
  id: string;
  kind?: string;
  name?: string;
  biome?: number;
  rarity?: string;
  added?: string;
  /** plants: the habit key this plant was made for, and which plant of that plot */
  plot?: string | null;
  gen?: number | null;
  /** the script under models/ that sets window.LB_PLANTS[id] */
  js?: string;
}

export interface BiomeLook {
  palette?: string[];
  owns?: string[];
}

/** What one phase of a biome adds to the scene: its props (roster scenery ids) and its landmarks. */
export interface SceneryPhase {
  props: string[];
  landmarks: string[];
}

export interface Biome {
  id: number;
  name: string;
  medium?: string;
  scene?: string;
  look?: BiomeLook;
  /** by phase (0 = the first): what each phase adds; empty when biomes.json lists none */
  scenery?: SceneryPhase[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const optionalString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;
const optionalNumber = (value: unknown): number | undefined =>
  typeof value === "number" ? value : undefined;
const stringList = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined;

function setDefined<T, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined,
): void {
  if (value !== undefined) target[key] = value;
}

/** roster.json `models`, keeping entries with a string id. */
export function readRosterModels(json: unknown): RosterModel[] {
  const models =
    isRecord(json) && Array.isArray(json.models) ? json.models : [];
  return models.filter(isRecord).flatMap((raw): RosterModel[] => {
    if (typeof raw.id !== "string") return [];
    const model: RosterModel = { id: raw.id };
    setDefined(model, "kind", optionalString(raw.kind));
    setDefined(model, "name", optionalString(raw.name));
    setDefined(model, "biome", optionalNumber(raw.biome));
    setDefined(model, "rarity", optionalString(raw.rarity));
    setDefined(model, "added", optionalString(raw.added));
    setDefined(
      model,
      "plot",
      raw.plot === null ? null : optionalString(raw.plot),
    );
    setDefined(model, "gen", raw.gen === null ? null : optionalNumber(raw.gen));
    setDefined(model, "js", optionalString(raw.js));
    return [model];
  });
}

/** biomes.json `biomes`, keeping entries with a numeric id and a name. */
export function readBiomes(json: unknown): Biome[] {
  const biomes =
    isRecord(json) && Array.isArray(json.biomes) ? json.biomes : [];
  return biomes.filter(isRecord).flatMap((raw): Biome[] => {
    if (typeof raw.id !== "number" || typeof raw.name !== "string") return [];
    const biome: Biome = { id: raw.id, name: raw.name };
    setDefined(biome, "medium", optionalString(raw.medium));
    setDefined(biome, "scene", optionalString(raw.scene));
    if (isRecord(raw.look)) {
      const look: BiomeLook = {};
      setDefined(look, "palette", stringList(raw.look.palette));
      setDefined(look, "owns", stringList(raw.look.owns));
      biome.look = look;
    }
    biome.scenery = sceneryByPhase(raw);
    return [biome];
  });
}

const idOf = (value: unknown): string | null =>
  typeof value === "string"
    ? value
    : isRecord(value) && typeof value.id === "string"
      ? value.id
      : null;
const addOnce = (list: string[], id: string): void => {
  if (!list.includes(id)) list.push(id);
};

/**
 * What each phase of one biomes.json biome adds, as the Ecosystem places it (ecosystem `sceneryPlan` and `placementPhase`;
 * garden/tests/scenery.test.ts checks the two agree): a non-empty `phases` list (`{ landmark?, scenery: [{ id, mode }] }` per
 * phase; an entry with mode `landmark` is a landmark), else an older flat `scenery` list, where an entry's `count` copies
 * spread evenly over its `phases` range (else its `phase`) and, marked `landmark`, its last copy is that phase's landmark.
 */
export function sceneryByPhase(raw: Record<string, unknown>): SceneryPhase[] {
  const phases: SceneryPhase[] = [];
  const at = (phase: number): SceneryPhase => {
    for (let index = phases.length; index <= phase; index++)
      phases.push({ props: [], landmarks: [] });
    return phases[phase] ?? { props: [], landmarks: [] };
  };
  const phaseOf = (value: unknown): number | null =>
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < 100
      ? value
      : null;
  if (Array.isArray(raw.phases) && raw.phases.length) {
    raw.phases.forEach((entry: unknown, phase) => {
      const added = at(phase);
      if (!isRecord(entry)) return;
      const landmark = idOf(entry.landmark);
      if (landmark) addOnce(added.landmarks, landmark);
      for (const piece of Array.isArray(entry.scenery) ? entry.scenery : []) {
        const id = idOf(piece);
        if (id)
          addOnce(
            isRecord(piece) && piece.mode === "landmark"
              ? added.landmarks
              : added.props,
            id,
          );
      }
    });
  } else if (Array.isArray(raw.scenery)) {
    for (const piece of raw.scenery) {
      const id = idOf(piece);
      if (!id || !isRecord(piece)) continue;
      const span = Array.isArray(piece.phases) ? piece.phases.map(phaseOf) : [];
      const from = span[0] ?? phaseOf(piece.phase) ?? 0;
      const to = Math.max(from, span[1] ?? from);
      const count =
        typeof piece.count === "number" && piece.count > 0
          ? Math.round(piece.count)
          : 1;
      for (let copy = 0; copy < count; copy++) {
        const added = at(from + Math.floor((copy * (to - from + 1)) / count));
        addOnce(
          piece.landmark === true && copy === count - 1
            ? added.landmarks
            : added.props,
          id,
        );
      }
    }
  }
  return phases;
}

/** Roster plants by id, filled when the plant pool loads. */
export const rosterPlants: Record<string, RosterModel> = {};

let pool: PlantPool | null = null;
let version = 0;

export const poolVersion = (): number => version;

const readableName = (id: string): string =>
  id.replace(/_/g, " ").replace(/^./, (char) => char.toUpperCase());

/** Feeds deriveGame: loads models/roster.json once, then asks the board to redraw. */
export function plantPool(): PlantPool {
  if (!pool) {
    pool = { n: 1, byBiome: {} };
    Promise.all([
      fetch("models/roster.json").then(
        (response) => response.json() as Promise<unknown>,
      ),
      fetch("models/biomes.json")
        .then((response) => response.json() as Promise<unknown>)
        .catch(() => null),
    ])
      .then(([rosterJson, biomesJson]) => {
        const plants = readRosterModels(rosterJson).filter(
          (model) => model.kind === "plant",
        );
        const byBiome: Record<string, string[]> = {};
        const meta: NonNullable<PlantPool["plants"]> = {};
        for (const model of plants) {
          rosterPlants[model.id] = model;
          speciesNames[model.id] = model.name || readableName(model.id);
          (byBiome[String(model.biome)] ??= []).push(model.id);
          meta[model.id] = {
            ...(model.added ? { added: model.added } : {}),
            plot: model.plot ?? null,
            gen: model.gen ?? null,
          };
        }
        const biomeCount =
          isRecord(biomesJson) && Array.isArray(biomesJson.biomes)
            ? biomesJson.biomes.length
            : 0;
        pool = { n: biomeCount || 1, byBiome, plants: meta };
        version++;
        if (plants.length) requestRerender();
      })
      .catch(() => undefined);
  }
  return pool;
}

let biomeList: Biome[] | null = null;
const FALLBACK_BIOMES: Biome[] = [
  { id: 0, name: "Coral shallows", medium: "water" },
];

/** The biome with this id from models/biomes.json, or one picked by id while it loads (redraws after). */
export function biomeById(id: number): Biome {
  if (!biomeList) {
    biomeList = [];
    fetch("models/biomes.json")
      .then((response) => response.json() as Promise<unknown>)
      .then((json) => {
        biomeList = readBiomes(json);
        requestRerender();
      })
      .catch(() => undefined);
  }
  const list = biomeList.length ? biomeList : FALLBACK_BIOMES;
  return (
    list.find((biome) => biome.id === id) ??
    list[((id % list.length) + list.length) % list.length] ??
    FALLBACK_BIOMES[0] ?? { id: 0, name: "" }
  );
}

let rosterModels: RosterModel[] | null = null;

/** A roster model's display name (creature, plant or scenery): its roster name, else its id as words. Ids show as words
    until roster.json has loaded, then the board redraws. */
export function modelName(id: string): string {
  if (!rosterModels) {
    rosterModels = [];
    fetch("models/roster.json")
      .then((response) => response.json() as Promise<unknown>)
      .then((json) => {
        rosterModels = readRosterModels(json);
        requestRerender();
      })
      .catch(() => undefined);
  }
  return (
    rosterModels.find((model) => model.id === id)?.name ||
    id.replace(/[-_]/g, " ").replace(/^./, (char) => char.toUpperCase())
  );
}
