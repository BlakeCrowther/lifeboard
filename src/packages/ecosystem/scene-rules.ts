/* The scene's pure rules (no three.js, no DOM): URL hooks, weather and season, manifests, growth, resting, residents, card text. */
export { hookFromUrl, readSceneHooks, residentFromUrl, type SceneHooks } from './lib/url-hooks.ts';
export { seasonValue, weatherAmounts, type WeatherAmounts, type WeatherReading } from './lib/weather.ts';
export { biomeFor, readBiomes, readRoster, readSpec, sceneKeyOf, type Biome, type CreatureSpec, type Roster, type RosterEntry } from './lib/manifests.ts';
export {
  createSeededRandom, fieldOfView, groundHeight, infoLine, livingResidentChip, movedOnNotice, nextDayRecord, phaseFill, phaseLabel, pinPhase, placementPhase,
  progressOf, readDayRecord, residentChip, residentSpawns, restSpec, rosterIdFor, smoothstep, spawnsKey, unlockShare,
  type DayRecord, type ResidentSpawn, type ResidentsView, type RestSpec, type SceneResident, type SceneView,
} from './lib/rules.ts';
