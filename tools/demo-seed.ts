// Turns demo/seed.json (dates as day offsets from "today") into ArtifactData batch files for the demo board.
//   node tools/demo-seed.ts [--today YYYY-MM-DD] [--out <file>] [--existing <dir>]
//   node tools/demo-seed.ts [--today YYYY-MM-DD] --mock <file>   (pnpm demo:mock: mockdata.js for the local preview)
//   node tools/demo-seed.ts --collections   (the seeded collections, one per line: the ones to dump for --existing)
//   node tools/demo-seed.ts --gaps          (collections and checks docs with no demo data and no reason to skip them)
// A board's own copy may add demo/seed.local.json (never in the public template): the same shape, merged over seed.json
// (arrays appended, objects merged, `history` replaced), plus `skip: { collections, checks }` for the copy's own features
// it keeps off its demo, each with a reason. The demo-board skill fills it.
// Writes `<out>-1.json`, `<out>-2.json`, ...: each a JSON array of at most BATCH_SIZE `{op, collection, doc_id, ...}` entries
// (default <out>: demo-batch under the OS temp dir). Every doc is checked against the db schemas first; any invalid doc
// prints why and exits 1 with no files written. --today defaults to today in the seed profile's time zone.
// Reseeding: ArtifactData `batch` refuses a `set` on an existing doc without `if_version`. --existing is a dump of the
// board's seeded collections (ArtifactData `list` with `out_dir`: <dir>/<collection>/<doc_id>.json, each with `version`);
// existing docs then get `if_version`, and docs in a seeded collection that the seed lacks (the page's starter tasks,
// old sessions) get a pinned `delete`.
// --mock writes the same docs as `window.MOCK = {collection: {doc_id: doc}}`, the fake db's seed (src/fake-db-page.ts),
// instead of batch files. mockdata.js is gitignored.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { weekStartOf } from "../src/packages/dates/index.ts";
import { fileURLToPath } from "node:url";
import {
  CHECK_VALUE_SCHEMAS,
  COLLECTION_SCHEMAS,
  validate,
} from "../src/packages/db/schema.ts";

export const BATCH_SIZE = 50;

export interface SetOp {
  op: "set";
  collection: string;
  doc_id: string;
  data: Record<string, unknown>;
  if_version?: number;
}
export interface DeleteOp {
  op: "delete";
  collection: string;
  doc_id: string;
  if_version: number;
}
export type Op = SetOp | DeleteOp;
/** collection -> doc id -> version, as read from an ArtifactData dump. */
export type Existing = ReadonlyMap<string, ReadonlyMap<string, number>>;

