import { describe, expect, it } from "vitest";
import { afterAway, BreakTimer } from "../src/timer.ts";
import {
  parseSettings,
  type BreakSettings,
  type BreakType,
} from "../src/settings.ts";

const MIN = 60_000;
const settings = parseSettings({
  workMinutes: 50,
  breakMinutes: 5,
  postponeMinutes: 5,
  maxPostpones: 2,
  skipDelaySeconds: 15,
});
const [type] = settings.types as [BreakType];
const work = (minutesLeft: number) => ({
  kind: "work",
  minutesLeft,
  next: type,
});
const end = (reason: string, t: BreakType = type) => ({
  kind: "end",
  reason,
  type: t,
});
const timer = (s: BreakSettings = settings, now = 0) =>
  new BreakTimer(() => s, now);

/** ticks once a second from `from` to `to` (inclusive), with no idle time, and collects the effects */
function run(t: BreakTimer, from: number, to: number, idle = 0) {
  const out = [];
  for (let now = from; now <= to; now += 1000) out.push(...t.tick(now, idle));
  return out;
}

describe("afterAway", () => {
  const brk = 5 * MIN;
  it("overnight sleep does not start a break", () => {
    expect(afterAway(8 * 60 * MIN, brk, false)).toEqual({ kind: "resetWork" });
  });
  it("away exactly a break counts as a break", () => {
    expect(afterAway(brk, brk, false)).toEqual({ kind: "resetWork" });
  });
  it("short lock keeps remaining work time", () => {
    expect(afterAway(120_000, brk, false)).toEqual({
      kind: "resume",
      shiftByMs: 120_000,
    });
  });
  it("slept during overlay: break over on wake", () => {
    expect(afterAway(60 * MIN, brk, true)).toEqual({ kind: "endBreak" });
  });
  it("blip during overlay keeps it", () => {
    expect(afterAway(10_000, brk, true)).toEqual({
      kind: "resume",
      shiftByMs: 10_000,
    });
  });
});

