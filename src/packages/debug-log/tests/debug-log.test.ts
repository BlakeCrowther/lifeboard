import { describe, expect, it } from "vitest";
import {
  KEEP,
  MESSAGE_MAX,
  PER_LOAD,
  createDebugLog,
  privateTexts,
  problemFromConsole,
  scrub,
  stackFrames,
  valueText,
  type DebugLogEntry,
} from "../index.ts";

const board = [
  {
    title: "Call Dr. Rivera about the knee",
    notes: "ask about physio",
    status: "open",
    due_date: "2026-12-27",
    category: "Health",
  },
  { name: "Run", kind: "habit" },
  { value: { garden: { needs: [{ plot: { name: "Stretch daily" } }] } } },
];

describe("scrub", () => {
  const own = privateTexts(board);

  it("takes out every text the board holds, quoted or not", () => {
    const line = scrub(
      "TypeError: cannot save Call Dr. Rivera about the knee (Health): bad due_date",
      own,
    );
    expect(line).not.toContain("Rivera");
    expect(line).not.toContain("Health");
    expect(line).toContain("TypeError: cannot save <text>");
    expect(line).toContain("bad due_date");
  });

  it("leaves the board's codes alone, so the error still reads", () => {
    expect(own.has("open")).toBe(false);
    expect(own.has("2026-12-27")).toBe(false);
    expect(own.has("habit")).toBe(false);
    expect(scrub("failed to open the db: unavailable", own)).toBe(
      "failed to open the db: unavailable",
    );
  });

  it("takes out quoted runs, links, emails and long numbers it doesn't know", () => {
    const line = scrub(
      `Unexpected token in "my secret plan" at https://example.com/a?b=c for sam@example.com, card 4111111111111111, it's 'private words'`,
    );
    expect(line).toBe(
      `Unexpected token in "<text>" at <url> for <email>, card <n>, it's '<text>'`,
    );
  });

  it("takes a link or email out whole, even with a stored word inside", () => {
    expect(
      scrub(
        "see https://x.test/Health/abc?q=secret or sam.health@corp.test",
        own,
      ),
    ).toBe("see <url> or <email>");
  });

  it("finds texts however deep a doc keeps them", () => {
    expect(own.has("Stretch daily")).toBe(true);
  });

  it("keeps a line short", () => {
    expect(scrub("x ".repeat(400)).length).toBeLessThanOrEqual(MESSAGE_MAX);
  });
});

describe("stackFrames", () => {
  it("reads V8 and WebKit stacks down to file:line:col", () => {
    expect(
      stackFrames(
        "TypeError: x\n    at saveTask (https://claude.ai/artifacts/abc/dist/app.js:12:34)\n    at https://claude.ai/dist/chunks/garden.js?v=2:5:6",
      ),
    ).toEqual(["saveTask app.js:12:34", "garden.js:5:6"]);
    expect(stackFrames("render@https://x.test/dist/app.js:9:1")).toEqual([
      "render app.js:9:1",
    ]);
    expect(stackFrames(undefined)).toEqual([]);
  });
});

describe("valueText", () => {
  it("keeps a logged object's shape and none of its strings", () => {
    expect(
      valueText({
        "01JX": "missing title",
        n: 2,
        deep: [{ note: "a long note" }],
      }),
    ).toBe('{"01JX":"<text>","n":2,"deep":[{"note":"<text>"}]}');
  });
});

describe("problemFromConsole", () => {
  it("reads the board's own [area] warnings and ignores everyone else's", () => {
    const err = new Error("boom");
    expect(problemFromConsole(["[game] derive", err])).toEqual({
      area: "game",
      parts: ["derive", err],
    });
    expect(problemFromConsole(["THREE.WebGLRenderer: Context Lost."])).toBe(
      null,
    );
    expect(problemFromConsole([{ not: "a tag" }])).toBe(null);
  });
});

describe("createDebugLog", () => {
  const setup = (write?: (e: DebugLogEntry) => Promise<unknown>) => {
    const stored: (DebugLogEntry & { id: string })[] = [];
    let t = 1000;
    const log = createDebugLog({
      write:
        write ??
        ((e) => {
          stored.push({ ...e, id: `d${String(stored.length)}` });
          return Promise.resolve();
        }),
      list: () => Promise.resolve(stored.map(({ id, at }) => ({ id, at }))),
      remove: (id) => {
        stored.splice(
          stored.findIndex((e) => e.id === id),
          1,
        );
        return Promise.resolve();
      },
      docs: () => Promise.resolve(board),
      view: () => "today",
      session: "s1",
      now: () => t++,
    });
    return { log, stored };
  };

  it("stores a problem with its code, the last action names and the view, without the owner's words", async () => {
    const { log, stored } = setup();
    log.action("toggle");
    log.action("sheet");
    log.action("not a name!");
    const err = Object.assign(new Error("Run did not save"), {
      code: "quota_exceeded",
    });
    await log.record({ area: "lifeboard", parts: ["write failed", err] });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      session: "s1",
      area: "lifeboard",
      message: "write failed Error: <text> did not save",
      code: "quota_exceeded",
      actions: ["toggle", "sheet"],
      view: "today",
    });
  });

  it("stores the same problem once a load, and at most PER_LOAD", async () => {
    const { log, stored } = setup();
    await log.record({ area: "game", parts: ["derive"] });
    await log.record({ area: "game", parts: ["derive"] });
    expect(stored).toHaveLength(1);
    for (let i = 0; i < PER_LOAD + 5; i++)
      await log.record({ area: "game", parts: [`step ${String(i)}`] });
    expect(stored).toHaveLength(PER_LOAD);
  });

  it("keeps only the newest KEEP entries after its first write", async () => {
    const { log, stored } = setup();
    for (let i = 0; i < KEEP + 10; i++)
      stored.push({
        id: `old${String(i)}`,
        at: i,
      } as DebugLogEntry & { id: string });
    await log.record({ area: "page", parts: ["boom"] });
    expect(stored).toHaveLength(KEEP);
    expect(stored.some((e) => e.area === "page")).toBe(true);
    expect(stored.some((e) => e.id === "old0")).toBe(false);
  });

  it("never rejects when the db refuses", async () => {
    const { log } = setup(() => Promise.reject(new Error("offline")));
    await expect(
      log.record({ area: "page", parts: ["boom"] }),
    ).resolves.toBeUndefined();
  });
});
