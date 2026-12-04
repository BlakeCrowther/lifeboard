import { describe, expect, it } from "vitest";
import {
  MAX_PIXEL_RATIO,
  MIN_PIXEL_RATIO,
  nextQuality,
  NO_ZOOM,
  panBy,
  pinchFactor,
  qualityLevels,
  SLOW_WINDOWS,
  SMOOTH_WINDOWS,
  startQuality,
  wheelFactor,
  ZOOM_MAX,
  zoomBy,
  zoomRect,
  type QualityState,
} from "../scene-rules.ts";

/** the state after `count` windows at `fps` */
const run = (
  state: QualityState,
  fps: number,
  count: number,
  levelCount: number,
): QualityState => {
  let next = state;
  for (let i = 0; i < count; i++) next = nextQuality(next, fps, levelCount);
  return next;
};

describe("render quality levels", () => {
  it("starts at the screen ratio, capped, and gives up bloom, then pixels down to the floor, then shadows", () => {
    const levels = qualityLevels(3);
    expect(levels[0]).toEqual({
      bloom: true,
      pixelRatio: 3,
      samples: 2,
      shadows: true,
    });
    expect(levels[1]).toEqual({
      bloom: false,
      pixelRatio: 3,
      samples: 2,
      shadows: true,
    });
    /* fewer pixels get more multisampling: at the floor, edges are smoothed by samples rather than density */
    expect(levels.map((level) => level.samples)).toEqual([2, 2, 2, 4, 4, 4]);
    expect(levels.slice(2).map((level) => level.pixelRatio)).toEqual([
      2.5,
      2,
      MIN_PIXEL_RATIO,
      MIN_PIXEL_RATIO,
    ]);
    expect(levels.map((level) => level.shadows)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(qualityLevels(4)[0]?.pixelRatio).toBe(MAX_PIXEL_RATIO);
  });
  it("never goes below the floor, or below a screen that is under it", () => {
    for (const ratio of [1, 1.25, 1.5, 2, 2.625, 3, 3.5]) {
      const levels = qualityLevels(ratio);
      const floor = Math.min(ratio, MIN_PIXEL_RATIO);
      expect(Math.min(...levels.map((level) => level.pixelRatio))).toBe(floor);
      /* each level costs no more than the one before, and differs from it */
      const ratios = levels.map((level) => level.pixelRatio);
      expect(ratios).toEqual([...ratios].sort((a, b) => b - a));
      levels.slice(1).forEach((level, i) => {
        expect(level).not.toEqual(levels[i]);
      });
    }
    expect(qualityLevels(1).map((level) => level.pixelRatio)).toEqual([
      1, 1, 1,
    ]);
  });
});

describe("render quality follows the frame rate", () => {
  const COUNT = qualityLevels(3).length;
  it("keeps full quality through one slow window and through middling frame rates", () => {
    expect(run(startQuality(), 50, 30, COUNT).level).toBe(0);
    /* a slow window, a fine one, a slow one: never two in a row */
    let state = startQuality();
    for (let i = 0; i < 10; i++)
      state = nextQuality(nextQuality(state, 30, COUNT), 50, COUNT);
    expect(state.level).toBe(0);
  });
  it("gives up one level per slow stretch, two when frames are far from smooth", () => {
    expect(run(startQuality(), 40, SLOW_WINDOWS, COUNT).level).toBe(1);
    expect(run(startQuality(), 40, SLOW_WINDOWS * 2, COUNT).level).toBe(2);
    expect(run(startQuality(), 15, SLOW_WINDOWS, COUNT).level).toBe(2);
  });
  it("stops at the lowest level when that bought frames", () => {
    const slowed = run(startQuality(), 20, SLOW_WINDOWS * 2, COUNT);
    const floor = run(slowed, 30, SLOW_WINDOWS * 20, COUNT);
    expect(floor.level).toBe(COUNT - 1);
    expect(floor.settled).toBe(false);
  });
  it("goes back to full quality for good when lowering it bought no frames (a capped refresh rate)", () => {
    const capped = run(startQuality(), 30, SLOW_WINDOWS * COUNT, COUNT);
    expect(capped).toMatchObject({ level: 0, settled: true });
    expect(run(capped, 30, 50, COUNT).level).toBe(0);
  });
  it("climbs back one level only after a long smooth stretch", () => {
    const lowered = run(startQuality(), 40, SLOW_WINDOWS * 2, COUNT);
    expect(run(lowered, 60, SMOOTH_WINDOWS - 1, COUNT).level).toBe(2);
    expect(run(lowered, 60, SMOOTH_WINDOWS, COUNT).level).toBe(1);
    /* a middling window starts the count again */
    const broken = nextQuality(
      run(lowered, 60, SMOOTH_WINDOWS - 1, COUNT),
      50,
      COUNT,
    );
    expect(run(broken, 60, SMOOTH_WINDOWS - 1, COUNT).level).toBe(2);
  });
  it("does not flap: a level that proved too heavy after a climb is not tried again", () => {
    let state = run(startQuality(), 40, SLOW_WINDOWS, COUNT);
    expect(state.level).toBe(1);
    state = run(state, 60, SMOOTH_WINDOWS, COUNT);
    expect(state.level).toBe(0);
    state = run(state, 40, SLOW_WINDOWS, COUNT);
    expect(state.level).toBe(1);
    expect(run(state, 60, SMOOTH_WINDOWS * 5, COUNT).level).toBe(1);
  });
  it("starts from what was remembered, and from full quality when that does not fit", () => {
    const remembered = startQuality({ level: 3, settledAt: null }, COUNT);
    expect(remembered.level).toBe(3);
    expect(run(remembered, 60, SMOOTH_WINDOWS, COUNT).level).toBe(2);
    for (const stale of [
      null,
      "x",
      3,
      { level: COUNT },
      { level: -1 },
      { level: 1.5 },
      { level: "2" },
      { level: 0, settled: true },
    ])
      expect(startQuality(stale, COUNT)).toEqual(startQuality());
  });
  it("stays at a remembered level that is still slow: only a page that ran at full quality can tell a capped refresh rate", () => {
    for (const level of [COUNT - 1, COUNT - 2]) {
      const slow = run(
        startQuality({ level, settledAt: null }, COUNT),
        40,
        40,
        COUNT,
      );
      expect(slow).toMatchObject({ level: COUNT - 1, settled: false });
    }
  });
  it("takes a capped refresh rate as read for a day, then checks again", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const found = 1_000_000;
    expect(
      startQuality({ level: 0, settledAt: found }, COUNT, found + DAY - 1)
        .settled,
    ).toBe(true);
    expect(
      startQuality({ level: 0, settledAt: found }, COUNT, found + DAY).settled,
    ).toBe(false);
    /* a clock set back does not hold it for longer */
    expect(
      startQuality({ level: 0, settledAt: found }, COUNT, found - 1).settled,
    ).toBe(false);
  });
});

