/* Grow › Lessons (SPEC.md Lessons "Pool" and "Lesson bank"): how full the pool is and the next 14 days, then the bank.
   A shelf of sources sits on top, each with how long it lasts. With All picked the list peeks at each source, the one
   running out first on top; picking a source shows its chapters (episodes, modules) with Remove chapter and Remove
   book; searching lists every matching card, tagged with its source. Any card opens to edit its prompts, move it to
   another source or chapter, remove it (the "dropped" state, so its history stays) or restore it. */
import type { CollectionDoc } from "../../db/schema.ts";
import type { PoolSource, PoolStats } from "../../game/index.ts";
import type { LessonsDeps } from "./lessons-loader.ts";

/* This file loads as its own chunk (lessons-loader.ts), so it takes the page's helpers from the loader instead of
   importing them: a value import of page code would move that code into a second shared chunk. */
let deps: LessonsDeps;
export function initLessons(d: LessonsDeps): void {
  deps = d;
}
const escapeHtml = (v: unknown): string => deps.escapeHtml(v),
  plural = (n: number, w: string): string => deps.plural(n, w),
  text = (v: unknown): string => deps.textOf(v),
  render = (): void => {
    deps.render();
  };

type Lesson = CollectionDoc<"lessons"> & { id: string };
type Source = CollectionDoc<"sources"> & { id: string };
type Filter = "all" | "new" | "learning" | "graduated" | "removed";
type Sort = "dry" | "size" | "az";

export const bankView = {
  /** the picked source's id, null for All sources */
  sel: null as string | null,
  filter: "all" as Filter,
  sort: "dry" as Sort,
  query: "",
  /** the card open for editing */
  open: null as string | null,
};

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["new", "New"],
  ["learning", "Learning"],
  ["graduated", "Graduated"],
  ["removed", "Removed"],
];
const LABEL = Object.fromEntries(FILTERS) as Record<Filter, string>;
/* a card's state chip: the board's own chip tints */
const STATE_CHIP: Record<Exclude<Filter, "all">, string> = {
  new: " hot",
  learning: "",
  graduated: " gok",
  removed: " lb-gone",
};
const SORTS: [Sort, string][] = [
  ["dry", "Runs out first"],
  ["size", "Most lessons"],
  ["az", "A–Z"],
];
/* source colours come from the theme's area accents, so every theme already has them */
const TINTS = [
  "--a-goals",
  "--a-hobbies",
  "--a-plan",
  "--a-health",
  "--a-home",
  "--a-money",
  "--a-lists",
  "--a-today",
] as const;
/** What a source's parts are called. */
const partWord = (s: Source | undefined): string =>
  s && ["podcast", "video", "talk"].includes(s.type)
    ? "Episode"
    : s?.type === "course"
      ? "Module"
      : "Chapter";

const run = () => deps.lessons.lessonRun;
const live = (ls: Lesson[]): Lesson[] =>
  ls.filter((l) => l.state !== "dropped");
const stateOf = (l: Lesson): Exclude<Filter, "all"> =>
  l.state === "dropped"
    ? "removed"
    : l.state === "graduated"
      ? "graduated"
      : l.level > 0
        ? "learning"
        : "new";
const shown = (l: Lesson): boolean =>
  bankView.filter === "all"
    ? l.state !== "dropped"
    : stateOf(l) === bankView.filter;
const byOrder = (a: Lesson, b: Lesson): number =>
  (a.order ?? Infinity) - (b.order ?? Infinity) ||
  (a.created_at ?? 0) - (b.created_at ?? 0) ||
  a.id.localeCompare(b.id);
const partOf = (l: Lesson): string => text(l["chapter"]).trim();
/** The answer a card shows beside its prompt: the first answer a rung has (a word's meaning, say), first alternative. */
const answerOf = (l: Lesson): string =>
  text(l.rungs.find((r) => text(r.answer))?.answer).split("|")[0] ?? "";
