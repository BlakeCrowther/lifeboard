import { describe, expect, it } from "vitest";
import { validate } from "../../db/schema.ts";
import { suggestionTapLog } from "../suggestion-logs.ts";
import { DAILY_LAST_CALL_HOUR, habitRisk } from "../habit-risk.ts";
import {
  TASK_TITLE_MAX,
  buildBoardModel,
  readProfile,
  shopLinksOf,
  taskVoicePrompt,
  voicedTitle,
  type BoardReader,
} from "../board-model.ts";
import { VOICE_MAX } from "../../themes/index.ts";
import { dropDates, placeBeside } from "../drop-target.ts";
import {
  amazonAsin,
  groceryListText,
  guessAisle,
  pantryMatch,
  splitByPantry,
  linkCardsHtml,
  notesHtml,
  researchLinks,
} from "../list-kinds.ts";
import { parseQuickAdd, ruleOfRepeat } from "../quick-add.ts";
import { presetOf, ruleForPreset } from "../repeat-presets.ts";

/** Saturday. */
const TODAY = "2026-11-21";

const fixture: Record<string, unknown[]> = {
  tasks: [
    {
      id: "t1",
      title: "Call the dentist",
      status: "open",
      due_date: "2026-11-23",
      category: "Health",
      created_at: 0,
    },
    {
      id: "t2",
      title: "Try a new recipe",
      status: "open",
      suggested: true,
      created_at: 0,
    },
    {
      id: "t3",
      title: "Water plants",
      status: "done",
      recurrence_rule: {
        kind: "interval",
        every: 3,
        unit: "day",
        basis: "completion",
      },
      created_at: 0,
    },
  ],
  habits: [
    { id: "h2", key: "read", name: "Read", target_per_week: 5, sort_order: 2 },
    {
      id: "h1",
      key: "gym",
      name: "Gym",
      target_per_week: 3,
      streak_floor_per_week: 2,
      sort_order: 1,
    },
    { id: "h3", name: "Old habit", target_per_week: 1, hidden: true },
  ],
  habit_sessions: [{ id: "s1", habit_id: "h1", date: "2026-11-20" }],
  groceries: [
    { id: "g1", name: "Milk", group_name: "Dairy", sort_order: 2 },
    {
      id: "g2",
      name: "Mystery",
      group_name: "Nowhere",
      checked: true,
      sort_order: 1,
    },
  ],
  list_items: [
    {
      id: "l1",
      list_key: "books",
      title: "Dune",
      author: "Herbert",
      status: "done",
    },
  ],
  countdowns: [
    { id: "c1", kind: "big_trip", title: "Trip", date: "2026-12-20" },
    {
      id: "c2",
      kind: "glance",
      title: "Rent",
      date: "2026-12-01",
      detail: "transfer",
    },
  ],
};
/* the fixture is loose on purpose (only the fields under test); `never` lets it stand in for any collection's docs */
const read: BoardReader = (collection) => (fixture[collection] ?? []) as never;

describe("buildBoardModel", () => {
  const model = buildBoardModel(read, {
    today: TODAY,
    weekStart: 1,
    pets: [],
    liveCalendar: null,
  });

  it("keeps suggestions out of the task list", () => {
    expect(model.tasks.map((t) => [t.id, t.group, t.due, t.done])).toEqual([
      ["t1", "Health", "2026-11-23", false],
      ["t3", "Personal", null, true],
    ]);
    expect(model.suggested.map((t) => t.id)).toEqual(["t2"]);
  });

  it("orders visible habits and sets aside hidden ones", () => {
    expect(model.habits.map((h) => [h.id, h.target, h.floor])).toEqual([
      ["h1", 3, 2],
      ["h2", 5, 1],
    ]);
    expect(model.hiddenHabits).toEqual([{ id: "h3", name: "Old habit" }]);
    expect(model.habitSessions.map((s) => s.id)).toEqual(["s1"]);
  });

  it("files groceries, list items and countdowns", () => {
    expect(model.groceries.map((g) => [g.name, g.aisle, g.done])).toEqual([
      ["Mystery", "Other", true],
      ["Milk", "Dairy", false],
    ]);
    expect(model.listItemsByKey["books"]).toEqual([
      {
        id: "l1",
        name: "Dune",
        by: "Herbert",
        url: undefined,
        notes: "",
        done: true,
      },
    ]);
    expect(model.countdownsByKind.big.map((c) => [c.kind, c.title])).toEqual([
      ["big trip", "Trip"],
    ]);
    expect(model.countdownsByKind.glance).toEqual([
      { id: "c2", title: "Rent", date: "2026-12-01", detail: "transfer" },
    ]);
    expect(model.calendarSynced).toBe(false);
  });
});

