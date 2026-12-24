import { describe, expect, it } from "vitest";
import {
  RIDDLE_MAX_CHARS,
  ruleError,
  validate,
  validateCheckValue,
} from "../schema.ts";

const task = { title: "Pay rent", status: "open", due_date: "2026-12-01" };

describe("validate: tasks with a recurrence rule", () => {
  it("accepts a monthly weekday rule, numbers stored as strings, and extra fields old docs carry", () => {
    expect(
      validate("tasks", {
        ...task,
        recurrence_rule: {
          kind: "monthly_weekday",
          ordinal: "-1",
          weekday: 5,
          basis: "schedule",
        },
        icon_key: "receipt",
        legacy_flag: 1,
      }),
    ).toBeNull();
  });

  it("accepts null in any optional field", () => {
    expect(
      validate("tasks", {
        ...task,
        recurrence_rule: null,
        deadline_date: null,
        committed_days: null,
      }),
    ).toBeNull();
  });

  it("names the missing rule field for the rule kind", () => {
    expect(
      validate("tasks", {
        ...task,
        recurrence_rule: { kind: "yearly_weekday", month: 2, weekday: 1 },
      }),
    ).toBe("recurrence yearly_weekday needs a valid ordinal");
  });

  it("rejects an unknown rule kind, an out-of-range interval and a bad basis", () => {
    expect(
      validate("tasks", { ...task, recurrence_rule: { kind: "fortnightly" } }),
    ).toBe("unknown recurrence kind");
    expect(
      validate("tasks", {
        ...task,
        recurrence_rule: { kind: "interval", every: 1000, unit: "day" },
      }),
    ).toBe("recurrence interval needs a valid every");
    expect(
      validate("tasks", {
        ...task,
        recurrence_rule: { kind: "monthly_last_day", basis: "whenever" },
      }),
    ).toBe("bad basis");
    expect(ruleError([])).toBe("recurrence_rule is not an object");
  });

  it("reports a missing required field, then the first bad field in schema order", () => {
    expect(validate("tasks", { status: "open" })).toBe("missing title");
    expect(
      validate("tasks", { ...task, status: "closed", due_date: "12/01/2026" }),
    ).toBe("bad due_date");
    expect(
      validate("tasks", { ...task, committed_days: ["2026-11-20", "today"] }),
    ).toBe("bad committed_days");
  });
});

describe("validate: habit_sessions", () => {
  it("accepts a late session carrying an exception (not checked by the schema)", () => {
    expect(
      validate("habit_sessions", {
        habit_id: "run",
        date: "2026-11-16",
        created_at: 1763900000000,
        exception: {
          reason: "Logged late after a trip without signal",
          evidence: "strava",
        },
      }),
    ).toBeNull();
  });

  it("rejects a session without a date or with a non-number created_at", () => {
    expect(validate("habit_sessions", { habit_id: "run" })).toBe(
      "missing date",
    );
    expect(
      validate("habit_sessions", {
        habit_id: "run",
        date: "2026-11-16",
        created_at: "1763900000000",
      }),
    ).toBe("bad created_at");
  });
});

describe("validate: countdowns", () => {
  it("accepts a glance countdown and any free-text kind", () => {
    expect(
      validate("countdowns", {
        kind: "glance",
        title: "Half marathon",
        date: "2027-03-14",
      }),
    ).toBeNull();
    expect(
      validate("countdowns", {
        kind: "family-wedding",
        title: "Wedding",
        date: "2027-06-05",
        match: ["wedding"],
        gift: "registry",
      }),
    ).toBeNull();
  });

  it("rejects a countdown without a title or with a non-array match", () => {
    expect(validate("countdowns", { kind: "trip", date: "2027-01-01" })).toBe(
      "missing title",
    );
    expect(
      validate("countdowns", {
        kind: "trip",
        title: "Trip",
        date: "2027-01-01",
        match: "trip",
      }),
    ).toBe("bad match");
  });
});

describe("validate: game_state", () => {
  it("accepts a start day", () => {
    expect(
      validate("game_state", {
        started: "2026-11-02",
        created_at: 1762000000000,
      }),
    ).toBeNull();
  });

  it("rejects a missing or malformed start day", () => {
    expect(validate("game_state", {})).toBe("missing started");
    expect(validate("game_state", { started: "2026-11-2" })).toBe(
      "bad started",
    );
  });
});