export interface Seed {
  profile: Record<string, unknown>;
  tasks: {
    id: string;
    title: string;
    category: string;
    due: number | null;
    done?: boolean;
    /** day offset it was finished; default yesterday */
    doneOn?: number;
    /** day offsets it was committed to before (each move after the first is a push) */
    committed?: number[];
    /** the task it is a step of (SPEC.md Task tree) */
    parent?: string;
    deadline?: number;
    minutes?: number;
    repeat?: Record<string, unknown>;
  }[];
  /** tasks finished on each past day, oldest first, ending yesterday: gives the board a pace (SPEC.md Ring %) */
  history?: number[];
  habits: { id: string; sessionDays: number[]; [field: string]: unknown }[];
  goals: { id: string; year: number; [field: string]: unknown }[];
  listItems: { id: string; [field: string]: unknown }[];
  countdowns: { id: string; date: number; [field: string]: unknown }[];
  groceries?: { id: string; [field: string]: unknown }[];
  /** buy_list_items; `added` is a day offset */
  wishItems?: { id: string; added: number; [field: string]: unknown }[];
  recipes?: { id: string; [field: string]: unknown }[];
  giftIdeas?: { id: string; [field: string]: unknown }[];
  /** memory_notes for Grow > Memory: made-up notes about the demo owner, never real memory; `agoHours` sets synced_at */
  memoryNotes?: { id: string; agoHours: number; [field: string]: unknown }[];
  memorySuggestions?: { id: string; [field: string]: unknown }[];
  /** calendar events for Plan and Up next; `day` is a day offset, `start`/`end` are HH:MM in the profile's zone, and
      `days` makes an all-day event (that many days long) */
  events?: {
    id: string;
    title: string;
    day: number;
    start?: string;
    end?: string;
    days?: number;
    calendar: string;
    color: string;
    location?: string;
  }[];
  /** the game's start (game_state/game and the first egg day, game_state/eggs), a day offset */
  game?: { started: number };
  /** residents from before eggs (source arrival:<day>), so a reseed never loses them with an unhatched egg; `arrived`
      and each name's `day` (when it was given) are day offsets */
  residents?: {
    id: string;
    arrived: number;
    names?: { name: string; day: number }[];
    [field: string]: unknown;
  }[];
  /** logs, `day` a day offset: lesson days keep the creatures out of hiding; a break skip shows its cost */
  logs?: { kind: string; label: string; day: number }[];
  /** checks/riddles; written_at is stamped a day ago */
  riddles?: { biome: number; phase: number; text: string }[];
  /** checks/connections; added_at is stamped 30 days ago */
  connections?: Record<string, unknown>[];
  /** other checks docs by id: each becomes { value } */
  checks?: Record<string, unknown>;
  /** weekly checklist steps ticked this week (checks/<key> with `week`, this week's Monday) */
  weekChecks?: string[];
  /** rows for any other collection, written as given (a board copy's own collections go here): a field whose value is
      { "day": n } becomes that day's date, { "at": n } that day's noon in ms (n a day offset) */
  collections?: Record<string, { id: string; [field: string]: unknown }[]>;
  /** sources, `added` (a day offset) sets created_at */
  sources?: { id: string; added: number; [field: string]: unknown }[];
  /** lessons, `due` a day offset */
  lessons?: { id: string; due: number; [field: string]: unknown }[];
  /** lesson_answers, `day` a day offset */
  lessonAnswers?: { id: string; day: number; [field: string]: unknown }[];
}

/** Things a demo leaves out, each with why: collection or checks doc id -> reason. */
export interface Skips {
  collections: Readonly<Record<string, string>>;
  checks: Readonly<Record<string, string>>;
}

/** Collections and checks docs the demo leaves out on purpose, and why. pnpm verify (tools/demo-seed.test.ts) fails when
    a collection or a checks doc the page reads is neither seeded nor listed here: a new feature ships its demo data. */
export const DEMO_SKIPS = {
  collections: {
    day_results:
      "the page freezes each past day itself on load, from the seeded tasks",
    debug_log:
      "the page's own log of problems it hit; a demo board on made-up data has none to show, and no screen reads it",
    fun_facts:
      "the morning-briefing skill's log of fun facts already told; no screen reads it, so a demo has nothing to show",
    keepsakes:
      "titles for a finished diorama or bloomed plant; two weeks of demo history finish neither",
    visitors_met:
      "weekly visitors from before eggs: the page turns any it finds into residents",
  },
  checks: {
    game_status:
      "the page writes it from the derived game on every load (the daily routine's queue and the nudge)",
    home_build:
      "a link to one of the owner's own artifacts; a demo has none to show, so its Life card stays hidden",
  },
} as const satisfies Skips;

