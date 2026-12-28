import { describe, expect, it } from "vitest";
import { breakRunning, parseBreakStatus } from "../break-status.ts";

const doc = {
  v: 1,
  state: "work",
  minutesLeft: 12,
  pausedUntil: null,
  workMinutes: 50,
  breakMinutes: 5,
  login: true,
  launch: ["/electron", "/main.cjs"],
  at: 1_000_000,
};

describe("Break's status file", () => {
  it("reads what Break writes", () => {
    expect(parseBreakStatus(JSON.stringify(doc))).toMatchObject({
      state: "work",
      minutesLeft: 12,
      login: true,
      launch: ["/electron", "/main.cjs"],
    });
  });
  it("refuses a file that isn't Break's", () => {
    expect(parseBreakStatus("{nope")).toBeNull();
    expect(
      parseBreakStatus(JSON.stringify({ ...doc, state: "gone" })),
    ).toBeNull();
    expect(
      parseBreakStatus(JSON.stringify({ ...doc, launch: ["/electron"] })),
    ).toBeNull();
  });
  it("counts Break as running only while it keeps writing", () => {
    const s = parseBreakStatus(JSON.stringify(doc));
    if (!s) throw new Error("no status");
    expect(breakRunning(s, doc.at + 60_000)).toBe(true);
    expect(breakRunning(s, doc.at + 120_000)).toBe(false);
    expect(breakRunning({ ...s, state: "off" }, doc.at)).toBe(false);
  });
});

describe("break types in the status file", () => {
  it("an older Break's flat lengths read as its one type", () => {
    const s = parseBreakStatus(JSON.stringify(doc));
    expect(s?.legacy).toBe(true);
    expect(s?.types).toMatchObject([
      { id: "break", workMinutes: 50, breakMinutes: 5 },
    ]);
  });
  it("reads the types and the one due next", () => {
    const s = parseBreakStatus(
      JSON.stringify({
        ...doc,
        type: "short",
        types: [
          { id: "break", name: "Break" },
          { id: "short", name: "Short", breakMinutes: 0.5, skip: "never" },
        ],
      }),
    );
    expect(s?.legacy).toBe(false);
    expect(s?.type).toBe("short");
    expect(s?.types[1]).toMatchObject({ breakMinutes: 0.5, skip: "never" });
  });
});
