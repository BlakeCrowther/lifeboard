/* Render quality that follows the measured frame rate (pure: no three.js, no DOM). The scene starts at the screen's own
   pixel ratio with every effect on, and gives effects up one level at a time only while frames stay slow: bloom first,
   then pixel ratio in steps down to a floor that still looks clean, then shadows. It climbs back after a long smooth
   stretch, and a level that proved too heavy is not tried again. */
import { clamp } from "./rules.ts";

export interface QualityLevel {
  bloom: boolean;
  /** canvas pixels per CSS pixel */
  pixelRatio: number;
  /** multisampling: a dense canvas needs less of it, and its buffers are the scene's biggest memory cost */
  samples: number;
  shadows: boolean;
}

/** above this, more pixels cost far more than they show */
export const MAX_PIXEL_RATIO = 3;
/** below this, edges show stair-steps even with multisampling */
export const MIN_PIXEL_RATIO = 1.5;
const PIXEL_RATIO_STEP = 0.5;
const samplesFor = (pixelRatio: number): number => (pixelRatio > 2 ? 2 : 4);
/** how long a capped refresh rate is taken as read before it is checked again: low power mode and browser throttling come and go */
export const SETTLED_FOR_MS = 24 * 60 * 60 * 1000;
/** a window slower than this (frames per second) counts as slow */
const SLOW_FPS = 45;
/** a window at least this fast counts as smooth */
const SMOOTH_FPS = 55;
/** below this the scene is far from smooth, so it gives up two levels at once */
const VERY_SLOW_FPS = 24;
/** consecutive slow windows before giving a level up: one hitch (a model decoding, a shader compiling) is not a slow device */
export const SLOW_WINDOWS = 2;
/** consecutive smooth windows before trying a level back */
export const SMOOTH_WINDOWS = 10;
/** at the lowest level, frames must be at least this much faster than at full quality, or quality was never the cause */
const WORTHWHILE_GAIN = 1.25;

/** The levels from best to cheapest for a screen. A screen under the floor ratio keeps its own ratio throughout. */
export function qualityLevels(devicePixelRatio: number): QualityLevel[] {
  const full = clamp(devicePixelRatio || 1, 1, MAX_PIXEL_RATIO);
  const floor = Math.min(full, MIN_PIXEL_RATIO);
  const level = (
    pixelRatio: number,
    bloom: boolean,
    shadows: boolean,
  ): QualityLevel => ({
    bloom,
    pixelRatio,
    samples: samplesFor(pixelRatio),
    shadows,
  });
  const levels = [level(full, true, true), level(full, false, true)];
  for (
    let ratio = full - PIXEL_RATIO_STEP;
    ratio > floor;
    ratio -= PIXEL_RATIO_STEP
  )
    levels.push(level(ratio, false, true));
  if (floor < full) levels.push(level(floor, false, true));
  levels.push(level(floor, false, false));
  return levels;
}

export interface QualityState {
  /** index into the levels: 0 is full quality */
  level: number;
  /** consecutive slow, and smooth, windows so far */
  slow: number;
  smooth: number;
  /** the best level still worth trying (a lower index proved too heavy) */
  best: number;
  /** this level was reached by climbing, so a slow stretch here means it is too heavy */
  climbed: boolean;
  /** the frame rate that made full quality give a level up; null when this page never ran at full quality */
  fullFps: number | null;
  /** no more changes: lowering quality did not buy frames (a capped refresh rate, such as a phone's low power mode) */
  settled: boolean;
}

/** What a page keeps between loads, so a device doesn't work its way down (or find out its refresh rate is capped) every time. */
export interface RememberedQuality {
  level: number;
  /** when (ms since the epoch) lowering quality was found to buy no frames; null = not found */
  settledAt: number | null;
}

/** The starting state at `now`: full quality, or what was remembered if it still fits a ladder of `levelCount` levels. */
export function startQuality(
  remembered?: unknown,
  levelCount = 0,
  now = 0,
): QualityState {
  const kept =
    remembered && typeof remembered === "object"
      ? (remembered as Partial<RememberedQuality>)
      : {};
  const settled =
    typeof kept.settledAt === "number" &&
    now >= kept.settledAt &&
    now - kept.settledAt < SETTLED_FOR_MS;
  const level =
    !settled &&
    typeof kept.level === "number" &&
    Number.isInteger(kept.level) &&
    kept.level > 0 &&
    kept.level < levelCount
      ? kept.level
      : 0;
  return {
    level,
    slow: 0,
    smooth: 0,
    best: 0,
    climbed: false,
    fullFps: null,
    settled,
  };
}

/** The state after one measured window of `fps` frames per second, for a ladder of `levelCount` levels. */
export function nextQuality(
  state: QualityState,
  fps: number,
  levelCount: number,
): QualityState {
  if (state.settled) return state;
  const last = levelCount - 1;
  if (fps < SLOW_FPS) {
    const slow = state.slow + 1;
    if (slow < SLOW_WINDOWS) return { ...state, slow, smooth: 0 };
    const fullFps = state.fullFps ?? (state.level === 0 ? fps : null);
    if (state.level >= last) {
      if (fullFps !== null && fps < fullFps * WORTHWHILE_GAIN)
        return {
          ...state,
          level: 0,
          slow: 0,
          smooth: 0,
          fullFps,
          settled: true,
        };
      return { ...state, slow: 0, smooth: 0, fullFps };
    }
    const level = Math.min(last, state.level + (fps < VERY_SLOW_FPS ? 2 : 1));
    return {
      level,
      slow: 0,
      smooth: 0,
      best: state.climbed ? state.level + 1 : state.best,
      climbed: false,
      fullFps,
      settled: false,
    };
  }
  if (fps < SMOOTH_FPS) return { ...state, slow: 0, smooth: 0 };
  const smooth = state.smooth + 1;
  if (smooth < SMOOTH_WINDOWS || state.level <= state.best)
    return { ...state, slow: 0, smooth: Math.min(smooth, SMOOTH_WINDOWS) };
  return {
    ...state,
    level: state.level - 1,
    slow: 0,
    smooth: 0,
    climbed: true,
  };
}