type LocalSeed = Partial<Seed> & { skip?: Partial<Skips> };
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** demo/seed.json, with a board copy's demo/seed.local.json merged over it, and the skips of both. */
export function loadSeed(dir: URL = new URL("../demo/", import.meta.url)): {
  seed: Seed;
  skips: Skips;
} {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  const seed = read("seed.json") as Seed;
  const local = existsSync(new URL("seed.local.json", dir))
    ? (read("seed.local.json") as LocalSeed)
    : {};
  const { skip, ...extra } = local;
  const merged: Record<string, unknown> = { ...seed };
  for (const [key, value] of Object.entries(extra)) {
    const base: unknown = merged[key];
    if (key !== "history" && Array.isArray(base) && Array.isArray(value))
      merged[key] = [...(base as unknown[]), ...(value as unknown[])];
    else if (isObject(base) && isObject(value))
      merged[key] = { ...base, ...value };
    else merged[key] = value;
  }
  return {
    seed: merged as unknown as Seed,
    skips: {
      collections: { ...DEMO_SKIPS.collections, ...skip?.collections },
      checks: { ...DEMO_SKIPS.checks, ...skip?.checks },
    },
  };
}

/** Every checks doc id the page names in `src`, tests left out: store.get/put/patch/create("checks", "<id>"),
    model.checks["<id>"], and each
    Life checklist's first step key (`checklist(title, intro, ["<key>", ...], ...)`, one checks doc per step). */
