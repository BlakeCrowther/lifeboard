import { describe, expect, it } from "vitest";
import { RULES, newLesson, poolStats, type Lesson } from "../index.ts";

const lesson = (
  id: string,
  level: number,
  due: number,
  state: Lesson["state"] = "active",
  sourceId = "book",
): Lesson => ({ id, sourceId, format: "", level, due, state });

describe("poolStats", () => {
  it("a thinning pool: no new lessons, reviews spread out, so it is low and says when it runs dry", () => {
    /* day 0 = today; twelve on the last rung, two a rung behind, as a book looks a few weeks in */
    const pool = [
      ...[2, 4, 4, 4, 4, 9, 9, 9, 9, 9, 10, 10].map((due, k) =>
        lesson(`a${String(k)}`, 3, due),
      ),
      lesson("b1", 2, 2),
      lesson("b2", 2, 5),
    ];
    const stats = poolStats(pool, 0);
    expect(stats).toMatchObject({
      fresh: 0,
      learning: 14,
      graduated: 0,
      capacity: 10,
      reviewsLeft: 16,
    });
    expect(stats.perDay).toEqual([0, 0, 2, 0, 4, 1, 0, 0, 0, 5, 2, 0, 0, 0]);
    expect(stats.weekCards).toBe(7);
    expect(stats.low).toBe(true);
    /* b2: passed on day 5 (level 3, back in 21 days), graduates on day 26 */
    expect(stats.lastDay).toBe(26);
  });

  it("a new book fills the room it can and is not low", () => {
    const pool = Array.from({ length: 15 }, (_, k) =>
      newLesson(`n${String(k)}`, "book", "", 0),
    );
    const stats = poolStats(pool, 0);
    expect(stats.perDay.slice(0, 5)).toEqual([10, 5, 0, 10, 5]);
    expect(stats.low).toBe(false);
    /* each lesson: new, then 3 reviews, then the graduating pass */
    expect(stats.reviewsLeft).toBe(15 * (RULES.lessons.intervals.length + 1));
  });

  it("overdue cards come back today, capped at the day's room", () => {
    const pool = Array.from({ length: 25 }, (_, k) =>
      lesson(`o${String(k)}`, 1, -3),
    );
    expect(poolStats(pool, 0).perDay.slice(0, 3)).toEqual([10, 10, 5]);
  });

  it("today only gets the room its feedings have left", () => {
    const pool = Array.from({ length: 12 }, (_, k) =>
      lesson(`o${String(k)}`, 1, 0),
    );
    expect(
      poolStats(pool, 0, undefined, RULES.lessons, 0).perDay.slice(0, 2),
    ).toEqual([0, 10]);
    expect(
      poolStats(pool, 0, undefined, RULES.lessons, 5).perDay.slice(0, 2),
    ).toEqual([5, 7]);
  });

  it("counts graduated and dropped per source and uses a source's own intervals", () => {
    const pool = [
      lesson("q1", 0, 0, "active", "quotes"),
      lesson("q2", 1, 0, "graduated", "quotes"),
      lesson("x1", 0, 0, "dropped", "book"),
    ];
    const stats = poolStats(pool, 0, (id) =>
      id === "quotes" ? [7] : undefined,
    );
    expect(stats.bySource["quotes"]).toMatchObject({
      fresh: 1,
      graduated: 1,
      reviewsLeft: 2,
      lastDay: 7,
    });
    expect(stats.bySource["book"]).toMatchObject({ dropped: 1, lastDay: null });
    expect(stats).toMatchObject({ graduated: 1, dropped: 1, lastDay: 7 });
  });

  it("an empty pool is low and has no last day", () => {
    const stats = poolStats([], 0);
    expect(stats).toMatchObject({ low: true, lastDay: null, reviewsLeft: 0 });
    expect(stats.perDay).toHaveLength(14);
  });
});
