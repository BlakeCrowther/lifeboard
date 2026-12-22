/* Grow › Lessons (SPEC.md Lessons "Pool" and "Lesson bank"): how full the pool is and the next 14 days, then the bank.
   A shelf of sources sits on top, each with how long it lasts. With All picked the list peeks at each source, the one
   running out first on top; picking a source shows its chapters (episodes, modules) with Remove chapter and Remove
   book; searching lists every matching card, tagged with its source. Any card opens to edit its prompts, move it to
   another source or chapter, remove it (the "dropped" state, so its history stays) or restore it. */
import type { CollectionDoc } from "../../db/schema.ts";
import type { PoolSource } from "../../game/index.ts";
import type { LessonsDeps } from "./lessons-loader.ts";

/* This file loads as its own chunk (lessons-loader.ts), so it takes the page's helpers from the loader instead of
   importing them: a value import of page code would move that code into a second shared chunk. */
let deps: LessonsDeps;
export function initLessons(d: LessonsDeps): void {
  deps = d;
}
const escapeHtml = (v: unknown): string => deps.escapeHtml(v),
  plural = (n: number, w: string): string => deps.plural(n, w),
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
const NO_PART = "";
/** A rung's answer or note as text (both are loose in the schema). */
const text = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? String(v) : "";

const run = () => deps.lessons.run;
const sources = (): Source[] =>
  Object.values(run().sources).sort(
    (a, b) =>
      (a.created_at ?? 0) - (b.created_at ?? 0) || a.id.localeCompare(b.id),
  );
const tintOf = (id: string): string => {
  const k = sources().findIndex((s) => s.id === id);
  return `var(${TINTS[(k < 0 ? 0 : k) % TINTS.length] ?? TINTS[0]})`;
};
const stateOf = (l: Lesson): Exclude<Filter, "all"> =>
  l.state === "dropped"
    ? "removed"
    : l.state === "graduated"
      ? "graduated"
      : l.level > 0
        ? "learning"
        : "new";
const STATE_LABEL: Record<Exclude<Filter, "all">, string> = {
  new: "New",
  learning: "Learning",
  graduated: "Graduated",
  removed: "Removed",
};
const shown = (l: Lesson): boolean =>
  bankView.filter === "all"
    ? l.state !== "dropped"
    : stateOf(l) === bankView.filter;
const byOrder = (a: Lesson, b: Lesson): number =>
  (a.order ?? Infinity) - (b.order ?? Infinity) ||
  (a.created_at ?? 0) - (b.created_at ?? 0) ||
  a.id.localeCompare(b.id);
const lessonsOf = (id: string | null): Lesson[] =>
  Object.values(run().lessons)
    .filter((l) => id == null || l.source_id === id)
    .sort(byOrder);
const partOf = (l: Lesson): string =>
  typeof l["chapter"] === "string" ? l["chapter"].trim() : NO_PART;
/** The answer a card shows beside its prompt: the first recall rung's first answer (a word's meaning, say). */
const answerOf = (l: Lesson): string => {
  const r = l.rungs.find((x) => text(x.answer) !== "");
  return r ? (text(r.answer).split("|")[0] ?? "") : "";
};
const noteOf = (l: Lesson): string => {
  const n = l.rungs[0]?.["note"];
  return typeof n === "string" ? n : "";
};
const matches = (l: Lesson, q: string): boolean =>
  [
    partOf(l),
    ...l.rungs.flatMap((r) => [r.prompt, text(r.answer), text(r["note"])]),
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);

/** How long a source lasts, as a chip: finished, paused, or the day of its last review (hot within two weeks). */
function healthChip(s: Source, p: PoolSource | undefined): string {
  const chip = (text: string, cls = ""): string =>
    `<span class="chip lb-hc${cls}">${escapeHtml(text)}</span>`;
  const status = s.status || "active";
  if (status === "finished" || (p && !p.fresh && !p.learning && p.total))
    return chip("Finished", " done");
  if (status === "paused") return chip("Paused");
  if (!p || p.lastDay == null) return chip("Nothing left", " hot");
  const near = p.lastDay - deps.lessons.today() <= 14;
  return chip(
    `${near ? "Runs dry" : "Until"} ${deps.lessons.when(p.lastDay)}`,
    near ? " hot" : " ok",
  );
}