describe("readProfile demo flag", () => {
  it("is a demo only when demo is exactly true", () => {
    expect(readProfile({ name: "Sam", demo: true }).demo).toBe(true);
    for (const value of [
      { demo: "true" },
      { demo: 1 },
      { demo: false },
      {},
      undefined,
      null,
    ])
      expect(readProfile(value).demo).toBe(false);
  });
});

describe("task voice", () => {
  it("keeps a usable rewording and refuses one that drops a number, runs long or says nothing new", () => {
    expect(
      voicedTitle("pay rent 1200", "“Surrender 1200 to the landlord”"),
    ).toBe("Surrender 1200 to the landlord");
    expect(voicedTitle("pay rent 1200", "Pay the landlord")).toBeNull();
    expect(voicedTitle("dentist 3:30", "Teeth, 3:30. Unavoidable")).toBe(
      "Teeth, 3:30. Unavoidable",
    );
    expect(voicedTitle("dentist", "dentist")).toBeNull();
    expect(voicedTitle("dentist", "x".repeat(TASK_TITLE_MAX + 1))).toBeNull();
    expect(voicedTitle("dentist", null)).toBeNull();
  });
  it("asks to keep the typed title recognizable and carries the voice", () => {
    const p = taskVoicePrompt("call mom", "Deadpan.");
    expect(p).toContain('"call mom"');
    expect(p).toContain("Deadpan.");
    expect(p).toContain("key words a person would search for");
  });
});

describe("board voice in the profile", () => {
  it("reads unset as follow the theme, keeps plain, trims and caps", () => {
    expect(readProfile({}).voice).toBeNull();
    expect(readProfile({ voice: 3 }).voice).toBeNull();
    expect(readProfile({ voice: "" }).voice).toBe("");
    expect(readProfile({ voice: "  Deadpan.  " }).voice).toBe("Deadpan.");
    expect(
      readProfile({ voice: "x".repeat(VOICE_MAX + 50) }).voice,
    ).toHaveLength(VOICE_MAX);
  });
  it("drops labels Claude wrote when one is unusable", () => {
    const good = {
      empty: "Nil.",
      ringOpen: "{done}/{of}, {left} left",
      ringClosed: "{done}/{of}",
      addTask: "Task",
      stamp: "Done",
    };
    expect(readProfile({ voice_strings: good }).voiceStrings).toEqual(good);
    expect(
      readProfile({ voice_strings: { ...good, ringOpen: "{done}/{of}" } })
        .voiceStrings,
    ).toBeNull();
  });
});

describe("guessAisle", () => {
  it("guesses from the name, else Other", () => {
    expect(guessAisle("Baby spinach")).toBe("Produce");
    expect(guessAisle("Oat milk")).toBe("Dairy");
    expect(guessAisle("Salmon fillets")).toBe("Meat & seafood");
    expect(guessAisle("Dish soap")).toBe("Household");
    expect(guessAisle("Birthday candles")).toBe("Other");
  });
});

describe("pantry matching", () => {
  it("matches the same thing across plurals, amounts and brand names", () => {
    expect(pantryMatch("2 lemons, juiced", "Lemons")).toBe(true);
    expect(pantryMatch("glass noodle", "Potato glass noodles")).toBe(true);
    expect(pantryMatch("chili crisp", "Fly By Jing Sichuan chili crisp")).toBe(
      true,
    );
    expect(
      pantryMatch("1 can coconut milk", "Half a can of coconut milk"),
    ).toBe(true);
    expect(pantryMatch("cookies", "Cookie")).toBe(true);
  });
  it("never covers an ingredient with something merely related", () => {
    expect(pantryMatch("milk", "Half a can of coconut milk")).toBe(false);
    expect(pantryMatch("butter", "Peanut butter")).toBe(false);
    expect(pantryMatch("rice vinegar", "Rice")).toBe(false);
    expect(pantryMatch("chicken stock", "Chicken")).toBe(false);
    expect(pantryMatch("cream cheese", "Heavy cream")).toBe(false);
  });
  it("splits a recipe's ingredients by what the pantry holds", () => {
    expect(
      splitByPantry(
        ["chili crisp", "eggs", "rice blend"],
        ["Chili crisp", "Seven grain rice blend"],
      ),
    ).toEqual({
      from: [
        { ingredient: "chili crisp", item: "Chili crisp" },
        { ingredient: "rice blend", item: "Seven grain rice blend" },
      ],
      rest: ["eggs"],
    });
  });
});

