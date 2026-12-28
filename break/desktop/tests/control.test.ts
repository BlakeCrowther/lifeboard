import { describe, expect, it } from "vitest";
import { commandOf, statusDoc } from "../src/control.ts";
import {
  parseSettings,
  settingsAfter,
  type BreakType,
} from "../src/settings.ts";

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
  it("reads a setting the board sends, keeping the whole value", () => {
    expect(commandOf(["--set=maxPostpones=3"])).toEqual({
      kind: "set",
      key: "maxPostpones",
      value: "3",
    });
    expect(commandOf(["--set=url=https://x.test/a?b=c"])).toEqual({
      kind: "set",
      key: "url",
      value: "https://x.test/a?b=c",
    });
    expect(commandOf(["--set=bogus=1"])).toBeNull();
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

describe("break type commands", () => {
  const base = parseSettings({});
  it("reads them from a launch's arguments", () => {
    expect(commandOf(["--now=short"])).toEqual({ kind: "now", type: "short" });
    expect(commandOf(["--add-type"])).toEqual({ kind: "add-type" });
    expect(commandOf(["--remove-type=short"])).toEqual({
      kind: "remove-type",
      id: "short",
    });
    expect(commandOf(["--type=short.skip=never"])).toEqual({
      kind: "type",
      id: "short",
      key: "skip",
      value: "never",
    });
    expect(commandOf(["--type=short.bogus=1", "--remove-type=A B"])).toBeNull();
  });
  it("adds a short break that can't be skipped or put off, then edits and removes it", () => {
    const added = settingsAfter(base, { kind: "add-type" });
    expect(added?.types.map((t) => t.id)).toEqual(["break", "short-break"]);
    expect(added?.types[1]).toMatchObject({
      breakMinutes: 0.5,
      skip: "never",
      maxPostpones: 0,
    });
    if (!added) return;
    const edited = settingsAfter(added, {
      kind: "type",
      id: "short-break",
      key: "skip",
      value: "10",
    });
    expect(edited?.types[1]?.skip).toBe(10);
    expect(
      settingsAfter(added, { kind: "remove-type", id: "short-break" })?.types,
    ).toEqual(base.types);
  });
  it("refuses bad values, unknown types and removing the last type", () => {
    const bad = (command: Parameters<typeof settingsAfter>[1]) =>
      settingsAfter(base, command);
    expect(
      bad({ kind: "type", id: "break", key: "breakMinutes", value: "-1" }),
    ).toBeNull();
    expect(
      bad({ kind: "type", id: "break", key: "workMinutes", value: "" }),
    ).toBeNull();
    expect(
      bad({ kind: "type", id: "break", key: "name", value: " " }),
    ).toBeNull();
    expect(
      bad({ kind: "type", id: "nope", key: "name", value: "X" }),
    ).toBeNull();
    expect(bad({ kind: "remove-type", id: "break" })).toBeNull();
    expect(bad({ kind: "set", key: "url", value: "javascript:x" })).toBeNull();
  });
  it("a flat setting from an older board changes the first type", () => {
    expect(
      settingsAfter(base, { kind: "set", key: "skipDelaySeconds", value: "30" })
        ?.types[0]?.skip,
    ).toBe(30);
    expect(
      settingsAfter(base, {
        kind: "set",
        key: "url",
        value: "https://x.test/a",
      })?.url,
    ).toBe("https://x.test/a");
  });
});

describe("statusDoc", () => {
  const settings = parseSettings({});
  const [type] = settings.types as [BreakType];
  const launch: [string, string] = ["/electron", "/main.cjs"];
  it("says the minutes left and the next type while working, and when a pause ends while paused", () => {
    expect(
      statusDoc(
        { kind: "work", minutesLeft: 12, next: type },
        null,
        settings,
        true,
        launch,
        1,
      ),
    ).toMatchObject({
      state: "work",
      minutesLeft: 12,
      pausedUntil: null,
      login: true,
      type: "break",
      types: settings.types,
      workMinutes: 50,
      skipDelaySeconds: 15,
    });
    expect(
      statusDoc({ kind: "paused" }, 99, settings, false, launch, 1),
    ).toMatchObject({
      state: "paused",
      minutesLeft: null,
      pausedUntil: 99,
      type: null,
    });
  });
  it("writes a stopped Break as paused with no end", () => {
    expect(
      statusDoc({ kind: "paused" }, Infinity, settings, true, launch, 1),
    ).toMatchObject({ state: "paused", pausedUntil: null });
  });
  it("writes off when Break quits", () => {
    expect(statusDoc("off", 99, settings, null, launch, 1)).toMatchObject({
      state: "off",
      pausedUntil: null,
    });
  });
});