const noteOf = (l: Lesson): string => text(l.rungs[0]?.["note"]);
const matches = (l: Lesson, q: string): boolean =>
  [
    partOf(l),
    ...l.rungs.flatMap((r) => [r.prompt, text(r.answer), text(r["note"])]),
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
/** Groups items by a key, keeping their order. */
function groupBy<T>(items: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of items) {
    const k = key(x),
      list = out.get(k);
    if (list) list.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/** What one render needs, worked out once: the pool, the sources in shelf order, and each source's lessons. */
interface Ctx {
  pool: PoolStats;
  sources: Source[];
  tint: Map<string, string>;
  bySource: Map<string, Lesson[]>;
}
function context(): Ctx {
  const sources = Object.values(run().sources).sort(
    (a, b) =>
      (a.created_at ?? 0) - (b.created_at ?? 0) || a.id.localeCompare(b.id),
  );
  return {
    pool: deps.lessons.poolNow(),
    sources,
    tint: new Map(
      sources.map((s, k) => [
        s.id,
        `var(${TINTS[k % TINTS.length] ?? TINTS[0]})`,
      ]),
    ),
    bySource: groupBy(
      Object.values(run().lessons).sort(byOrder),
      (l) => l.source_id,
    ),
  };
}
const lessonsOf = (c: Ctx, id: string | null): Lesson[] =>
  id == null ? [...c.bySource.values()].flat() : (c.bySource.get(id) ?? []);
const tintOf = (c: Ctx, id: string): string =>
  c.tint.get(id) ?? `var(${TINTS[0]})`;

/** How long a source lasts, as a chip: finished, paused, or the day of its last review (hot within two weeks). */
function healthChip(s: Source, p: PoolSource | undefined): string {
  const chip = (label: string, cls = ""): string =>
    `<span class="chip${cls}">${escapeHtml(label)}</span>`;
  const status = s.status || "active";
  if (p && p.total && p.dropped === p.total) return chip("Removed");
  if (status === "finished" || (p && !p.fresh && !p.learning && p.graduated))
    return chip("Finished");
  if (status === "paused") return chip("Paused");
  if (!p || p.lastDay == null) return chip("Nothing left", " hot");
  const near = p.lastDay - deps.lessons.todayNumber() <= 14;
  return chip(
    `${near ? "Runs dry" : "Until"} ${deps.lessons.whenDay(p.lastDay)}`,
    near ? " hot" : " gok",
  );
}

function shelf(c: Ctx): string {
  const allTile = `<button class="lb-tile lb-all" data-act="lb-src" data-id="" aria-pressed="${String(!bankView.sel)}"><span class="lb-tt">All sources</span><span class="small">${plural(c.sources.length, "source")} · ${plural(live(lessonsOf(c, null)).length, "card")}</span></button>`;
  return `<div class="scroller lb-shelf" role="group" aria-label="Sources">${allTile}${c.sources
    .map(
      (s) =>
        `<button class="lb-tile" data-act="lb-src" data-id="${escapeHtml(s.id)}" aria-pressed="${String(bankView.sel === s.id)}" style="--c:${tintOf(c, s.id)}"><span class="lb-cov"><span class="lb-ty">${escapeHtml(s.type)}</span><span class="lb-tt">${escapeHtml(s.title)}</span></span><span class="lb-ti"><span class="small">${plural(live(lessonsOf(c, s.id)).length, "lesson")}</span>${healthChip(s, c.pool.bySource[s.id])}</span></button>`,
    )
    .join("")}</div>`;
}

function chips(): string {
  const seg = (act: string, val: string, on: boolean, label: string): string =>
    `<button class="seg" data-act="${act}" data-val="${val}" aria-pressed="${String(on)}">${label}</button>`;
  const states = FILTERS.map(([f, label]) =>
    seg("lb-filter", f, bankView.filter === f, label),
  ).join("");
  const sorts =
    bankView.sel || bankView.query
      ? ""
      : `<span class="lb-sl small muted">Sort</span>${SORTS.map(([s, label]) => seg("lb-sort", s, bankView.sort === s, label)).join("")}`;
  return `<div class="lb-chips" role="group" aria-label="Show">${states}${sorts}</div>`;
}

function row(c: Ctx, l: Lesson, tagged: boolean): string {
  const s = run().sources[l.source_id],
    open = bankView.open === l.id,
    answer = answerOf(l),
    note = noteOf(l),
    st = stateOf(l),
    part = partOf(l);
  const tag = tagged
    ? `<span class="lb-tag" style="--c:${tintOf(c, l.source_id)}">${escapeHtml(s?.title || l.source_id)}${part ? ` · ${escapeHtml(part)}` : ""}</span>`
    : "";
  const side = answer
    ? `<span class="lb-b">${escapeHtml(answer)}${note ? `<i>“${escapeHtml(note)}”</i>` : ""}</span>`
    : "";
  const head = `<button class="lb-l${answer ? " two" : ""}" data-act="lb-open" data-id="${escapeHtml(l.id)}" aria-expanded="${String(open)}"><span class="lb-m">${tag}<span class="lb-f">${escapeHtml(l.rungs[0]?.prompt ?? "")}</span>${!answer && note ? `<i class="lb-n">${escapeHtml(note)}</i>` : ""}</span>${side}<span class="chip lb-st${STATE_CHIP[st]}">${LABEL[st]}</span></button>`;
  return `<div class="lb-row">${head}${open ? editor(c, l) : ""}</div>`;
}

function editor(c: Ctx, l: Lesson): string {
  const id = escapeHtml(l.id);
  const field = (label: string, control: string): string =>
    `<label class="fld"><span>${label}</span>${control}</label>`;
  const rungs = l.rungs
    .map(
      (r, k) =>
        field(
          escapeHtml(deps.lessons.formatLabel(r.format)),
          `<textarea name="p${String(k)}" rows="2">${escapeHtml(r.prompt)}</textarea>`,
        ) +
        (r.answer != null
          ? field(
              "Answer (alternatives split by |)",
              `<input name="a${String(k)}" value="${escapeHtml(text(r.answer))}" autocomplete="off">`,
            )
          : ""),
    )
    .join("");
  const options = c.sources
    .map(
      (x) =>
        `<option value="${escapeHtml(x.id)}"${x.id === l.source_id ? " selected" : ""}>${escapeHtml(x.title)}</option>`,
    )
    .join("");
  const removed = l.state === "dropped";
  return `<form class="lb-ed" data-form="lb-edit" data-id="${id}">${rungs}<div class="two">${field("Source", `<select name="src">${options}</select>`)}${field(partWord(run().sources[l.source_id]), `<input name="ch" value="${escapeHtml(partOf(l))}" placeholder="None" autocomplete="off">`)}</div><div class="row-btns"><button class="btn sm primary" type="submit">Save</button><button class="btn sm${removed ? "" : " danger"}" type="button" data-act="${removed ? "lb-restore" : "lb-drop"}" data-id="${id}">${removed ? "Restore" : "Remove"}</button><button class="btn sm ghost" type="button" data-act="lb-open" data-id="${id}">Cancel</button></div></form>`;
}

/** The source picked on the shelf: its header, then each chapter with its cards. */
function sourcePage(c: Ctx, s: Source): string {
  const ls = lessonsOf(c, s.id),
    count = live(ls).length,
    word = partWord(s);
  const meta = [
    s.author,
    s.ladder.map(deps.lessons.formatLabel).join(" → "),
    plural(count, "lesson"),
  ]
    .filter(Boolean)
    .map((x) => escapeHtml(x))
    .join(" · ");
  let h = `<div class="lb-sh" style="--c:${tintOf(c, s.id)}"><span class="lb-sw" aria-hidden="true"></span><span class="lb-m"><b class="lb-st2">${escapeHtml(s.title)}</b><span class="small muted">${meta}</span></span>${healthChip(s, c.pool.bySource[s.id])}${count ? `<button class="btn sm danger" data-act="lb-drop-all" data-id="${escapeHtml(s.id)}">Remove ${s.type === "book" ? "book" : "source"}</button>` : ""}</div>`;
  const parts = groupBy(ls.filter(shown), partOf);
  for (const [part, inPart] of parts) {
    if (part || parts.size > 1)
      h += `<div class="lb-gh"><span class="dio-k">${escapeHtml(part || `No ${word.toLowerCase()}`)} · ${String(inPart.length)}</span>${part && live(inPart).length ? `<button class="btn sm ghost danger" data-act="lb-drop-all" data-id="${escapeHtml(s.id)}" data-val="${escapeHtml(part)}">Remove ${word.toLowerCase()}</button>` : ""}</div>`;
    h += inPart.map((l) => row(c, l, false)).join("");
  }
  return h + (parts.size ? "" : '<p class="empty">Nothing here.</p>');
}

/** All sources: each one's header and a peek at its next cards, the one running out first on top. */
function overview(c: Ctx): string {
  const last = (s: Source): number =>
    (s.status || "active") === "active"
      ? (c.pool.bySource[s.id]?.lastDay ?? Infinity)
      : Infinity;
  const size = (s: Source): number => lessonsOf(c, s.id).length;
  const order: Record<Sort, (a: Source, b: Source) => number> = {
    dry: (a, b) => last(a) - last(b),
    size: (a, b) => size(b) - size(a),
    az: (a, b) => a.title.localeCompare(b.title),
  };
  return [...c.sources]
    .sort(order[bankView.sort])
    .map((s) => {
      const rows = lessonsOf(c, s.id)
        .filter(shown)
        /* the next cards up: graduated ones (whose last due day stays behind) after the rest */
        .sort(
          (a, b) =>
            Number(a.state === "graduated") - Number(b.state === "graduated") ||
            a.due.localeCompare(b.due),
        );
      if (!rows.length && bankView.filter !== "all") return "";
      const id = escapeHtml(s.id),
        more = rows.length - 2;
      return `<button class="lb-sr" data-act="lb-src" data-id="${id}" style="--c:${tintOf(c, s.id)}"><span class="lb-sw" aria-hidden="true"></span><b>${escapeHtml(s.title)}</b>${healthChip(s, c.pool.bySource[s.id])}${deps.icon("chevR", 16)}</button>${rows
        .slice(0, 2)
        .map((l) => row(c, l, false))
        .join(
          "",
        )}${more > 0 ? `<button class="link lb-more" data-act="lb-src" data-id="${id}">See ${plural(more, "more card")}</button>` : ""}`;
    })
    .join("");
}

function bank(c: Ctx): string {
  const q = bankView.query.trim().toLowerCase(),
    s = bankView.sel ? run().sources[bankView.sel] : undefined;
  if (bankView.sel && !s) bankView.sel = null;
  let list: string;
  if (q) {
    const hits = lessonsOf(c, bankView.sel)
      .filter(shown)
      .filter((l) => matches(l, q));
    list = `<p class="small muted">${plural(hits.length, "match")}${s ? ` in ${escapeHtml(s.title)}` : ""}</p>${hits.map((l) => row(c, l, true)).join("")}`;
  } else list = s ? sourcePage(c, s) : overview(c);
  return `<section class="lb" aria-label="Lesson bank"><h3 class="les-t">Lesson bank</h3>${shelf(c)}<div class="card pad lb-card"><input id="lbQ" class="msearch" type="search" placeholder="Search every lesson and word" aria-label="Search lessons" value="${escapeHtml(bankView.query)}">${chips()}${list || '<p class="empty">No lessons yet. Tell Claude “make lessons from …” with a book, video or article.</p>'}</div></section>`;
}

/** Grow › Lessons: the pool's health and next 14 days, then the bank. Undefined until the lessons are in. */
export function lessonsBody(): string | undefined {
  const L = deps.lessons;
  void L.listenLessons();
  if (L.lessonRun.loaded !== 3) return undefined;
  const c = context(),
    p = c.pool;
  const title =
    p.lastDay == null
      ? "No lessons waiting"
      : `Lessons ${p.low ? "run dry after" : "until"} ${L.whenDay(p.lastDay)}`;
  const health = `<section class="card pad les-health${p.low ? " low" : ""}" aria-label="Pool health"><p class="dio-k">${p.low ? "Running low" : "Pool"}</p><h3 class="dio-h">${escapeHtml(title)}</h3><p class="les-pl">${escapeHtml(L.poolLine(p))} The next 7 days fill ${String(p.weekCards)} of ${String(7 * p.capacity)} card slots.</p><p class="les-pl">${L.ADD_HINT}</p></section>`;
  const summary = `${L.poolCounts(p)}<p class="les-pl muted">${plural(p.reviewsLeft, "review")} left before every lesson graduates.</p>`;
  const chart = `<section class="card pad" aria-label="Cards due, next 14 days"><div class="les-ch2"><h3 class="les-t">Cards due, next 14 days</h3><span class="les-sub">room for ${String(p.capacity)} a day</span></div>${L.poolDays(p, 14)}<p class="les-sub">The dashed line is a full day: every feeding's cards.</p></section>`;
  return `<div class="les-grow"><div class="les-col">${health}${summary}</div><div class="les-col">${chart}</div></div>${bank(c)}`;
}

/** Writes lessons' new bodies and shows them at once. Each write stands alone, so any that fail go back to how they
   were (on screen too) and say so; the toast's Undo writes back the ones that saved. */
async function save(
  after: Lesson[],
  before: Lesson[],
  done: string,
  undoable = true,
): Promise<void> {
  const r = run(),
    put = (ls: Lesson[]): void => {
      r.lessons = {
        ...r.lessons,
        ...Object.fromEntries(ls.map((l) => [l.id, l])),
      };
    };
  put(after);
  render();
  const db = await deps.useDb();
  const results = await Promise.allSettled(
    after.map(async ({ id, ...body }) => {
      const why = deps.validate("lessons", body);
      if (why) throw Object.assign(new Error(why), { code: "invalid_doc" });
      if (!db) throw new Error("no db");
      await db.collection("lessons").doc(id).set(body);
    }),
  );
  const failed = new Set(
    after.flatMap((l, k) => (results[k]?.status === "rejected" ? [l.id] : [])),
  );
  const failure = results.find((x) => x.status === "rejected");
  if (failure) {
    put(before.filter((l) => failed.has(l.id)));
    render();
  }
  if (failed.size === after.length) {
    deps.showSaveError(failure?.reason);
    return;
  }
  const saved = (ls: Lesson[]): Lesson[] => ls.filter((l) => !failed.has(l.id));
  if (failure) console.error("[lifeboard] write failed", failure.reason);
  deps.toast(
    failed.size
      ? `${done}, but ${plural(failed.size, "lesson")} didn't save. Try again.`
      : done,
    undoable
      ? () => void save(saved(before), saved(after), "Put back", false)
      : undefined,
  );
}
/** Removes lessons (noting a graduated one, so Restore can put it back as graduated) or restores them. */
function setDropped(ls: Lesson[], drop: boolean, done: string): void {
  const moving = ls.filter((l) => (l.state === "dropped") !== drop);
  if (!moving.length) return;
  bankView.open = null;
  const after = moving.map((l): Lesson => {
    const { dropped_from: from, ...rest } = l;
    return drop
      ? {
          ...rest,
          state: "dropped",
          ...(l.state === "graduated" ? { dropped_from: "graduated" } : {}),
        }
      : { ...rest, state: from === "graduated" ? "graduated" : "active" };
  });
  void save(after, moving, done);
}

export function lessonsClick(act: string, el: HTMLElement): void {
  const id = el.dataset["id"] ?? "",
    val = el.dataset["val"] ?? "",
    l = run().lessons[id];
  switch (act) {
    case "lb-src":
      bankView.sel = id && bankView.sel !== id ? id : null;
      bankView.open = null;
      bankView.query = "";
      break;
    case "lb-filter":
      bankView.filter = val as Filter;
      break;
    case "lb-sort":
      bankView.sort = val as Sort;
      break;
    case "lb-open":
      bankView.open = bankView.open === id ? null : id;
      break;
    case "lb-drop":
    case "lb-restore": {
      const drop = act === "lb-drop";
      if (l) setDropped([l], drop, drop ? "Lesson removed" : "Lesson restored");
      return;
    }
    case "lb-drop-all": {
      /* a whole chapter (data-val) or the whole source */
      const ls = live(Object.values(run().lessons)).filter(
        (x) => x.source_id === id && (!val || partOf(x) === val),
      );
      setDropped(
        ls,
        true,
        `${plural(ls.length, "lesson")} removed from ${val || run().sources[id]?.title || "the source"}`,
      );
      return;
    }
    default:
      return;
  }
  render();
}

export function lessonsSearch(value: string): void {
  bankView.query = value;
  bankView.open = null;
  const at = (document.getElementById("lbQ") as HTMLInputElement | null)
    ?.selectionStart;
  render();
  const input = document.getElementById("lbQ") as HTMLInputElement | null;
  if (input) {
    input.focus();
    if (at != null) input.setSelectionRange(at, at);
  }
}

/** The edit form: each rung's prompt (and answer), the source and the chapter. */
export function lessonsSubmit(form: HTMLFormElement): void {
  const l = run().lessons[form.dataset["id"] ?? ""];
  if (!l) return;
  const field = (name: string): string =>
    form
      .querySelector<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >(`[name=${name}]`)
      ?.value.trim() ?? "";
  const rungs = l.rungs.map((r, k) => {
    const next = { ...r, prompt: field(`p${String(k)}`) || r.prompt };
    if (r.answer != null) next.answer = field(`a${String(k)}`) || r.answer;
    return next;
  });
  const src = field("src"),
    chapter = field("ch");
  const next: Lesson = {
    ...l,
    rungs,
    source_id: run().sources[src] ? src : l.source_id,
  };
  if (chapter) next["chapter"] = chapter;
  else delete next["chapter"];
  bankView.open = null;
  void save(
    [next],
    [l],
    next.source_id === l.source_id
      ? "Lesson saved"
      : `Moved to ${run().sources[next.source_id]?.title ?? "that source"}`,
  );
}
