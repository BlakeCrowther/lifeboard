// Game rules (SPEC.md): garden plots, Ecosystem growth, arrivals, lessons, the board's queue and nudges. Days and weeks are plain integers.
export {
  RULES,
  type GameRules,
  type LessonRules,
  type Rarity,
  type WeekResult,
} from "./lib/rules.ts";
export {
  finishPlant,
  newPlant,
  newPlot,
  plantWeek,
  plotWeek,
  rarityOf,
  weekResult,
  type FinishedPlant,
  type Plant,
  type Plot,
  type Seed,
} from "./lib/garden-plots.ts";
export {
  hardModeChosen,
  hardModeHistoryOf,
  hardModeOn,
  switchHardMode,
  type HardModeEntry,
} from "./lib/hard-mode.ts";
export {
  blight,
  cloudiness,
  dayTide,
  growthLoss,
  murkWeight,
  newReef,
  phaseThresholds,
  reefDay,
  type DayTide,
  type Diorama,
  type Reef,
  type ReefEvent,
} from "./lib/reef.ts";
export {
  eggsOf,
  exoticOwed,
  hatchSpecies,
  rareEggChance,
  type Egg,
  type EggDay,
  type EggOutcome,
} from "./lib/eggs.ts";
export {
  oneResidentPerSource,
  residentFates,
  residentMood,
  type ResidentDay,
  type ResidentFate,
  type ResidentMood,
  type ResidentRecord,
  type ResidentStatus,
  type Residents,
} from "./lib/residents.ts";
export { dateOfDayNumber, dayNumber } from "./lib/day-history.ts";
export {
  answerLesson,
  buildDeck,
  feedingOf,
  newLesson,
  poolStats,
  rungOf,
  sourceDone,
  type Lesson,
  type LessonAction,
  type PoolSource,
  type PoolStats,
} from "./lib/lessons.ts";
export {
  BOARD_LOG_DAYS,
  nameOn,
  namesNow,
  recentLog,
  riddleLine,
  type BoardLogKind,
  type BoardLogLine,
  type BoardLogWhat,
} from "./lib/board-log.ts";
export { biomeHistory, type BiomeHistory } from "./lib/biome-history.ts";
export { duskWarning, tasksToFeed, type DuskWarning } from "./lib/dusk.ts";
export { paceOf, paceOn, pacedRings, type PacedRing } from "./lib/pace.ts";
export {
  boardQueue,
  nextPhase,
  poolNeed,
  type BoardQueue,
  type ModelStock,
  type PhaseRef,
  type PoolNeed,
  type QueueInput,
} from "./lib/queue.ts";
export {
  boardNudge,
  type BoardNudge,
  type NudgeHabit,
  type NudgeInput,
  type NudgeStep,
} from "./lib/nudge.ts";
