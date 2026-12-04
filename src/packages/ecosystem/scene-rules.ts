/* The scene's pure rules (no three.js, no DOM): URL hooks, weather and season, manifests, growth, resting, residents, the nursery,
   card text. */
export { hookFromUrl, readSceneHooks, residentFromUrl, type SceneHooks } from './lib/url-hooks.ts';
export { seasonValue, weatherAmounts, type WeatherAmounts, type WeatherReading } from './lib/weather.ts';
export { biomeFor, biomeRoster, hatchPool, readBiomes, readRoster, readSpec, sceneKeyOf, type Biome, type CreatureSpec, type Roster, type RosterEntry } from './lib/manifests.ts';
export {
  createSeededRandom, eggWords, FEED_VIEW, feedDropPoint, fieldOfView, groundHeight, hideAction, infoLine, JUVENILE_SCALE, livingResidentChip, movedOnNotice, nextDayRecord,
  NURSERY_SPOT, phaseFill, phaseLabel, pinPhase, placementPhase, progressOf, readDayRecord, residentChip, residentSpawns, restSpec, rosterIdFor, smoothstep, spawnsKey,
  TRINKET_CAP, trinketSpots, unlockShare, YESTERDAY_SPOT,
  type DayRecord, type EggView, type ResidentSpawn, type ResidentsView, type RestSpec, type SceneResident, type SceneView, type Vec3,
} from './lib/rules.ts';