describe("ruleForPreset and presetOf", () => {
  it("anchors a preset on the do date", () => {
    expect(ruleForPreset("biweekly", "2026-11-23", TODAY)).toEqual({
      kind: "interval",
      every: 2,
      unit: "week",
      basis: "completion",
    });
    expect(ruleForPreset("monthly_weekday", "2026-11-23", TODAY)).toEqual({
      kind: "monthly_weekday",
      ordinal: 4,
      weekday: 1,
      every_months: 1,
    });
    expect(ruleForPreset("yearly_day", null, TODAY)).toEqual({
      kind: "yearly_day",
      month: 11,
      day: 21,
    });
    expect(ruleForPreset("none", null, TODAY)).toBeNull();
  });

  it("round-trips each preset through its rule", () => {
    for (const preset of [
      "daily",
      "weekly",
      "biweekly",
      "monthly",
      "interval",
      "monthly_first",
      "monthly_last_day",
      "yearly_weekday",
    ]) {
      expect(presetOf(ruleForPreset(preset, "2026-11-23", TODAY))).toBe(preset);
    }
  });
});

describe("parseQuickAdd", () => {
  it("pulls out a weekday and a time", () => {
    expect(parseQuickAdd("dentist fri 3pm", TODAY)).toEqual({
      title: "Dentist",
      date: "2026-11-27",
      time: 900,
      repeat: null,
      words: { date: "fri", time: "3pm" },
    });
  });

  it("leaves words a chip gave back in the title, unread", () => {
    expect(
      parseQuickAdd("Friday drinks with Sam", TODAY, ["Friday"]),
    ).toMatchObject({
      title: "Friday drinks with Sam",
      date: null,
    });
    /* a word is cut where it was read, and kept as a whole word, never from inside another */
    expect(parseQuickAdd("buy fries fri", TODAY)).toMatchObject({
      title: "Buy fries",
    });
    expect(parseQuickAdd("buy fries fri", TODAY, ["fri"])).toMatchObject({
      title: "Buy fries fri",
      date: null,
    });
  });

  it("reads an interval repeat", () => {
    const parsed = parseQuickAdd("water plants every 3 days", TODAY);
    expect(parsed).toEqual({
      title: "Water plants",
      date: null,
      time: null,
      repeat: { n: 3, unit: "day" },
      words: { repeat: "every 3 days" },
    });
    expect(ruleOfRepeat(parsed.repeat)).toEqual({
      kind: "interval",
      every: 3,
      unit: "day",
      basis: "completion",
    });
  });

  it('keeps "every mon" on its weekday', () => {
    const parsed = parseQuickAdd("gym every mon 7am", TODAY);
    expect(parsed).toEqual({
      title: "Gym",
      date: "2026-11-23",
      time: 420,
      repeat: { n: 1, unit: "week", onWeekday: true },
      words: { repeat: "every mon", time: "7am" },
    });
    expect(ruleOfRepeat(parsed.repeat)).toEqual({
      kind: "interval",
      every: 1,
      unit: "week",
      basis: "schedule",
    });
  });

  it("rolls a past month-day into next year and turns yearly into 12 months", () => {
    expect(parseQuickAdd("renew passport mar 3", TODAY).date).toBe(
      "2027-03-03",
    );
    expect(ruleOfRepeat(parseQuickAdd("taxes yearly", TODAY).repeat)).toEqual({
      kind: "interval",
      every: 1,
      unit: "year",
      basis: "completion",
    });
  });
});

