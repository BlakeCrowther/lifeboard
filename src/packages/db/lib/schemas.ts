/* Document shapes for every db collection. Extra fields are allowed (older docs carry recurrence_series_id,
   icon_key and so on); known fields must have the right type. An optional field may be missing or null. */
// zod/mini: the full zod build bundles every locale (about 790 KB in dist/app.js); mini is about 30 KB.
import * as z from "zod/mini";

const dateString = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));
const plainObject = z
  .record(z.string(), z.unknown())
  .check(z.refine((v) => !Array.isArray(v)));
const stringOrNumber = z.union([z.string(), z.number()]);

/* Rule numbers accept anything that coerces to an integer in range ("3" as well as 3), as stored rules always have. */
const intIn = (min: number, max: number) =>
  z.custom<number | string>(
    (v: unknown) =>
      v !== "" &&
      v !== null &&
      Number.isInteger(Number(v)) &&
      Number(v) >= min &&
      Number(v) <= max,
  );
const ordinal = z.custom<number | string>((v: unknown) =>
  [1, 2, 3, 4, -1].includes(Number(v)),
);
const month = intIn(1, 12);
const weekday = intIn(0, 6);

/* Allowed on every rule kind; checked after the kind's own fields. */
const ruleExtras = {
  every_months: z.nullish(intIn(1, 99)),
  basis: z.nullish(z.enum(["completion", "schedule"])),
};

export const RULE_SCHEMAS = {
  interval: z.looseObject({
    kind: z.literal("interval"),
    every: intIn(1, 999),
    unit: z.enum(["day", "week", "month", "year"]),
    ...ruleExtras,
  }),
  monthly_day: z.looseObject({
    kind: z.literal("monthly_day"),
    day: intIn(1, 31),
    ...ruleExtras,
  }),
  monthly_last_day: z.looseObject({
    kind: z.literal("monthly_last_day"),
    ...ruleExtras,
  }),
  monthly_weekday: z.looseObject({
    kind: z.literal("monthly_weekday"),
    ordinal,
    weekday,
    ...ruleExtras,
  }),
  yearly_day: z.looseObject({
    kind: z.literal("yearly_day"),
    month,
    day: intIn(1, 31),
    ...ruleExtras,
  }),
  yearly_first_day: z.looseObject({
    kind: z.literal("yearly_first_day"),
    month,
    ...ruleExtras,
  }),
  yearly_last_day: z.looseObject({
    kind: z.literal("yearly_last_day"),
    month,
    ...ruleExtras,
  }),
  yearly_weekday: z.looseObject({
    kind: z.literal("yearly_weekday"),
    month,
    ordinal,
    weekday,
    ...ruleExtras,
  }),
};
export type RuleKind = keyof typeof RULE_SCHEMAS;
export const RULE_KINDS = Object.keys(RULE_SCHEMAS) as RuleKind[];
export const recurrenceRuleSchema = z.discriminatedUnion("kind", [
  RULE_SCHEMAS.interval,
  RULE_SCHEMAS.monthly_day,
  RULE_SCHEMAS.monthly_last_day,
  RULE_SCHEMAS.monthly_weekday,
  RULE_SCHEMAS.yearly_day,
  RULE_SCHEMAS.yearly_first_day,
  RULE_SCHEMAS.yearly_last_day,
  RULE_SCHEMAS.yearly_weekday,
]);

export const LESSON_FORMATS = ["tap", "recall", "apply"] as const;
const lessonFormat = z.enum(LESSON_FORMATS);
/* One rung per ladder step. A recall rung needs an answer to check against. */
const rung = z
  .looseObject({
    format: lessonFormat,
    prompt: z.string().check(z.minLength(1)),
    answer: z.optional(z.unknown()),
    choices: z.nullish(z.array(z.string())),
  })
  .check(
    z.refine(
      (r) =>
        r.format !== "recall" ||
        (typeof r.answer === "string" && r.answer.length > 0),
    ),
  );

const str = z.nullish(z.string());
const num = z.nullish(z.number());
const bool = z.nullish(z.boolean());
const date = z.nullish(dateString);