function shelf(bySource: Record<string, PoolSource>): string {
  const all = Object.values(run().lessons).filter((l) => l.state !== "dropped");
  const allTile = `<button class="lb-tile lb-all" data-act="lb-src" data-id="" aria-pressed="${String(!bankView.sel)}"><span class="lb-tt">All sources</span><span class="small">${plural(sources().length, "source")} · ${plural(all.length, "card")}</span></button>`;
  return `<div class="scroller lb-shelf" role="group" aria-label="Sources">${allTile}${sources()
    .map((s) => {
      const n = lessonsOf(s.id).filter((l) => l.state !== "dropped").length;
      return `<button class="lb-tile" data-act="lb-src" data-id="${escapeHtml(s.id)}" aria-pressed="${String(bankView.sel === s.id)}" style="--c:${tintOf(s.id)}"><span class="lb-cov"><span class="lb-ty">${escapeHtml(s.type)}</span><span class="lb-tt">${escapeHtml(s.title)}</span></span><span class="lb-ti"><span class="small">${plural(n, "lesson")}</span>${healthChip(s, bySource[s.id])}</span></button>`;
    })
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

function row(l: Lesson, tagged: boolean): string {
  const s = run().sources[l.source_id],
    open = bankView.open === l.id,
    answer = answerOf(l),
    note = noteOf(l),
    st = stateOf(l),
    part = partOf(l);
  const tag = tagged
    ? `<span class="lb-tag" style="--c:${tintOf(l.source_id)}">${escapeHtml(s?.title || l.source_id)}${part ? ` · ${escapeHtml(part)}` : ""}</span>`
    : "";
  const side = answer
    ? `<span class="lb-b">${escapeHtml(answer)}${note ? `<i>“${escapeHtml(note)}”</i>` : ""}</span>`
    : "";
  const head = `<button class="lb-l${answer ? " two" : ""}" data-act="lb-open" data-id="${escapeHtml(l.id)}" aria-expanded="${String(open)}"><span class="lb-m">${tag}<span class="lb-f">${escapeHtml(l.rungs[0]?.prompt ?? "")}</span>${!answer && note ? `<i class="lb-n">${escapeHtml(note)}</i>` : ""}</span>${side}<span class="chip lb-st ${st}">${STATE_LABEL[st]}</span></button>`;
  return `<div class="lb-row${open ? " on" : ""}">${head}${open ? editor(l) : ""}</div>`;
}

function editor(l: Lesson): string {
  const id = escapeHtml(l.id),
    s = run().sources[l.source_id];
  const rungs = l.rungs
    .map((r, k) => {
      const f = `lb${String(k)}`;
      return `<label for="${f}p">${escapeHtml(deps.lessons.label(r.format))}</label><textarea id="${f}p" name="p${String(k)}" rows="2">${escapeHtml(r.prompt)}</textarea>${r.answer != null ? `<label for="${f}a">Answer <span class="muted">(alternatives split by |)</span></label><input id="${f}a" name="a${String(k)}" value="${escapeHtml(text(r.answer))}" autocomplete="off">` : ""}`;
    })
    .join("");
  const options = sources()
    .map(
      (x) =>
        `<option value="${escapeHtml(x.id)}"${x.id === l.source_id ? " selected" : ""}>${escapeHtml(x.title)}</option>`,
    )
    .join("");
  const removed = l.state === "dropped";
  return `<form class="lb-ed" data-form="lb-edit" data-id="${id}">${rungs}<div class="lb-two"><span><label for="lbSrc">Source</label><select id="lbSrc" name="src">${options}</select></span><span><label for="lbCh">${partWord(s)}</label><input id="lbCh" name="ch" value="${escapeHtml(partOf(l))}" placeholder="None" autocomplete="off"></span></div><div class="row-btns"><button class="btn sm primary" type="submit">Save</button><button class="btn sm${removed ? "" : " danger"}" type="button" data-act="${removed ? "lb-restore" : "lb-drop"}" data-id="${id}">${removed ? "Restore" : "Remove"}</button><button class="btn sm ghost" type="button" data-act="lb-open" data-id="${id}">Cancel</button></div></form>`;
}

/** The source picked on the shelf: its header, then each chapter with its cards. */
function sourcePage(s: Source, p: PoolSource | undefined): string {
  const ls = lessonsOf(s.id),
    live = ls.filter((l) => l.state !== "dropped"),
    word = partWord(s),
    ladder = s.ladder.map(deps.lessons.label).join(" → ");
  const meta = [s.author, ladder, plural(live.length, "lesson")]
    .filter(Boolean)
    .map((x) => escapeHtml(x))
    .join(" · ");
  let h = `<div class="lb-sh" style="--c:${tintOf(s.id)}"><span class="lb-sw" aria-hidden="true"></span><span class="lb-m"><b class="lb-st2">${escapeHtml(s.title)}</b><span class="small muted">${meta}</span></span>${healthChip(s, p)}${live.length ? `<button class="btn sm danger" data-act="lb-drop-src" data-id="${escapeHtml(s.id)}">Remove ${s.type === "book" ? "book" : "source"}</button>` : ""}</div>`;
  const rows = ls.filter(shown),
    parts = [...new Set(rows.map(partOf))];
  for (const part of parts) {
    const inPart = rows.filter((l) => partOf(l) === part),
      live = inPart.filter((l) => l.state !== "dropped").length;
    if (part || parts.length > 1)
      h += `<div class="lb-gh"><span class="lb-k">${escapeHtml(part || `No ${word.toLowerCase()}`)} · ${String(inPart.length)}</span>${part && live ? `<button class="btn sm ghost danger" data-act="lb-drop-ch" data-id="${escapeHtml(s.id)}" data-val="${escapeHtml(part)}">Remove ${word.toLowerCase()}</button>` : ""}</div>`;
    h += inPart.map((l) => row(l, false)).join("");
  }
  return h + (rows.length ? "" : '<p class="empty">Nothing here.</p>');
}

/** All sources: each one's header and a peek at its next cards, the one running out first on top. */
function overview(bySource: Record<string, PoolSource>): string {
  const last = (s: Source): number =>
    (s.status || "active") === "active"
      ? (bySource[s.id]?.lastDay ?? Infinity)
      : Infinity;
  const order: Record<Sort, (a: Source, b: Source) => number> = {
    dry: (a, b) => last(a) - last(b),
    size: (a, b) => lessonsOf(b.id).length - lessonsOf(a.id).length,
    az: (a, b) => a.title.localeCompare(b.title),
  };
  return sources()
    .sort(order[bankView.sort])
    .map((s) => {
      const rows = lessonsOf(s.id)
        .filter(shown)
        .sort((a, b) => a.due.localeCompare(b.due));
      if (!rows.length && bankView.filter !== "all") return "";
      const more = rows.length - 2;
      return `<button class="lb-sr" data-act="lb-src" data-id="${escapeHtml(s.id)}" style="--c:${tintOf(s.id)}"><span class="lb-sw" aria-hidden="true"></span><b>${escapeHtml(s.title)}</b>${healthChip(s, bySource[s.id])}${deps.icon("chevR", 16)}</button>${rows
        .slice(0, 2)
        .map((l) => row(l, false))
        .join(
          "",
        )}${more > 0 ? `<button class="link lb-more" data-act="lb-src" data-id="${escapeHtml(s.id)}">See ${plural(more, "more card")}</button>` : ""}`;
    })
    .join("");
}

function bank(): string {
  const p = deps.lessons.pool(),
    q = bankView.query.trim().toLowerCase(),
    s = bankView.sel ? run().sources[bankView.sel] : undefined;
  if (bankView.sel && !s) bankView.sel = null;
  let list: string;
  if (q) {
    const hits = lessonsOf(bankView.sel)
      .filter(shown)
      .filter((l) => matches(l, q));
    list = `<p class="small muted">${plural(hits.length, "match")}${s ? ` in ${escapeHtml(s.title)}` : ""}</p>${hits.map((l) => row(l, true)).join("")}`;
  } else list = s ? sourcePage(s, p.bySource[s.id]) : overview(p.bySource);
  return `<section class="lb" aria-label="Lesson bank"><h3 class="les-t">Lesson bank</h3>${shelf(p.bySource)}<div class="card pad lb-card"><input id="lbQ" class="msearch" type="search" placeholder="Search every lesson and word" aria-label="Search lessons" value="${escapeHtml(bankView.query)}">${chips()}${list || '<p class="empty">No lessons yet. Tell Claude “make lessons from …” with a book, video or article.</p>'}</div></section>`;
}

/** Grow › Lessons: the pool's health and next 14 days, then the bank. */
export function lessonsBody(): string {
  const L = deps.lessons;
  void L.listen();
  if (L.run.loaded !== 3)
    return '<div class="card pad" style="margin-top:14px"><p class="empty">Loading lessons…</p></div>';
  const p = L.pool();
  const title =
    p.lastDay == null
      ? "No lessons waiting"
      : `Lessons ${p.low ? "run dry after" : "until"} ${L.when(p.lastDay)}`;
  const health = `<section class="card pad les-health${p.low ? " low" : ""}" aria-label="Pool health"><p class="dio-k">${p.low ? "Running low" : "Pool"}</p><h3 class="dio-h">${escapeHtml(title)}</h3><p class="les-pl">${escapeHtml(L.line(p))} The next 7 days fill ${String(p.weekCards)} of ${String(7 * p.capacity)} card slots.</p><p class="les-pl">${L.hint}</p></section>`;
  const summary = `${L.counts(p)}<p class="les-pl muted">${plural(p.reviewsLeft, "review")} left before every lesson graduates.</p>`;
  const chart = `<section class="card pad" aria-label="Cards due, next 14 days"><div class="les-ch2"><h3 class="les-t">Cards due, next 14 days</h3><span class="les-sub">room for ${String(p.capacity)} a day</span></div>${L.days(p, 14)}<p class="les-sub">The dashed line is a full day: every feeding's cards.</p></section>`;
  return `<div class="les-grow"><div class="les-col">${health}${summary}</div><div class="les-col">${chart}</div></div>${bank()}`;
}