describe("habitRisk (at-risk habit tiles)", () => {
  const weekly = { floor: 3 },
    daily = { daily: true, floor: 1 };
  it("warns a weekly habit inside the window and flags the last day", () => {
    expect(habitRisk(weekly, { week: 1, today: 0 }, 5, 600)).toEqual({
      low: false,
      last: false,
    });
    expect(habitRisk(weekly, { week: 1, today: 0 }, 4, 600)).toEqual({
      low: true,
      last: false,
    });
    expect(habitRisk(weekly, { week: 2, today: 0 }, 1, 600)).toEqual({
      low: true,
      last: true,
    });
    expect(habitRisk(weekly, { week: 3, today: 0 }, 1, 600)).toEqual({
      low: false,
      last: false,
    });
  });
  it("flags a daily habit as last chance only from the evening cutoff", () => {
    expect(
      habitRisk(daily, { week: 0, today: 0 }, 3, DAILY_LAST_CALL_HOUR * 60 - 1),
    ).toEqual({ low: true, last: false });
    expect(
      habitRisk(daily, { week: 0, today: 0 }, 3, DAILY_LAST_CALL_HOUR * 60),
    ).toEqual({ low: true, last: true });
    expect(habitRisk(daily, { week: 0, today: 1 }, 3, 23 * 60)).toEqual({
      low: false,
      last: false,
    });
    expect(
      habitRisk(daily, { week: 0, today: 0, missed: true }, 3, 23 * 60),
    ).toEqual({ low: false, last: false });
  });
});

describe("wish list research and notes", () => {
  it("reads the ASIN only from Amazon product links", () => {
    expect(
      amazonAsin("https://www.amazon.com/Some-Rack/dp/b0abc12345/ref=x"),
    ).toBe("B0ABC12345");
    expect(amazonAsin("https://amazon.co.uk/gp/product/B0ABC12345?th=1")).toBe(
      "B0ABC12345",
    );
    expect(amazonAsin("https://notamazon.example/dp/B0ABC12345")).toBeNull();
    expect(amazonAsin("https://www.amazon.com/s?k=rack")).toBeNull();
  });
  it("adds Amazon tools only for an Amazon product", () => {
    expect(
      researchLinks({ name: "Bike rack", url: null }).some((l) => l.amazon),
    ).toBe(false);
    expect(
      researchLinks({
        name: "Bike rack",
        url: "https://www.amazon.com/dp/B0ABC12345",
      })
        .filter((l) => l.amazon)
        .map((l) => l.label),
    ).toEqual(["Price history", "Review check"]);
    expect(researchLinks({ name: "  ", url: null })).toEqual([]);
  });
  it("links URLs in notes and escapes the rest", () => {
    const html = notesHtml(
      "Fits 2 bikes <b>\nsee https://www.rei.com/product/123, cheaper",
    );
    expect(html).toBe(
      '<p>Fits 2 bikes &lt;b&gt;<br>see <a href="https://www.rei.com/product/123" target="_blank" rel="noopener noreferrer">rei.com/…</a>, cheaper</p>',
    );
    expect(notesHtml("javascript:alert(1)")).not.toContain("<a");
  });
  it("renders research notes as mini-markdown without letting markup or other schemes through", () => {
    const html = notesHtml(
      "Mine.\n\nResearch: **Steel <i>rack</i>**\n- [REI](https://rei.com/x) $45\n- [bad](javascript:alert(1))",
    );
    expect(html).toBe(
      '<p>Mine.</p><p>Research: <b>Steel &lt;i&gt;rack&lt;/i&gt;</b></p><ul><li><a href="https://rei.com/x" target="_blank" rel="noopener noreferrer">REI</a> $45</li><li>[bad](javascript:alert(1))</li></ul>',
    );
  });
  it("keeps only shop links with an http(s) url and an image the page can load", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const links = shopLinksOf([
      {
        url: "https://a.example/x",
        label: "A",
        price: "$5",
        note: "Top pick",
        image: png,
      },
      { url: "https://a.example/x", label: "dupe" },
      { url: "javascript:alert(1)", label: "bad" },
      { url: "https://b.example/y", image: "https://cdn.example/remote.jpg" },
      {
        url: "https://c.example/z",
        image: "data:text/html;base64,PHNjcmlwdD4=",
      },
      "not an object",
    ]);
    expect(links).toEqual([
      {
        url: "https://a.example/x",
        label: "A",
        price: "$5",
        note: "Top pick",
        image: png,
      },
      { url: "https://b.example/y", label: "", price: "", note: "", image: "" },
      { url: "https://c.example/z", label: "", price: "", note: "", image: "" },
    ]);
    expect(shopLinksOf(null)).toEqual([]);
    expect(
      shopLinksOf(
        Array.from({ length: 12 }, (_, i) => ({
          url: `https://s.example/${String(i)}`,
        })),
      ),
    ).toHaveLength(8);
    expect(
      shopLinksOf([
        {
          url: "https://s.example/",
          note: "A very long note that keeps going on",
        },
      ])[0]?.note,
    ).toHaveLength(24);
    expect(
      linkCardsHtml(
        shopLinksOf([{ url: "https://s.example/", note: "<b>Used</b>" }]),
      ),
    ).toContain('<b class="lc-note">&lt;b&gt;Used&lt;/b&gt;</b> · s.example');
    expect(
      linkCardsHtml(
        shopLinksOf([
          { url: 'https://x.example/"><script>', label: "<img onerror=1>" },
        ]),
      ),
    ).not.toMatch(/<script|<img onerror/);
  });
});