export const COLLECTION_SCHEMAS = {
  tasks: z.looseObject({
    title: z.string(),
    category: str,
    notes: str,
    due_date: date,
    deadline_date: date,
    status: z.enum(["open", "done"]),
    completed_at: num,
    recurrence_rule: z.nullish(recurrenceRuleSchema),
    sort_order: num,
    urgent_sort_order: num,
    created_at: num,
    icon_key: str,
    recurrence_spawned: bool,
    recurrence_series_id: str,
    recurrence_parent_task_id: str,
    suggested: bool,
    project: str,
    committed_days: z.nullish(
      z.array(dateString),
    ) /* dates the task was committed to (SPEC.md Ring %) */,
    committed_at: num /* when today's commitment landed (commit lock clock) */,
    typed_title:
      str /* the words typed, when the title was reworded in the board's voice */,
    parent_id: str /* the task this one sits under (SPEC.md Task tree) */,
    age_from:
      date /* a step's age start: the first day of the task it was broken out of */,
    time_box: num /* minutes, optional */,
    split_snoozed:
      date /* "Not now" on Break into steps: no Split? chip until after this day */,
  }),
  habits: z.looseObject({
    name: z.string(),
    key: str,
    cadence: z.nullish(z.enum(["week", "day"])),
    target_per_week: z.number(),
    streak_floor_per_week: num,
    sort_order: num,
    notes: str,
    icon_key: str,
    hidden: bool,
    created_at: num,
  }),
  /* `exception` (a late log's reason + evidence) is read by the page, not checked here. */
  habit_sessions: z.looseObject({
    habit_id: z.string(),
    date: dateString,
    created_at: num,
  }),
  groceries: z.looseObject({
    name: z.string(),
    group_name: str,
    checked: bool,
    sort_order: num,
    created_at: num,
  }),
  recipes: z.looseObject({
    name: z.string(),
    mood: str,
    url: str,
    notes: str,
    status: z.nullish(z.enum(["planned", "archived"])),
    cooked_at: num,
    ingredients: z.nullish(z.array(z.unknown())),
    time: str,
    sort_order: num,
    created_at: num,
  }),
  list_items: z.looseObject({
    list_key: z.string(),
    title: z.string(),
    author: str,
    url: str,
    notes: str,
    status: z.nullish(z.enum(["want", "done"])),
    sort_order: num,
    created_at: num,
  }),
  buy_list_items: z.looseObject({
    name: z.string(),
    tag: z.nullish(z.enum(["need", "love", "like", "one_day"])),
    price: z.nullish(stringOrNumber),
    url: str,
    notes: str,
    links: z.optional(z.unknown()),
    status: z.nullish(z.enum(["waiting", "bought", "dropped"])),
    added_date: date,
    sort_order: num,
    created_at: num,
  }),
  gift_ideas: z.looseObject({
    person: z.string(),
    idea: str,
    url: str,
    links: z.optional(z.unknown()),
    status: z.nullish(z.enum(["idea", "given"])),
    sort_order: num,
    created_at: num,
  }),
  goals: z.looseObject({
    title: z.string(),
    category: str,
    year: z.number(),
    status: z.nullish(z.enum(["active", "completed"])),
    notes: str,
    icon_key: str,
    progress_q1: str,
    progress_q2: str,
    progress_q3: str,
    progress_q4: str,
    sort_order: num,
    created_at: num,
  }),
  logs: z.looseObject({
    kind: z.string(),
    label: str,
    value: z.optional(z.unknown()),
    date: dateString,
    created_at: num,
  }),
  checks: z.looseObject({
    value: z.optional(z.unknown()),
    updated_at: num,
    week: date,
  }),
  snapshots: z.looseObject({
    fetched_at: num,
    weather: z.nullish(plainObject),
    surf: z.nullish(plainObject),
    tides: z.nullish(z.array(z.unknown())),
    events: z.nullish(z.array(z.unknown())),
    quote: z.nullish(plainObject),
  }),
  countdowns: z.looseObject({
    kind: z.string(),
    title: z.string(),
    date: dateString,
    detail: str,
    when: str,
    gift: str,
    links: z.nullish(z.array(z.unknown())),
    match: z.nullish(z.array(z.unknown())),
  }),
  /* the game's start day */
  game_state: z.looseObject({ started: dateString, created_at: num }),
  keepsakes: z.looseObject({
    kind: z.enum(["plant", "reef"]),
    title: str,
    note: str,
    updated_at: num,
  }),
  /* lessons (SPEC.md Lessons): written by the lesson-make skill; the deck writes level/due/state and answers */
  sources: z.looseObject({
    title: z.string(),
    type: z.enum([
      "book",
      "video",
      "post",
      "article",
      "talk",
      "podcast",
      "course",
      "note",
    ]),
    author: str,
    url: str,
    size: num,
    salience: num,
    ladder: z.array(lessonFormat).check(z.minLength(1)),
    intervals: z.nullish(
      z
        .array(z.int().check(z.minimum(1), z.maximum(365)))
        .check(z.minLength(1)),
    ),
    summary: str,
    status: z.nullish(z.enum(["active", "paused", "finished"])),
    created_at: num,
  }),
  lessons: z.looseObject({
    source_id: z.string(),
    level: z.number(),
    due: dateString,
    state: z.enum(["active", "graduated", "dropped"]),
    /* set when a graduated lesson is removed in Grow › Lessons, so Restore puts it back as graduated */
    dropped_from: z.nullish(z.literal("graduated")),
    rungs: z.array(rung).check(z.minLength(1)),
    /* the chapter (episode, module) it comes from, for grouping in Grow › Lessons */
    chapter: str,
    order: num,
    flagged: bool,
    created_at: num,
    updated_at: num,
  }),
  lesson_answers: z.looseObject({
    lesson_id: z.string(),
    source_id: str,
    action: z.enum(["advance", "wrong", "again", "drop", "skip", "flag"]),
    format: str,
    text: str,
    date: dateString,
    created_at: num,
  }),
  /* the morning-briefing skill's log of its "Learn something new" part (named for its old title), so none repeat (one doc per episode) */
  fun_facts: z.looseObject({
    day: dateString,
    category: z.string(),
    fact: z.string(),
    one_liner: z.string(),
  }),
  /* the page's debug log (src/packages/debug-log): one doc per problem it hit, the owner's words scrubbed out. at: epoch
     ms; session: one id per page load; area: the warning's [tag], or "page" for an uncaught error; actions: names of the
     owner's last actions, oldest first; view: the tab on screen. The page keeps only the newest (KEEP in debug-log). */
  debug_log: z.looseObject({
    at: z.number(),
    session: z.string(),
    area: z.string(),
    message: z.string(),
    code: z.nullable(z.string()),
    stack: z.array(z.string()),
    actions: z.array(z.string()),
    view: z.string(),
  }),
  /* a snapshot of one Claude memory note, written by the memory-sync skill (GLOSSARY "Memory view"). store:
     "account", "project:<name>" or "claude-code:<repo>"; path: the note's path inside its store, unique per store.
     body: the note's text, or null when its folder is not opted in (checks/memory_sync), so the board shows the title
     only. kind: memory (Claude curates it; gets cleanup ideas) or casual (Claude may know it; never gets them).
     links: paths of other notes in the same store this one links to. updated: when the note last changed (ms);
     synced_at: when this snapshot was taken (ms). */
  memory_notes: z.looseObject({
    store: z.string().check(z.minLength(1)),
    path: z.string().check(z.minLength(1)),
    title: z.string(),
    body: str,
    kind: z.nullish(z.enum(["memory", "casual"])),
    links: z.nullish(z.array(z.string())),
    updated: num,
    synced_at: num,
  }),
  /* a change to a memory note waiting on a run that can reach its store. kind edit: the owner's request from the
     page (status open until applied: done, or withdrawn). kind cleanup: an idea from the weekly memory review
     (status open until the owner keeps or dismisses it; kept ideas are applied, then done). detail.type: duplicate,
     contradiction or stale; detail.paths: every note it involves; detail.lines: the lines in question. */
  memory_suggestions: z.looseObject({
    store: z.string().check(z.minLength(1)),
    path: z.string().check(z.minLength(1)),
    kind: z.enum(["edit", "cleanup"]),
    request: z.string().check(z.minLength(1)),
    detail: z.nullish(
      z.looseObject({
        type: z.nullish(z.enum(["duplicate", "contradiction", "stale"])),
        paths: z.nullish(z.array(z.string())),
        lines: z.nullish(z.array(z.string())),
        why: str,
      }),
    ),
    status: z.enum(["open", "kept", "dismissed", "withdrawn", "done"]),
    created_at: num,
    decided_at: num,
    done_at: num,
    result: str,
  }),
  /* 'legendary' is the old name for exotic */
  /* a creature living in the Ecosystem (SPEC.md Residents). source: 'arrival:<week>', 'egg:<day>' or 'drop:<task id>', one resident per source
     (the id is a ULID; when two pages store the same source the smallest id counts, with the other copies' names and note: oneResidentPerSource in game).
     names: every name it was given, newest last. left_seen: the day it moved on, once its leaving has been shown.
     note: the owner's note on its card. */
  residents: z.looseObject({
    species: z.string(),
    biome: z.number(),
    arrived: dateString,
    source: z.string(),
    rarity: z.nullish(z.enum(["common", "rare", "exotic"])),
    names: z.nullish(
      z.array(z.looseObject({ name: z.string(), at: z.number() })),
    ),
    left_seen: date,
    note: str,
    created_at: num,
  }),
  visitors_met: z.looseObject({
    creature: z.string(),
    met_at: z.number(),
    biome: num,
    week: date,
    rarity: z.nullish(z.enum(["common", "rare", "exotic", "legendary"])),
  }),
  /* a frozen day (SPEC.md Frozen days), doc id = the board day 'YYYY-MM-DD': its ring as it stood when the day was over,
     the blight it ended with (0..1) and the age in days of the oldest task finished on it. Written once, never changed. */
  day_results: z.looseObject({
    committed: z.number(),
    done: z.number(),
    blight: num,
    finished_age: num,
    pace: num /* the day's pace; missing on days frozen before paces (SPEC.md Ring %) */,
    extra: num /* tasks finished past a cap: overflow only */,
    created_at: num,
  }),
};