export function pageCheckIds(
  src: string = fileURLToPath(new URL("../src", import.meta.url)),
): Set<string> {
  const ids = new Set<string>();
  for (const f of readdirSync(src, { recursive: true, encoding: "utf8" }))
    if (f.endsWith(".ts") && !f.includes("tests")) {
      const text = readFileSync(join(src, f), "utf8");
      for (const m of text.matchAll(/\(\s*"checks",\s*"([a-z_]+)"/g))
        if (m[1]) ids.add(m[1]);
      for (const m of text.matchAll(/\bchecks\??\.?\[\s*"([a-z_]+)"\s*\]/g))
        if (m[1]) ids.add(m[1]);
      /* a checklist stands or falls by its first step's doc: later steps unticked is a fine demo */
      for (const m of text.matchAll(/checklist\([^[]*\[\s*"([a-z0-9_-]+)"/g))
        if (m[1]) ids.add(m[1]);
    }
  return ids;
}

/** The checks docs the template has: the page's, and those with a fixed shape that skills fill (CHECK_VALUE_SCHEMAS). */
export const templateCheckIds = (): string[] => [
  ...new Set([...pageCheckIds(), ...Object.keys(CHECK_VALUE_SCHEMAS)]),
];

/** Collections and checks docs that `wantedChecks` names with no demo data in `ops` and no reason in `skips`. */
export function demoGaps(
  ops: readonly SetOp[],
  skips: Skips,
  wantedChecks: Iterable<string> = templateCheckIds(),
): { collections: string[]; checks: string[] } {
  const seeded = new Set(ops.map((o) => o.collection)),
    seededChecks = new Set(
      ops.filter((o) => o.collection === "checks").map((o) => o.doc_id),
    );
  return {
    collections: Object.keys(COLLECTION_SCHEMAS).filter(
      (c) => !seeded.has(c) && !(c in skips.collections),
    ),
    checks: [...new Set(wantedChecks)].filter(
      (id) => !seededChecks.has(id) && !(id in skips.checks),
    ),
  };
}

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True when `text` is YYYY-MM-DD and a real calendar date (2026-02-30 is not). */
export const isRealDate = (text: string): boolean => {
  const ms = Date.parse(`${text}T00:00:00Z`);
  return (
    DATE_RE.test(text) &&
    !Number.isNaN(ms) &&
    new Date(ms).toISOString().slice(0, 10) === text
  );
};

/** Today's date in `tz`, falling back to UTC when `tz` is missing or unknown. */
export function todayIn(tz: unknown, now = new Date()): string {
  for (const timeZone of [typeof tz === "string" ? tz : undefined, "UTC"]) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
    } catch {
      /* unknown zone: try the next */
    }
  }
  return now.toISOString().slice(0, 10);
}

/** titles for the history's finished tasks */
const HISTORY_TITLES = [
  "Answer the email from the HOA",
  "Water the plants",
  "Take out recycling",
  "Fix the squeaky door",
  "Reply to Sam",
  "Return the library books",
  "Defrost something for dinner",
  "Back up the laptop",
  "Mail the birthday card",
  "Clean the coffee maker",
  "Pay the water bill",
  "Book a haircut",
];

/** `today` shifted by whole days, as YYYY-MM-DD (UTC arithmetic, so no daylight-saving drift). */
export function addDays(today: string, days: number): string {
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** The instant (ISO, UTC) of wall-clock `hhmm` on `date` in time zone `tz`. */
export function zonedInstant(date: string, hhmm: string, tz: string): string {
  const guess = Date.parse(`${date}T${hhmm}:00Z`),
    offset = (at: number): number => {
      const p = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          hourCycle: "h23",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
          .formatToParts(at)
          .map((x) => [x.type, x.value]),
      );
      return (
        Date.parse(
          `${String(p["year"])}-${String(p["month"])}-${String(p["day"])}T${String(p["hour"])}:${String(p["minute"])}:00Z`,
        ) - at
      );
    };
  /* twice, so an instant on the far side of a daylight-saving change gets that side's offset */
  const first = guess - offset(guess);
  return new Date(guess - offset(first)).toISOString();
}

/** Every demo document with its dates resolved against `today`. `now` stamps created_at/updated_at. */
export function buildDocs(
  seed: Seed,
  today: string,
  now = Date.parse(`${today}T12:00:00Z`),
): SetOp[] {
  const set = (
    collection: string,
    doc_id: string,
    data: Record<string, unknown>,
  ): SetOp => ({ op: "set", collection, doc_id, data });
  /* checks/starter stops the page seeding its starter tasks on the demo */
  const ops: SetOp[] = [];
  const check = (id: string, value: unknown): void => {
    ops.push(set("checks", id, { value, updated_at: now }));
  };
  check("profile", seed.profile);
  check("starter", { seeded_at: now });
  seed.tasks.forEach((t, i) => {
    const due = t.due === null ? null : addDays(today, t.due);
    ops.push(
      set("tasks", t.id, {
        title: t.title,
        category: t.category,
        status: t.done ? "done" : "open",
        due_date: due,
        sort_order: i + 1,
        created_at: now - 7 * DAY_MS,
        ...(t.done ? { completed_at: now + (t.doneOn ?? -1) * DAY_MS } : {}),
        ...(t.committed
          ? { committed_days: t.committed.map((d) => addDays(today, d)) }
          : {}),
        ...(t.parent ? { parent_id: t.parent } : {}),
        ...(t.deadline != null
          ? { deadline_date: addDays(today, t.deadline) }
          : {}),
        ...(t.minutes ? { time_box: t.minutes } : {}),
        ...(t.repeat
          ? { recurrence_rule: { ...t.repeat, basis: "schedule" } }
          : {}),
      }),
    );
  });
  /* past days' finished tasks, named by offset so a reseed on another day replaces them */
  const history = seed.history ?? [];
  history.forEach((count, i) => {
    const offset = i - history.length;
    for (let n = 0; n < count; n++)
      ops.push(
        set("tasks", `done-d${String(-offset)}-${String(n + 1)}`, {
          title: HISTORY_TITLES[(i * 3 + n) % HISTORY_TITLES.length] ?? "",
          category: "Personal",
          status: "done",
          due_date: addDays(today, offset),
          committed_days: [addDays(today, offset)],
          sort_order: 100 + n,
          created_at: now + (offset - 3) * DAY_MS,
          completed_at: now + offset * DAY_MS,
        }),
      );
  });
  seed.habits.forEach(({ id, sessionDays, ...fields }, i) => {
    ops.push(
      set("habits", id, {
        cadence: "week",
        ...fields,
        sort_order: i + 1,
        created_at: now - 40 * DAY_MS,
      }),
    );
    for (const offset of sessionDays) {
      const date = addDays(today, offset);
      /* named by offset, not date, so a reseed on another day replaces them */
      ops.push(
        set("habit_sessions", `${id}-d${String(offset).replace("-", "m")}`, {
          habit_id: id,
          date,
          created_at: Date.parse(`${date}T18:00:00Z`),
        }),
      );
    }
  });
  const year = Number(today.slice(0, 4));
  seed.goals.forEach(({ id, year: offset, ...fields }, i) =>
    ops.push(
      set("goals", id, {
        ...fields,
        year: year + offset,
        status: "active",
        sort_order: i + 1,
        created_at: now - 30 * DAY_MS,
      }),
    ),
  );
  seed.listItems.forEach(({ id, ...fields }, i) =>
    ops.push(
      set("list_items", id, {
        ...fields,
        sort_order: i + 1,
        created_at: now - 20 * DAY_MS,
      }),
    ),
  );
  seed.countdowns.forEach(({ id, date, ...fields }) =>
    ops.push(set("countdowns", id, { ...fields, date: addDays(today, date) })),
  );
  (seed.groceries ?? []).forEach(({ id, ...fields }, i) =>
    ops.push(
      set("groceries", id, {
        ...fields,
        sort_order: i + 1,
        created_at: now - DAY_MS,
      }),
    ),
  );
  (seed.wishItems ?? []).forEach(({ id, added, ...fields }, i) =>
    ops.push(
      set("buy_list_items", id, {
        ...fields,
        added_date: addDays(today, added),
        sort_order: i + 1,
        created_at: now + added * DAY_MS,
      }),
    ),
  );
  (seed.recipes ?? []).forEach(({ id, ...fields }, i) =>
    ops.push(
      set("recipes", id, {
        ...fields,
        sort_order: i + 1,
        created_at: now - 5 * DAY_MS,
      }),
    ),
  );
  (seed.giftIdeas ?? []).forEach(({ id, ...fields }, i) =>
    ops.push(
      set("gift_ideas", id, {
        ...fields,
        sort_order: i + 1,
        created_at: now - 10 * DAY_MS,
      }),
    ),
  );
  (seed.memoryNotes ?? []).forEach(({ id, agoHours, ...fields }) =>
    ops.push(
      set("memory_notes", id, { ...fields, synced_at: now - agoHours * 36e5 }),
    ),
  );
  (seed.memorySuggestions ?? []).forEach(({ id, ...fields }) =>
    ops.push(set("memory_suggestions", id, { ...fields, created_at: now })),
  );
  /* a saved calendar snapshot, as the check-in leaves one, so Plan and Up next show a schedule */
  if (seed.events?.length) {
    const tz =
      typeof seed.profile["tz"] === "string" ? seed.profile["tz"] : "UTC";
    ops.push(
      set("snapshots", "calendar", {
        fetched_at: now,
        events: seed.events.map(({ day, start, end, days, color, ...e }) => {
          const date = addDays(today, day);
          return days
            ? {
                ...e,
                color,
                all_day: true,
                start: date,
                end: addDays(date, days),
              }
            : {
                ...e,
                color,
                start: zonedInstant(date, start ?? "09:00", tz),
                /* no end: an hour */
                end: end
                  ? zonedInstant(date, end, tz)
                  : new Date(
                      Date.parse(zonedInstant(date, start ?? "09:00", tz)) +
                        3_600_000,
                    ).toISOString(),
              };
        }),
      }),
    );
  }
  /* a day offset as its date and an instant on it (UTC wall clock, like the history's tasks) */
  const atDay = (offset: number, hhmm = "12:00") => {
    const date = addDays(today, offset);
    return { date, ms: Date.parse(`${date}T${hhmm}:00Z`) };
  };
  if (seed.game) {
    const start = atDay(seed.game.started);
    for (const id of ["game", "eggs"])
      ops.push(
        set("game_state", id, { started: start.date, created_at: start.ms }),
      );
  }
  (seed.residents ?? []).forEach(({ id, arrived, names, ...fields }) => {
    const { date, ms } = atDay(arrived);
    ops.push(
      set("residents", id, {
        ...fields,
        arrived: date,
        source: `arrival:${date}`,
        names: (names ?? []).map(({ name, day }) => ({
          name,
          at: atDay(day).ms,
        })),
        created_at: ms,
      }),
    );
  });
  /* logs are named by kind and offset, so a reseed on another day replaces them */
  (seed.logs ?? []).forEach(({ day, ...fields }) => {
    const { date, ms } = atDay(day, "19:00");
    ops.push(
      set("logs", `log-${fields.kind}-${fields.label}-d${String(-day)}`, {
        ...fields,
        date,
        created_at: ms,
      }),
    );
  });
  for (const [id, value] of Object.entries(seed.checks ?? {})) check(id, value);
  /* the Life money check's ticks count in the Monday week, as the page reads them (mondayOf) */
  const week = weekStartOf(today, 1);
  for (const id of seed.weekChecks ?? [])
    ops.push(set("checks", id, { value: true, week, updated_at: now }));
  if (seed.riddles)
    check(
      "riddles",
      seed.riddles.map((r) => ({ ...r, written_at: now - DAY_MS })),
    );
  if (seed.connections)
    check(
      "connections",
      seed.connections.map((c) => ({ ...c, added_at: now - 30 * DAY_MS })),
    );
  (seed.sources ?? []).forEach(({ id, added, ...fields }) =>
    ops.push(set("sources", id, { ...fields, created_at: atDay(added).ms })),
  );
  (seed.lessons ?? []).forEach(({ id, due, ...fields }) =>
    ops.push(
      set("lessons", id, {
        ...fields,
        due: addDays(today, due),
        created_at: now - 6 * DAY_MS,
        updated_at: now - DAY_MS,
      }),
    ),
  );
  (seed.lessonAnswers ?? []).forEach(({ id, day, ...fields }) => {
    const { date, ms } = atDay(day, "08:30");
    ops.push(set("lesson_answers", id, { ...fields, date, created_at: ms }));
  });
  const resolve = (v: unknown): unknown => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return v;
    const keys = Object.keys(v),
      n = (v as Record<string, unknown>)[keys[0] ?? ""];
    return keys.length === 1 && typeof n === "number"
      ? keys[0] === "day"
        ? atDay(n).date
        : keys[0] === "at"
          ? atDay(n).ms
          : v
      : v;
  };
  for (const [collection, rows] of Object.entries(seed.collections ?? {}))
    for (const { id, ...fields } of rows)
      ops.push(
        set(
          collection,
          id,
          Object.fromEntries(
            Object.entries(fields).map(([k, v]) => [k, resolve(v)]),
          ),
        ),
      );
  return ops;
}

/** Adds `if_version` to sets of existing docs and a pinned delete for each existing doc of a seeded collection the seed lacks. */
export function reconcile(ops: readonly SetOp[], existing: Existing): Op[] {
  const seeded = new Set(ops.map((o) => o.collection));
  const out: Op[] = ops.map((o) => {
    const version = existing.get(o.collection)?.get(o.doc_id);
    return version === undefined ? o : { ...o, if_version: version };
  });
  const keep = new Set(ops.map((o) => `${o.collection}/${o.doc_id}`));
  for (const collection of seeded) {
    for (const [doc_id, version] of existing.get(collection) ?? []) {
      if (!keep.has(`${collection}/${doc_id}`))
        out.push({ op: "delete", collection, doc_id, if_version: version });
    }
  }
  return out;
}

/** Reads an ArtifactData `list` dump: <dir>/<collection>/<doc_id>.json, each file carrying `version`. */
export function readExisting(dir: string): Existing {
  const result = new Map<string, Map<string, number>>();
  for (const c of readdirSync(dir, { withFileTypes: true }).filter((e) =>
    e.isDirectory(),
  )) {
    const docs = new Map<string, number>();
    for (const f of readdirSync(join(dir, c.name)).filter((n) =>
      n.endsWith(".json"),
    )) {
      const version = (
        JSON.parse(readFileSync(join(dir, c.name, f), "utf8")) as {
          version?: unknown;
        }
      ).version;
      if (typeof version !== "number")
        throw new Error(`${c.name}/${f} has no numeric version`);
      docs.set(f.slice(0, -".json".length), version);
    }
    result.set(c.name, docs);
  }
  return result;
}

/** One line per doc that the db schemas reject. */
export function invalidDocs(ops: readonly Op[]): string[] {
  return ops.flatMap((o) => {
    if (o.op !== "set") return [];
    const why = validate(o.collection, o.data);
    return why ? [`${o.collection}/${o.doc_id}: ${why}`] : [];
  });
}

/** The docs as the fake db's `window.MOCK`: collection -> doc id -> doc. */
export function mockData(
  ops: readonly SetOp[],
): Record<string, Record<string, Record<string, unknown>>> {
  const out: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const o of ops) (out[o.collection] ??= {})[o.doc_id] = o.data;
  return out;
}