/** Writes lessons' new bodies (and shows them at once); a failed write says so. */
async function save(
  changed: Lesson[],
  done: string,
  undo?: () => void,
): Promise<void> {
  const r = run();
  r.lessons = {
    ...r.lessons,
    ...Object.fromEntries(changed.map((l) => [l.id, l])),
  };
  render();
  try {
    const db = await deps.useDb();
    if (!db) throw new Error("no db");
    for (const { id, ...body } of changed) {
      const why = deps.validate("lessons", body);
      if (why) throw new Error(why);
      await db.collection("lessons").doc(id).set(body);
    }
    deps.toast(done, undo);
  } catch (e) {
    console.warn("[lessons] save failed", e);
    deps.toast("Could not save that. Try again.");
  }
}
/** Moves lessons to a state, with an undo that puts each one back. */
function setState(ls: Lesson[], state: Lesson["state"], done: string): void {
  const was = ls.map((l) => ({ ...l }));
  const moved = ls
    .filter((l) => l.state !== state)
    .map((l) => ({ ...l, state }));
  if (!moved.length) return;
  bankView.open = null;
  void save(moved, done, () => void save(was, "Put back"));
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
      if (l) setState([l], "dropped", "Lesson removed");
      return;
    case "lb-restore":
      if (l) setState([l], "active", "Lesson restored");
      return;
    case "lb-drop-ch": {
      const ls = lessonsOf(id).filter(
        (x) => partOf(x) === val && x.state !== "dropped",
      );
      setState(
        ls,
        "dropped",
        `${plural(ls.length, "lesson")} removed from ${val}`,
      );
      return;
    }
    case "lb-drop-src": {
      const ls = lessonsOf(id).filter((x) => x.state !== "dropped");
      setState(
        ls,
        "dropped",
        `${plural(ls.length, "lesson")} removed from ${run().sources[id]?.title ?? "the source"}`,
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
    const prompt = field(`p${String(k)}`) || r.prompt,
      next = { ...r, prompt };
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
    next.source_id === l.source_id
      ? "Lesson saved"
      : `Moved to ${run().sources[next.source_id]?.title ?? "that source"}`,
  );
}