describe("BreakTimer", () => {
  it("starts a break once the work period runs out, then ends it with done when the break runs out", () => {
    const t = timer();
    expect(
      run(t, 1000, 50 * MIN - 1000).filter((e) => e.kind === "start"),
    ).toEqual([]);
    expect(t.tick(50 * MIN, 0)[0]).toEqual({ kind: "start", type });
    expect(t.tick(50 * MIN + 1000, 0)).toEqual([
      { kind: "tick", secondsLeft: 299, skipInSeconds: 14 },
    ]);
    expect(run(t, 50 * MIN + 2000, 55 * MIN)).toContainEqual(end("done"));
    expect(t.status(55 * MIN)).toEqual(work(50));
  });

  it("unlocks Skip after skipDelaySeconds", () => {
    const t = timer();
    t.startBreak(0);
    run(t, 1000, 13_000);
    expect(t.tick(14_000, 0)).toEqual([
      { kind: "tick", secondsLeft: 286, skipInSeconds: 1 },
    ]);
    expect(t.tick(15_000, 0)).toEqual([
      { kind: "tick", secondsLeft: 285, skipInSeconds: 0 },
    ]);
  });

  it("idle for a break length resets the work timer instead of starting a break", () => {
    const t = timer();
    run(t, 1000, 40 * MIN);
    expect(t.tick(40 * MIN + 1000, 5 * 60)).toEqual([]);
    expect(t.status(40 * MIN + 1000)).toEqual(work(50));
  });

  it("postpone brings the break back after postponeMinutes and runs out after maxPostpones", () => {
    const t = timer();
    t.startBreak(0);
    expect(t.postpone(1000)).toEqual([end("postpone")]);
    expect(t.postponesLeft(type, 1000)).toBe(1);
    expect(
      run(t, 2000, 5 * MIN + 1000).filter((e) => e.kind === "start"),
    ).toHaveLength(1);
    expect(t.postpone(5 * MIN + 2000)).toEqual([end("postpone")]);
    run(t, 5 * MIN + 3000, 10 * MIN + 3000);
    expect(t.onBreak).toBe(true);
    expect(t.postpone(10 * MIN + 4000)).toEqual([]);
    expect(t.end("skip", 10 * MIN + 5000)).toEqual([end("skip")]);
    t.startBreak(10 * MIN + 6000);
    expect(t.postponesLeft(type, 10 * MIN + 6000)).toBe(2);
  });

  it("a second start or end does nothing", () => {
    const t = timer();
    expect(t.end("skip", 0)).toEqual([]);
    t.startBreak(0);
    expect(t.startBreak(1)).toEqual([]);
  });

  it("never starts a break while away, and a long lock counts as the break", () => {
    const t = timer();
    run(t, 1000, 45 * MIN);
    t.leave(45 * MIN);
    expect(
      run(t, 45 * MIN + 1000, 52 * MIN).some((e) => e.kind === "start"),
    ).toBe(false);
    t.returned(52 * MIN);
    expect(t.status(52 * MIN)).toEqual(work(50));
  });

  it("a short lock pushes the next break out by the time away", () => {
    const t = timer();
    t.leave(10 * MIN);
    t.returned(12 * MIN);
    expect(t.nextOf(type, 12 * MIN)).toBe(52 * MIN);
  });

  it("a gap between ticks (suspend with no notification) is treated as time away", () => {
    const t = timer();
    run(t, 1000, 49 * MIN);
    // laptop lid closed for an hour: the first tick after waking must not show a break
    expect(t.tick(49 * MIN + 60 * MIN, 0)).toEqual([]);
    expect(t.status(109 * MIN)).toEqual(work(50));
  });

  it("sleeping during a break ends it on wake", () => {
    const t = timer();
    t.startBreak(0);
    expect(t.tick(60 * MIN, 0)).toEqual([end("away")]);
  });

  it("pause holds the timer, then restarts a full work period", () => {
    const t = timer();
    t.pause(0, 60 * MIN);
    expect(run(t, 1000, 59 * MIN).some((e) => e.kind === "start")).toBe(false);
    expect(t.status(30 * MIN)).toEqual({ kind: "paused" });
    t.tick(60 * MIN, 0);
    expect(t.status(60 * MIN)).toEqual(work(50));
  });

  it("stop holds the timer until a reset", () => {
    const t = timer();
    t.stop();
    expect(run(t, 1000, 120 * MIN)).toEqual([]);
    expect(t.stopped).toBe(true);
    t.pause(0, 60 * MIN);
    t.startBreak(0);
    expect(t.postpone(0)).toEqual([]);
    expect(t.stopped).toBe(true);
    t.end("done", 0);
    t.reset(120 * MIN);
    expect(t.status(120 * MIN)).toEqual(work(50));
  });

  it("a new work length starts a full work period with it", () => {
    let s = settings;
    const t = new BreakTimer(() => s, 0);
    s = parseSettings({ workMinutes: 25 });
    t.tick(1000, 0);
    expect(t.status(1000)).toEqual({
      kind: "work",
      minutesLeft: 25,
      next: s.types[0],
    });
  });
});

