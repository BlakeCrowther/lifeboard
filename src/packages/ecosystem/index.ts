/* Ecosystem card: the three.js scene of the current biome, driven by game state. */
export { createEcosystem, type Ecosystem } from "./lib/ecosystem.ts";
export type {
  EcosystemDebug,
  EcosystemInspect,
  EcosystemStats,
  InspectPoseInput,
  SceneryDebug,
  SceneryGroupDebug,
} from "./lib/engine.ts";
export type { CreatureDebug } from "./lib/creatures.ts";
export type { WeatherReading } from "./lib/weather.ts";
export { residentFromUrl } from "./lib/url-hooks.ts";
export type {
  EggView,
  ResidentsView,
  SceneResident,
  SceneView,
} from "./lib/rules.ts";
export type { RiddleView } from "./lib/riddle-marker.ts";
