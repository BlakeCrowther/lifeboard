/* The scene's pure rules (no three.js, no DOM): URL hooks, weather and season, manifests, growth, how scenery fills a phase,
   resting, residents, the nursery, memorials, card text, what the models hold for the board's queue. */
export { hookFromUrl, readSceneHooks, residentFromUrl, type SceneHooks } from './lib/url-hooks.ts';
export { seasonValue, weatherAmounts, type WeatherAmounts, type WeatherReading } from './lib/weather.ts';
export { biomeFor, biomeRoster, hatchPool, readBiomes, readRoster, readSpec, sceneKeyOf, type Biome, type CreatureSpec, type Roster, type RosterEntry } from './lib/manifests.ts';
export {
  createSeededRandom, eggWords, fieldOfView, groundHeight, infoLine, JUVENILE_SCALE, leavingNotice, livingResidentChip, MEMORIAL_CAP, memorialKind, memorialSpots,
  nextDayRecord, NURSERY_SPOT, phaseFill, phaseLabel, pinPhase, placementPhase, readDayRecord, residentChip, residentSpawns, restSpec, rosterIdFor, smoothstep,
  spawnsKey, TRINKET_CAP, trinketSpots, unlockShare, YESTERDAY_SPOT, FEED_VIEW, feedDropPoint, hideAction,
  type DayRecord, type EggView, type MemorialKind, type ResidentSpawn, type ResidentsView, type RestSpec, type SceneResident, type SceneView, type Vec3,
} from './lib/rules.ts';
export {
  areaBounds, atProgress, clearOfNursery, DEFAULT_SIZES, FIELD_CAP, fieldLook, growOrder, landmarkCost, openRadius, phaseAt, phaseFillAt, pieceShown, piecesShown,
  progressAt, sceneryChange, sceneryPlan, sizeAt, type FieldLook, type FillMode, type FloorArea, type PhaseAt, type PieceFill, type SceneryEntry, type SceneryPlan,
} from './lib/phases.ts';
export { modelStock, type ModelStock } from './lib/stock.ts';