/** Longest riddle text, in characters: one or two short lines over the Ecosystem. */
export const RIDDLE_MAX_CHARS = 160;
/* a riddle the daily routine wrote (SPEC.md Riddles): a hint at a biome's phase (0-based; phase 0 is a new biome's first) */
const riddleSchema = z.object({
  biome: z.int().check(z.minimum(0)),
  phase: z.int().check(z.minimum(0)),
  text: z
    .string()
    .check(z.trim(), z.minLength(1), z.maxLength(RIDDLE_MAX_CHARS)),
  written_at: z.number(),
});
export type Riddle = z.infer<typeof riddleSchema>;
/** Kinds of connection the check-in skill knows what to look for in (GLOSSARY "Connection"). */
export const CONNECTION_KINDS = [
  "mail",
  "calendar",
  "messages",
  "tasks",
  "notes",
  "other",
] as const;
/* a service the check-in reads besides the board: kind says what to look for, name is the owner's label for it
   (the provider, never an address or account id). proposed = a check-in saw it in use; the owner hasn't said yes yet. */
const connectionSchema = z.object({
  kind: z.enum(CONNECTION_KINDS),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(60)),
  status: z.enum(["active", "proposed", "off"]),
  added_by: z.enum(["setup", "owner", "check-in"]),
  added_at: z.number(),
});
export type Connection = z.infer<typeof connectionSchema>;
/* checks/memory_sync: which memory folders the memory-sync skill copies the text of (GLOSSARY "Memory view").
   A rule is "<store>:<path prefix>" ("account:/profile.md", "account:/areas/career", "project:*"); never wins over
   share, and a note no rule shares syncs its title only. casual marks notes Claude may know but never tidies. */