describe("break types", () => {
  const two = parseSettings({
    types: [
      { id: "long", name: "Long", workMinutes: 60, breakMinutes: 10, skip: 15 },
      {
        id: "short",
        name: "Short",
        workMinutes: 20,
        breakMinutes: 0.5,
        skip: "never",
        maxPostpones: 0,
      },
    ],
  });
  const [long, short] = two.types as [BreakType, BreakType];

  const starts = (t: BreakTimer, from: number, to: number) =>
    run(t, from, to).filter((e) => e.kind === "start");

  it("each type counts down on its own; status names the one due first", () => {
    const t = timer(two);
    expect(t.status(0)).toEqual({ kind: "work", minutesLeft: 20, next: short });
    expect(starts(t, 1000, 20 * MIN)).toEqual([{ kind: "start", type: short }]);
    run(t, 20 * MIN + 1000, 20 * MIN + 30_000);
    expect(t.onBreak).toBe(false);
    expect(t.nextOf(short, 0)).toBe(40 * MIN + 30_000);
    expect(t.nextOf(long, 0)).toBe(60 * MIN);
  });

  it("when two come due together the longer wins and resets the shorter", () => {
    const same = parseSettings({
      types: two.types.map((x) => ({ ...x, workMinutes: 20 })),
    });
    const [l20, s20] = same.types as [BreakType, BreakType];
    const both = timer(same);
    expect(starts(both, 1000, 20 * MIN)).toMatchObject([
      { kind: "start", type: { id: "long" } },
    ]);
    both.end("done", 21 * MIN);
    expect(both.nextOf(s20, 0)).toBe(41 * MIN);
    expect(both.nextOf(l20, 0)).toBe(41 * MIN);
  });

  it("a short break never resets a longer one", () => {
    const t = timer(two);
    run(t, 1000, 20 * MIN + 31_000);
    expect(t.nextOf(long, 0)).toBe(60 * MIN);
  });

  it("a type that is never skipped has no Skip, and skip from the bar or the page does nothing", () => {
    const t = timer(two);
    expect(t.startBreak(0, "short")[1]).toEqual({
      kind: "tick",
      secondsLeft: 30,
      skipInSeconds: null,
    });
    expect(t.skip("skip", 20_000)).toEqual([]);
    expect(t.skip("done-page", 20_000)).toEqual([]);
    expect(t.postpone(20_000)).toEqual([]);
    expect(t.onBreak).toBe(true);
    // the escape shortcut is the one way out
    expect(t.end("escape", 20_000)).toEqual([end("escape", short)]);
  });

  it("skip waits for its delay on a type that allows it", () => {
    const t = timer(two);
    t.startBreak(0, "long");
    expect(t.skip("skip", 10_000)).toEqual([]);
    expect(t.skip("skip", 15_000)).toEqual([end("skip", long)]);
  });

  it("idle for a short break's length resets only the short countdown", () => {
    const t = timer(two);
    run(t, 1000, 10 * MIN);
    t.tick(10 * MIN + 1000, 30);
    expect(t.nextOf(short, 0)).toBe(30 * MIN + 1000);
    expect(t.nextOf(long, 0)).toBe(60 * MIN);
  });

  it("a postponed break holds back the types due before it returns", () => {
    const t = timer(
      parseSettings({
        types: [{ ...long, maxPostpones: 1, workMinutes: 19 }, short],
      }),
    );
    expect(starts(t, 1000, 19 * MIN)).toMatchObject([{ type: { id: "long" } }]);
    t.postpone(19 * MIN);
    expect(t.nextOf(short, 0)).toBe(24 * MIN);
    expect(starts(t, 19 * MIN + 1000, 24 * MIN)).toMatchObject([
      { type: { id: "long" } },
    ]);
  });

  it("away for hours during a short break counts as every break, the longer ones too", () => {
    const t = timer(two);
    run(t, 1000, 20 * MIN);
    expect(t.onBreak).toBe(true);
    t.leave(20 * MIN + 1000);
    expect(t.returned(140 * MIN)).toEqual([end("away", short)]);
    expect(t.nextOf(long, 0)).toBe(200 * MIN);
  });

  it("Break now starts the first type, or the one asked for", () => {
    expect(timer(two).startBreak(0)[0]).toEqual({ kind: "start", type: long });
    expect(timer(two).startBreak(0, "short")[0]).toEqual({
      kind: "start",
      type: short,
    });
  });

  it("a type added later starts a full work period; a removed one is dropped", () => {
    let s = parseSettings({ types: [long] });
    const t = new BreakTimer(() => s, 0);
    s = two;
    t.tick(5 * MIN, 0);
    expect(t.nextOf(short, 5 * MIN)).toBe(25 * MIN);
    s = parseSettings({ types: [short] });
    expect(t.status(6 * MIN)).toMatchObject({ next: { id: "short" } });
  });
});
