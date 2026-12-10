import { describe, expect, it } from "vitest";
import { commandOf, statusDoc } from "../src/control.ts";

describe("commandOf", () => {
  it("reads the board's commands from a launch's arguments", () => {
    expect(commandOf(["electron", "main.cjs", "--now"])).toEqual({
      kind: "now",
    });
    expect(commandOf(["--pause=60"])).toEqual({ kind: "pause", minutes: 60 });
    expect(commandOf(["--resume"])).toEqual({ kind: "resume" });
    expect(commandOf(["--login=off"])).toEqual({ kind: "login", on: false });
    expect(commandOf(["--login=on"])).toEqual({ kind: "login", on: true });
  });
  it("caps a pause at a day and ignores anything else", () => {
    expect(commandOf(["--pause=9999"])).toEqual({
      kind: "pause",
      minutes: 1440,
    });
    expect(
      commandOf(["--pause=0", "--pause=x", "--login=maybe", "main.cjs"]),
    ).toBeNull();
  });
});

describe("statusDoc", () => {
  const lengths = { workMinutes: 50, breakMinutes: 5 };
  const launch: [string, string] = ["/electron", "/main.cjs"];
  it("says the minutes left while working and when a pause ends while paused", () => {
    expect(
      statusDoc(
        { kind: "work", minutesLeft: 12 },
        null,
        lengths,
        true,
        launch,
        1,
      ),
    ).toMatchObject({
      state: "work",
      minutesLeft: 12,
      pausedUntil: null,
      login: true,
    });
    expect(
      statusDoc({ kind: "paused" }, 99, lengths, false, launch, 1),
    ).toMatchObject({
      state: "paused",
      minutesLeft: null,
      pausedUntil: 99,
    });
  });
  it("writes off when Break quits", () => {
    expect(statusDoc("off", 99, lengths, null, launch, 1)).toMatchObject({
      state: "off",
      pausedUntil: null,
    });
  });
});
