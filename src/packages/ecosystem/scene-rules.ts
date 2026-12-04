/* The scene's pure rules (no three.js, no DOM): URL hooks, weather and season, manifests, growth, how scenery fills a phase,
   resting, residents, the nursery, memorials, card text, what the models hold for the board's queue, render quality, zoom. */
export { hookFromUrl, readSceneHooks, residentFromUrl, type SceneHooks } from './lib/url-hooks.ts';
export { seasonValue, weatherAmounts, type WeatherAmounts, type WeatherReading } from './lib/weather.ts';
export { biomeFor, biomeRoster, hatchPool, readBiomes, readRoster, readSpec, sceneKeyOf, type Biome, type CreatureSpec, type Roster, type RosterEntry } from './lib/manifests.ts';
export {
  createSeededRandom, createWatchTimer, fieldOfView, groundHeight, infoLine, JUVENILE_SCALE, leavingNotice, livingResidentChip, MEMORIAL_CAP, memorialKind,
  memorialSpots, nextDayRecord, NURSERY_SPOT, phaseFill, phaseLabel, pinPhase, placementPhase, readDayRecord, residentChip, residentSpawns, restSpec,
  rosterIdFor, smoothstep, spawnsKey, TRINKET_CAP, trinketSpots, unlockShare, YESTERDAY_SPOT,
  type DayRecord, type EggView, type MemorialKind, type ResidentSpawn, type ResidentsView, type RestSpec, type SceneResident, type SceneView,
} from './lib/rules.ts';
export {
  atProgress, clearOfNursery, DEFAULT_SIZES, FIELD_CAP, fieldLook, growOrder, landmarkCost, openRadius, phaseAt, pieceShown, piecesShown,
  progressAt, sceneryChange, sceneryPlan, sizeAt, type FieldLook, type FillMode, type FloorArea, type PhaseAt, type PieceFill, type SceneryEntry, type SceneryPlan,
} from './lib/phases.ts';
export { modelStock, type ModelStock } from './lib/stock.ts';
export {
  MAX_PIXEL_RATIO, MIN_PIXEL_RATIO, nextQuality, qualityLevels, SLOW_FPS, SLOW_WINDOWS, SMOOTH_FPS, SMOOTH_WINDOWS, startQuality, type QualityLevel, type QualityState, type RememberedQuality,
} from './lib/quality.ts';
export { NO_ZOOM, panBy, pinchFactor, wheelFactor, wheelZooms, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, zoomBy, zoomRect, type ViewPoint, type Zoom } from './lib/zoom.ts';
