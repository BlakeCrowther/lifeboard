import { describe, expect, it } from "vitest";
import {
  containerChanges,
  depthOf,
  firstCommittedDay,
  leavesOf,
  spaceSteps,
} from "../index.ts";

const task = (id: string, parent: string | null = null, done = false) => ({
  id,
  parent,
  done,
});

describe("task tree (SPEC.md Task tree)", () => {
  it("counts depth from the top, project › task › step", () => {
    const tasks = [task("p"), task("t", "p"), task("s", "t")];
    const byId = new Map(tasks.map((t) => [t.id, t]));
    expect(tasks.map((t) => depthOf(t, byId))).toEqual([1, 2, 3]);
  });

  it("counts only leaves: a container never reaches the ring or the game", () => {
    const tasks = [task("p"), task("t", "p"), task("s", "t"), task("x")];
    expect(leavesOf(tasks).map((t) => t.id)).toEqual(["s", "x"]);
  });

  it("closes each container whose last open child was just done, and reopens it when one is unticked", () => {
    const after = [
      task("p"),
      task("t", "p"),
      task("s1", "t", true),
      task("s2", "t", true),
      task("t2", "p", true),
    ];
    expect(containerChanges(after[3] as never, after)).toEqual([
      { id: "t", done: true },
      { id: "p", done: true },
    ]);
    const reopened = [
      task("p", null, true),
      task("t", "p", true),
      task("s1", "t", false),
    ];
    expect(containerChanges(reopened[2] as never, reopened)).toEqual([
      { id: "t", done: false },
      { id: "p", done: false },
    ]);
    const stillOpen = [task("t"), task("s1", "t", true), task("s2", "t")];
    expect(containerChanges(stillOpen[1] as never, stillOpen)).toEqual([]);
  });

  it("lets a step keep the age of the task it was broken out of", () => {
    expect(
      firstCommittedDay({
        eff: "2026-12-10",
        days: ["2026-12-10"],
        since: "2026-11-19",
      }),
    ).toBe("2026-11-19");
    expect(firstCommittedDay({ eff: "2026-12-10", since: "2026-12-12" })).toBe(
      "2026-12-10",
    );
  });
});

describe("spacing steps (SPEC.md Break into steps)", () => {
  const today = "2026-12-10";
  it("ends the day before a far deadline, one a day before that, first today", () => {
    expect(spaceSteps(3, today, { deadline: "2026-12-16", pace: 4 })).toEqual([
      "2026-12-10",
      "2026-12-12",
      "2026-12-15",
    ]);
  });

  it("stacks steps when the deadline is today or tomorrow, the last on the deadline", () => {
    expect(spaceSteps(3, today, { deadline: "2026-12-11", pace: 4 })).toEqual([
      "2026-12-10",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("puts one every two days with no deadline, and skips a day already at its pace", () => {
    expect(spaceSteps(3, today, { pace: 4 })).toEqual([
      "2026-12-10",
      "2026-12-12",
      "2026-12-14",
    ]);
    expect(
      spaceSteps(2, today, {
        pace: 4,
        load: (date) => (date === today ? 4 : 0),
      }),
    ).toEqual(["2026-12-11", "2026-12-12"]);
  });
});