describe("validate: residents", () => {
  it("accepts a resident with and without names, and rejects one without a source", () => {
    const resident = {
      species: "reef-goby",
      biome: 0,
      arrived: "2026-11-02",
      source: "arrival:2026-11-02",
      rarity: "common",
      created_at: 1762000000000,
    };
    expect(validate("residents", resident)).toBeNull();
    expect(
      validate("residents", {
        ...resident,
        names: [{ name: "Pip", at: 1762000000000 }],
        left_seen: "2026-11-09",
      }),
    ).toBeNull();
    expect(validate("residents", { ...resident, source: undefined })).toBe(
      "missing source",
    );
  });

  it("accepts a note written on its card, and rejects a note that is not text", () => {
    const resident = {
      species: "reef-goby",
      biome: 0,
      arrived: "2026-11-02",
      source: "egg:2026-11-02",
    };
    expect(
      validate("residents", {
        ...resident,
        note: "Hides under the conch at dusk",
      }),
    ).toBeNull();
    expect(validate("residents", { ...resident, note: null })).toBeNull();
    expect(validate("residents", { ...resident, note: ["Hides"] })).toBe(
      "bad note",
    );
  });
});

describe("validateCheckValue: checks/riddles", () => {
  const riddle = {
    biome: 0,
    phase: 2,
    text: "Something tall waits where the light thins.",
    written_at: 1764633780000,
  };

  it("accepts a list of riddles, and leaves checks without a fixed shape alone", () => {
    expect(
      validateCheckValue("riddles", [
        riddle,
        { ...riddle, biome: 1, phase: 0 },
      ]),
    ).toBeNull();
    expect(validateCheckValue("riddles", [])).toBeNull();
    expect(validateCheckValue("profile", { anything: true })).toBeNull();
  });

  it("rejects a riddle with no text, too long a text, a bad target or no time, naming the field", () => {
    expect(validateCheckValue("riddles", [{ ...riddle, text: "  " }])).toMatch(
      /^bad riddles\.0\.text/,
    );
    expect(
      validateCheckValue("riddles", [
        { ...riddle, text: "x".repeat(RIDDLE_MAX_CHARS + 1) },
      ]),
    ).toMatch(/^bad riddles\.0\.text/);
    expect(
      validateCheckValue("riddles", [riddle, { ...riddle, phase: -1 }]),
    ).toMatch(/^bad riddles\.1\.phase/);
    expect(validateCheckValue("riddles", [{ ...riddle, biome: 0.5 }])).toMatch(
      /^bad riddles\.0\.biome/,
    );
    expect(
      validateCheckValue("riddles", [{ ...riddle, written_at: undefined }]),
    ).toMatch(/^bad riddles\.0\.written_at/);
    expect(validateCheckValue("riddles", riddle)).toMatch(/^bad riddles/);
  });
});

describe("validateCheckValue: checks/connections", () => {
  const mail = {
    kind: "mail",
    name: "Work mail",
    status: "active",
    added_by: "setup",
    added_at: 1796785719159,
  };

  it("accepts active, proposed and switched-off connections of any known kind", () => {
    expect(
      validateCheckValue("connections", [
        mail,
        { ...mail, kind: "calendar", status: "proposed", added_by: "check-in" },
        { ...mail, kind: "messages", status: "off", added_by: "owner" },
      ]),
    ).toBeNull();
  });

  it("rejects an unknown kind, a blank or overlong name and a missing status, naming the field", () => {
    expect(
      validateCheckValue("connections", [{ ...mail, kind: "inbox" }]),
    ).toMatch(/^bad connections\.0\.kind/);
    expect(validateCheckValue("connections", [{ ...mail, name: " " }])).toMatch(
      /^bad connections\.0\.name/,
    );
    expect(
      validateCheckValue("connections", [
        mail,
        { ...mail, name: "x".repeat(61) },
      ]),
    ).toMatch(/^bad connections\.1\.name/);
    expect(
      validateCheckValue("connections", [{ ...mail, status: undefined }]),
    ).toMatch(/^bad connections\.0\.status/);
  });
});

describe("validate: lessons and the edges", () => {
  it("needs an answer on a recall rung only", () => {
    const base = {
      source_id: "s1",
      level: 0,
      due: "2026-11-21",
      state: "active",
    };
    expect(
      validate("lessons", {
        ...base,
        rungs: [
          { format: "tap", prompt: "Which?" },
          { format: "recall", prompt: "Say it", answer: "it" },
        ],
      }),
    ).toBeNull();
    expect(
      validate("lessons", {
        ...base,
        rungs: [{ format: "recall", prompt: "Say it" }],
      }),
    ).toBe("bad rungs");
  });

  it("takes an optional chapter, as text", () => {
    const lesson = {
      source_id: "s1",
      level: 0,
      due: "2026-11-21",
      state: "dropped",
      rungs: [{ format: "tap", prompt: "An idea" }],
    };
    expect(validate("lessons", { ...lesson, chapter: "Chapter 2" })).toBeNull();
    expect(validate("lessons", { ...lesson, chapter: 2 })).toBe("bad chapter");
  });

  it("rejects unknown collections, non-objects and non-finite numbers", () => {
    expect(validate("wishes", {})).toBe("unknown collection");
    expect(validate("tasks", [task])).toBe("not an object");
    expect(validate("habits", { name: "Run", target_per_week: Infinity })).toBe(
      "bad target_per_week",
    );
  });
});