describe("dropping a task into another Today section", () => {
  const none = { above: null, below: null };
  it("gives Today and Tomorrow their day and clears a deadline the new date passes", () => {
    expect(dropDates("today", { deadline: "2026-11-19" }, none, TODAY)).toEqual(
      { due_date: TODAY, deadline_date: null },
    );
    expect(
      dropDates("tomorrow", { deadline: "2026-11-30" }, none, TODAY),
    ).toEqual({ due_date: "2026-11-22", deadline_date: "2026-11-30" });
  });
  it("takes a neighbour date inside the section, else the section start", () => {
    expect(
      dropDates(
        "week",
        { deadline: null },
        { above: "2026-11-25", below: "2026-11-27" },
        TODAY,
      ).due_date,
    ).toBe("2026-11-25");
    expect(
      dropDates(
        "week",
        { deadline: null },
        { above: "2026-11-20", below: "2026-11-26" },
        TODAY,
      ).due_date,
    ).toBe("2026-11-26");
    expect(dropDates("week", { deadline: null }, none, TODAY).due_date).toBe(
      "2026-11-23",
    );
    expect(
      dropDates(
        "later",
        { deadline: null },
        { above: "2026-11-25", below: null },
        TODAY,
      ).due_date,
    ).toBe("2026-11-29");
  });
  it("clears both dates for No date yet", () => {
    expect(dropDates("none", { deadline: "2026-12-01" }, none, TODAY)).toEqual({
      due_date: null,
      deadline_date: null,
    });
  });
});

describe("placing a dropped task in its bucket's whole order", () => {
  /* the list dropped in shows a, b; c, d are in another urgent list (Overdue, Slipped): the saved order keeps every row, not only the list dropped in */
  const order = ["a", "b", "c", "d"];
  it("goes before the row it landed above, hidden rows kept", () => {
    expect(placeBeside(order, "d", "a", null)).toEqual(["d", "a", "b", "c"]);
  });
  it("goes after the row above when it landed last in its list", () => {
    expect(placeBeside(order, "a", null, "b")).toEqual(["b", "a", "c", "d"]);
  });
  it("takes a task from another bucket, and goes last with no neighbours", () => {
    expect(placeBeside(order, "x", "c", "b")).toEqual([
      "a",
      "b",
      "x",
      "c",
      "d",
    ]);
    expect(placeBeside(order, "x", null, null)).toEqual([...order, "x"]);
  });
});

describe("groceryListText", () => {
  it("lists only what is still needed, by aisle in store order", () => {
    expect(
      groceryListText([
        { name: "Milk", aisle: "Dairy", done: false },
        { name: "Limes", aisle: "Produce", done: false },
        { name: "Bread", aisle: "Bakery", done: true },
      ]),
    ).toBe("Groceries\n\nProduce\n- Limes\n\nDairy\n- Milk\n");
    expect(
      groceryListText([{ name: "Bread", aisle: "Bakery", done: true }]),
    ).toBe("");
  });
});

describe("suggestionTapLog", () => {
  const task = {
    id: "t1",
    title: "Vote in the league round",
    origin_key: "mail:thread-42",
  };

  it("keeps the origin key when a suggestion is dropped, so the next check-in can tell it was dismissed", () => {
    const log = suggestionTapLog("dropped", task, "2026-12-09", "Sam");
    expect(log.kind).toBe("suggestion_dropped");
    expect(log.value).toMatchObject({
      task_id: "t1",
      origin_key: "mail:thread-42",
    });
    expect(validate("logs", log)).toBeNull();
  });

  it("logs a done tap as suggestion_done, with no key for a suggestion that has none", () => {
    const log = suggestionTapLog(
      "done",
      { id: "t2", title: "Water plants" },
      "2026-12-09",
      "Sam",
    );
    expect(log.kind).toBe("suggestion_done");
    expect(log.value).toMatchObject({ origin_key: null });
  });
});