const memorySyncSchema = z.looseObject({
  share: z.array(z.string()),
  never: z.nullish(z.array(z.string())),
  casual: z.nullish(z.array(z.string())),
});
export type MemorySync = z.infer<typeof memorySyncSchema>;
/* the `value` of a checks doc, by doc id, for the docs whose value has a fixed shape */
export const CHECK_VALUE_SCHEMAS = {
  riddles: z.array(riddleSchema),
  connections: z.array(connectionSchema),
  memory_sync: memorySyncSchema,
};
export type CheckValueId = keyof typeof CHECK_VALUE_SCHEMAS;

export type CollectionName = keyof typeof COLLECTION_SCHEMAS;
/** A stored document body, without its id. */
export type CollectionDoc<C extends CollectionName> = z.infer<
  (typeof COLLECTION_SCHEMAS)[C]
>;
export type RecurrenceRule = z.infer<typeof recurrenceRuleSchema>;

/* Collections the store never listens to: game and lesson ones the page reads on demand, and skill logs it never reads. */
export const OPTIONAL_COLLECTIONS = [
  "visitors_met",
  "keepsakes",
  "sources",
  "lessons",
  "lesson_answers",
  "fun_facts",
  "memory_notes",
  "memory_suggestions",
  "debug_log",
] as const satisfies readonly CollectionName[];
export type StoreCollection = Exclude<
  CollectionName,
  (typeof OPTIONAL_COLLECTIONS)[number]
>;
export const STORE_COLLECTIONS: readonly StoreCollection[] = [
  "tasks",
  "habits",
  "habit_sessions",
  "groceries",
  "recipes",
  "list_items",
  "buy_list_items",
  "gift_ideas",
  "goals",
  "logs",
  "checks",
  "snapshots",
  "countdowns",
  "game_state",
  "residents",
  "day_results",
];
