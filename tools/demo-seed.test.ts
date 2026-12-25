import { cpSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { validate } from "../src/packages/db/schema.ts";
import { inPublicTemplate } from "./check-public-board.ts";
import {
  BATCH_SIZE,
  batches,
  buildDocs,
  DEMO_SKIPS,
  demoGaps,
  invalidDocs,
  isRealDate,
  loadSeed,
  pageCheckIds,
  reconcile,
  todayIn,
  zonedInstant,
} from "./demo-seed.ts";

/* the seed as this checkout builds it: a board copy's demo/seed.local.json merged in */
const { seed, skips } = loadSeed();

describe("demo seed", () => {
  const ops = buildDocs(seed, "2026-11-25");

  it("makes only documents the db schemas accept", () => {
    expect(invalidDocs(ops)).toEqual([]);
  });

  /* every checkout: each collection and checks doc has demo data or a written reason (a copy's in seed.local.json) */
  it("every collection and checks doc has demo data, or a reason to skip it", () => {
    expect(
      demoGaps(ops, skips),
      "run demo-board to decide: add made-up rows (demo/seed.json in the template, demo/seed.local.json in a board copy), or a reason to skip it",
    ).toEqual({ collections: [], checks: [] });
  });

  it.runIf(inPublicTemplate())(
    "template: no seed.local.json, so every skip is in DEMO_SKIPS",
    () => {
      expect(
        existsSync(new URL("../demo/seed.local.json", import.meta.url)),
        "demo/seed.local.json belongs to a board copy, never the template",
      ).toBe(false);
    },
  );

  it("DEMO_SKIPS names nothing the seed already covers", () => {
    const seeded = new Set(ops.map((o) => `${o.collection}/${o.doc_id}`)),
      collections = new Set(ops.map((o) => o.collection));
    expect(
      Object.keys(DEMO_SKIPS.collections).filter((c) => collections.has(c)),
    ).toEqual([]);
    expect(
      Object.keys(DEMO_SKIPS.checks).filter((id) => seeded.has(`checks/${id}`)),
    ).toEqual([]);
  });

  it("finds the checks docs the page reads", () => {
    expect([...pageCheckIds()]).toEqual(
      expect.arrayContaining(["profile", "ui_prefs", "riddles", "fin-1"]),
    );
    expect([...pageCheckIds()]).not.toContain("fin-2");
    expect([...pageCheckIds()]).toEqual(expect.arrayContaining(["appt-1"]));
  });

  it("names a gap until it is seeded or skipped", () => {
    const tasksOnly = ops.filter((o) => o.collection === "tasks");
    const gaps = demoGaps(tasksOnly, DEMO_SKIPS, ["ui_prefs"]);
    expect(gaps.collections).toContain("habits");
    expect(gaps.collections).not.toContain("day_results");
    expect(gaps.checks).toEqual(["ui_prefs"]);
    expect(
      demoGaps(
        tasksOnly,
        { collections: {}, checks: { ui_prefs: "kept off this demo" } },
        ["ui_prefs"],
      ).checks,
    ).toEqual([]);
  });

  it("merges a board copy's seed.local.json over the seed, with its own skips", () => {
    const dir = mkdtempSync(join(tmpdir(), "demo-seed-"));
    cpSync(
      new URL("../demo/seed.json", import.meta.url),
      join(dir, "seed.json"),
    );
    writeFileSync(
      join(dir, "seed.local.json"),
      JSON.stringify({
        profile: { name: "Robin" },
        habits: [
          {
            id: "habit-swim",
            name: "Swim",
            target_per_week: 2,
            sessionDays: [-1],
          },
        ],
        history: [2, 2],
        collections: {
          logs: [
            {
              id: "log-swim",
              kind: "swim",
              date: { day: -1 },
              created_at: { at: -1 },
            },
          ],
        },
        skip: { collections: { time_budgets: "kept off this demo" } },
      }),
    );
    const { seed: merged, skips } = loadSeed(pathToFileURL(dir + "/"));
    expect(merged.profile).toMatchObject({ name: "Robin", demo: true });
    expect(merged.habits.map((h) => h.id)).toEqual([
      ...seed.habits.map((h) => h.id),
      "habit-swim",
    ]);
    expect(merged.history).toEqual([2, 2]);
    const row = buildDocs(merged, "2026-11-25").find(
      (o) => o.doc_id === "log-swim",
    );
    expect(row?.data).toEqual({
      kind: "swim",
      date: "2026-11-24",
      created_at: Date.parse("2026-11-24T12:00:00Z"),
    });
    expect(validate("logs", row?.data ?? {})).toBeFalsy();
    expect(skips.collections).toMatchObject({
      time_budgets: "kept off this demo",
      day_results: DEMO_SKIPS.collections.day_results,
    });
  });

  it("seeds made-up memory notes for the Memory view", () => {
    expect(
      ops.filter((o) => o.collection === "memory_notes").length,
    ).toBeGreaterThan(0);
  });

  it("is marked as a demo and resolves offsets against today", () => {
    expect(
      ops.find((o) => o.collection === "checks")?.data["value"],
    ).toMatchObject({ demo: true });
    expect(
      ops.find((o) => o.doc_id === "task-groceries")?.data["due_date"],
    ).toBe("2026-11-25");
    expect(ops.find((o) => o.doc_id === "task-filter")?.data["due_date"]).toBe(
      "2026-11-24",
    );
    expect(
      ops.find((o) => o.doc_id === "task-trail")?.data["due_date"],
    ).toBeNull();
  });

  it("has unique doc ids per collection and batches within the size limit", () => {
    expect(new Set(ops.map((o) => `${o.collection}/${o.doc_id}`)).size).toBe(
      ops.length,
    );
    expect(batches(ops).every((b) => b.length <= BATCH_SIZE)).toBe(true);
  });

  it("flags a doc the schemas reject", () => {
    expect(
      invalidDocs([
        {
          op: "set",
          collection: "tasks",
          doc_id: "x",
          data: { status: "open" },
        },
      ]),
    ).toHaveLength(1);
  });

  it("seeds checks/starter so the page adds no starter tasks", () => {
    expect(
      ops.some((o) => o.collection === "checks" && o.doc_id === "starter"),
    ).toBe(true);
  });

  it("names sessions by offset so a reseed on another day replaces them", () => {
    const ids = (today: string): string[] =>
      buildDocs(seed, today)
        .filter((o) => o.collection === "habit_sessions")
        .map((o) => o.doc_id);
    expect(ids("2026-11-25")).toEqual(ids("2026-12-03"));
  });

  it("reseeds an existing board: if_version on existing docs, pinned deletes for the rest", () => {
    const existing = new Map([
      [
        "tasks",
        new Map([
          ["task-walk", 4],
          ["starter-1", 2],
          ["starter-7", 9],
        ]),
      ],
      ["checks", new Map([["profile", 3]])],
      ["day_results", new Map([["2026-11-20", 1]])],
    ]);
    const out = reconcile(ops, existing);
    expect(out.find((o) => o.doc_id === "task-walk")).toMatchObject({
      op: "set",
      if_version: 4,
    });
    expect(out.find((o) => o.doc_id === "task-dentist")).not.toHaveProperty(
      "if_version",
    );
    expect(out.filter((o) => o.op === "delete")).toEqual([
      { op: "delete", collection: "tasks", doc_id: "starter-1", if_version: 2 },
      { op: "delete", collection: "tasks", doc_id: "starter-7", if_version: 9 },
    ]);
  });
});

describe("demo seed dates", () => {
  it("rejects dates that are not real", () => {
    expect(isRealDate("2026-02-28")).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "26-11-25", "today"])
      expect(isRealDate(bad)).toBe(false);
  });

  it("takes today in the given time zone, not UTC", () => {
    const instant = new Date("2026-11-25T02:00:00Z");
    expect(todayIn("America/New_York", instant)).toBe("2026-11-24");
    expect(todayIn("UTC", instant)).toBe("2026-11-25");
  });
});

describe("demo calendar", () => {
  it("places a wall-clock time in the profile's zone, across daylight saving", () => {
    expect(zonedInstant("2026-12-11", "09:30", "America/New_York")).toBe(
      "2026-12-11T14:30:00.000Z",
    );
    expect(zonedInstant("2026-07-01", "09:30", "America/New_York")).toBe(
      "2026-07-01T13:30:00.000Z",
    );
  });
  it("saves the seed's events as a calendar snapshot", () => {
    const cal = buildDocs(seed, "2026-12-11").find(
      (o) => o.collection === "snapshots" && o.doc_id === "calendar",
    );
    const events = cal?.data["events"] as { all_day?: boolean }[] | undefined;
    expect(events?.length).toBeGreaterThan(3);
    expect(events?.some((e) => e.all_day)).toBe(true);
  });
});