describe("zoom", () => {
  it("clamps between the whole view and the closest zoom", () => {
    expect(zoomBy(NO_ZOOM, 0.5)).toEqual(NO_ZOOM);
    expect(zoomBy(NO_ZOOM, 100).scale).toBe(ZOOM_MAX);
    expect(zoomBy(NO_ZOOM, Number.NaN)).toEqual(NO_ZOOM);
    expect(zoomRect(NO_ZOOM)).toBeNull();
  });
  it("keeps the scene under the pointer where it is", () => {
    const at = { x: 0.8, y: 0.3 };
    const first = zoomBy(NO_ZOOM, 2, at);
    /* the full-view point under `at`, before and after */
    const held = (zoom: typeof first): { x: number; y: number } => ({
      x: zoom.x + (at.x - 0.5) / zoom.scale,
      y: zoom.y + (at.y - 0.5) / zoom.scale,
    });
    expect(held(first).x).toBeCloseTo(0.8);
    expect(held(first).y).toBeCloseTo(0.3);
    const second = zoomBy(first, 1.5, at);
    expect(held(second).x).toBeCloseTo(held(first).x);
    expect(held(second).y).toBeCloseTo(held(first).y);
  });
  it("never shows past the edge of the full view", () => {
    for (const zoom of [
      zoomBy(NO_ZOOM, 3, { x: 1, y: 1 }),
      zoomBy(NO_ZOOM, 4, { x: 0, y: 0 }),
      panBy(zoomBy(NO_ZOOM, 2), 5, -5),
      zoomBy(panBy(zoomBy(NO_ZOOM, 4), -9, 9), 0.4),
    ]) {
      const rect = zoomRect(zoom);
      if (!rect) continue;
      expect(rect.x).toBeGreaterThanOrEqual(-1e-9);
      expect(rect.y).toBeGreaterThanOrEqual(-1e-9);
      expect(rect.x + rect.width).toBeLessThanOrEqual(1 + 1e-9);
      expect(rect.y + rect.height).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it("a pinch from the whole view follows the fingers as they slide", () => {
    /* zoom about the start point, then slide: the scene that began under the fingers ends under them */
    const start = { x: 0.3, y: 0.6 };
    const slid = panBy(zoomBy(NO_ZOOM, 2, start), 0.1, -0.05);
    const under = {
      x: slid.x + (start.x + 0.1 - 0.5) / slid.scale,
      y: slid.y + (start.y - 0.05 - 0.5) / slid.scale,
    };
    expect(under.x).toBeCloseTo(start.x);
    expect(under.y).toBeCloseTo(start.y);
  });
  it("slides with a drag: dragging right shows what was further left", () => {
    const zoomed = zoomBy(NO_ZOOM, 2);
    expect(panBy(zoomed, 0.2, 0).x).toBeCloseTo(0.4);
    expect(panBy(zoomed, 0, -0.2).y).toBeCloseTo(0.6);
    expect(panBy(NO_ZOOM, 0.3, 0.3)).toEqual(NO_ZOOM);
  });
  it("reads a pinch and a wheel as zoom factors", () => {
    expect(pinchFactor(100, 250)).toBe(2.5);
    expect(pinchFactor(0, 250)).toBe(1);
    expect(wheelFactor(-100, 0)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0)).toBeLessThan(1);
    expect(wheelFactor(100, 0) * wheelFactor(-100, 0)).toBeCloseTo(1);
    /* one notch of a line-mode mouse wheel is a real step; a wild delta is bounded */
    expect(wheelFactor(-3, 1)).toBeGreaterThan(1.3);
    /* a mouse wheel's notch is about one button step, not a leap to the limit */
    expect(wheelFactor(-100, 0)).toBeLessThanOrEqual(1.5);
    expect(wheelFactor(-100000, 0)).toBeLessThan(4);
  });
});