export function batches(ops: readonly Op[]): Op[][] {
  const out: Op[][] = [];
  for (let i = 0; i < ops.length; i += BATCH_SIZE)
    out.push(ops.slice(i, i + BATCH_SIZE));
  return out;
}

function main(argv: string[]): number {
  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const usage =
    "usage: demo-seed.ts [--today YYYY-MM-DD] [--out <file>] [--existing <dir>] | [--today YYYY-MM-DD] --mock <file>";
  const { seed, skips } = loadSeed();
  const today = arg("--today") ?? todayIn(seed.profile["tz"]);
  if (!isRealDate(today)) {
    console.error(
      `demo-seed: --today must be a real YYYY-MM-DD date\n${usage}`,
    );
    return 2;
  }
  const existingDir = arg("--existing");
  if (existingDir && !existsSync(existingDir)) {
    console.error(`demo-seed: --existing ${existingDir} not found\n${usage}`);
    return 2;
  }
  const seeded = buildDocs(seed, today);
  if (argv.includes("--gaps")) {
    const gaps = demoGaps(seeded, skips),
      lines = [
        ...gaps.collections.map((c) => `collection ${c}`),
        ...gaps.checks.map((c) => `checks/${c}`),
      ];
    if (!lines.length) return 0;
    console.log(lines.join("\n"));
    return 1;
  }
  if (argv.includes("--collections")) {
    console.log([...new Set(seeded.map((o) => o.collection))].join("\n"));
    return 0;
  }
  const bad = invalidDocs(seeded);
  if (bad.length) {
    console.error(
      `demo-seed: ${String(bad.length)} invalid doc(s):\n- ${bad.join("\n- ")}`,
    );
    return 1;
  }
  const mock = arg("--mock");
  if (mock) {
    writeFileSync(
      mock,
      `window.MOCK = ${JSON.stringify(mockData(seeded), null, 1)};\n`,
    );
    console.log(
      `demo-seed: ${String(seeded.length)} made-up docs for ${today} in ${mock} (window.MOCK for the local preview)`,
    );
    return 0;
  }
  const ops = existingDir
    ? reconcile(seeded, readExisting(existingDir))
    : seeded;
  const out = arg("--out") ?? join(tmpdir(), "demo-batch");
  const files = batches(ops).map((batch, i) => {
    const file = `${out}-${String(i + 1)}.json`;
    writeFileSync(file, JSON.stringify(batch, null, 1) + "\n");
    return file;
  });
  console.log(
    `demo-seed: ${String(ops.length)} operations for ${today} in ${String(files.length)} file(s):\n${files.join("\n")}`,
  );
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], "file://").href
)
  process.exit(main(process.argv.slice(2)));
