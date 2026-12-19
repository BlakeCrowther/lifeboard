/* Grow › Memory: Claude's memory as the memory-sync skill last copied it into memory_notes, with Notes (a list by
   store and a reader), Map (links between notes, clustered by store) and Review (cleanup ideas from the weekly memory
   review and the owner's own edit requests, both in memory_suggestions). The page never reads memory itself: a run
   that can reach a store applies what is asked here. Listened to only while the view is open. */
import type { CollectionDoc } from "../../db/schema.ts";
import {
  buildGraph,
  compareStores,
  layoutMap,
  neighbourRing,
  neighboursOf,
  storeLabel,
  type MapLayout,
  type MemoryGraph,
  type MemoryNote,
} from "../../memory/index.ts";
import type { MemoryDeps } from "./memory-loader.ts";

/* This file loads as its own chunk (memory-loader.ts), so it takes the page's helpers from the loader instead of
   importing them: a value import of page code would move that code into a second shared chunk. */
let deps: MemoryDeps;
export function initMemory(d: MemoryDeps): void {
  deps = d;
}
const escapeHtml = (v: unknown): string => deps.escapeHtml(v),
  plural = (n: number, w: string): string => deps.plural(n, w),
  icon = (name: string, size?: number): string => deps.icon(name, size),
  render = (): void => {
    deps.render();
  },
  scheduleRender = (): void => {
    deps.scheduleRender();
  },
  toast = (m: string, undo?: () => void): void => {
    deps.toast(m, undo);
  },
  useDb = () => deps.useDb(),
  validate = (c: "memory_notes" | "memory_suggestions", b: unknown) =>
    deps.validate(c, b);

type Suggestion = CollectionDoc<"memory_suggestions"> & { id: string };
type MemView = "notes" | "map" | "review";

const DAY = 864e5,
  OLD_AFTER = 7 * DAY;
/* store colours come from the theme's area accents, so every theme already has them */
const STORE_TINTS = [
  "--a-goals",
  "--a-plan",
  "--a-hobbies",
  "--a-health",
  "--a-home",
  "--a-money",
  "--a-lists",
  "--a-today",
] as const;

export const memoryRun = {
  notes: [] as MemoryNote[],
  suggestions: [] as Suggestion[],
  /** bit 1: notes delivered, bit 2: suggestions delivered */
  loaded: 0,
  failed: false,
  graph: null as MemoryGraph | null,
  layout: null as MapLayout | null,
};
export const memoryView = {
  view: "notes" as MemView,
  /** the picked note's id, kept across the three views */
  sel: null as string | null,
  /** phone only: the reader is open over the list */
  reading: false,
  query: "",
  onlyReview: false,
  collapsed: {} as Record<string, boolean>,
  /** map: the store zoomed to, only the picked note's neighbours, and the visible box */
  focus: null as string | null,
  neigh: false,
  box: null as { x: number; y: number; w: number; h: number } | null,
  /** the reader's Suggest an edit box is open */
  suggesting: false,
};

let listening = false;
function listen(): void {
  if (listening) return;
  listening = true;
  void (async () => {
    try {
      const db = await useDb();
      if (!db) {
        memoryRun.failed = true;
        scheduleRender();
        return;
      }
      db.collection("memory_notes").onSnapshot(
        (snap) => {
          memoryRun.notes = snap.docs.flatMap((d) => {
            const b = d.data();
            if (validate("memory_notes", b)) return [];
            const n = b as CollectionDoc<"memory_notes">;
            return [
              {
                id: d.id,
                store: n.store,
                path: n.path,
                title: n.title || n.path,
                body: n.body ?? null,
                kind: n.kind === "casual" ? "casual" : "memory",
                links: n.links ?? null,
                updated: n.updated ?? null,
                syncedAt: n.synced_at ?? null,
              } satisfies MemoryNote,
            ];
          });
          memoryRun.graph = buildGraph(memoryRun.notes);
          memoryRun.layout = null;
          memoryRun.loaded |= 1;
          scheduleRender();
        },
        () => {
          memoryRun.failed = true;
          scheduleRender();
        },
      );
      db.collection("memory_suggestions").onSnapshot(
        (snap) => {
          memoryRun.suggestions = snap.docs.flatMap((d) => {
            const b = d.data();
            return validate("memory_suggestions", b)
              ? []
              : [{ id: d.id, ...(b as CollectionDoc<"memory_suggestions">) }];
          });
          memoryRun.loaded |= 2;
          scheduleRender();
        },
        () => undefined,
      );
    } catch {
      memoryRun.failed = true;
      scheduleRender();
    }
  })();
}

/* ---------- reading the snapshot ---------- */
const stores = (): string[] =>
  [...new Set(memoryRun.notes.map((n) => n.store))].sort(compareStores);
const tintOf = (store: string): string =>
  `var(${STORE_TINTS[Math.max(0, stores().indexOf(store)) % STORE_TINTS.length] ?? "--accent"})`;
const noteById = (id: string | null): MemoryNote | undefined =>
  id ? memoryRun.graph?.byId.get(id) : undefined;
const noteAt = (store: string, path: string): MemoryNote | undefined =>
  memoryRun.notes.find((n) => n.store === store && n.path === path);
const openIdeas = (): Suggestion[] =>
  memoryRun.suggestions
    .filter((s) => s.kind === "cleanup" && s.status === "open")
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
const myEdits = (): Suggestion[] =>
  memoryRun.suggestions
    .filter((s) => s.kind === "edit")
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
const pathsOf = (s: Suggestion): string[] => [
  s.path,
  ...(s.detail?.paths ?? []).filter((p) => p !== s.path),
];
const ideasFor = (n: MemoryNote): Suggestion[] =>
  openIdeas().filter((s) => s.store === n.store && pathsOf(s).includes(n.path));
const editsFor = (n: MemoryNote): Suggestion[] =>
  myEdits().filter(
    (s) =>
      s.store === n.store &&
      s.path === n.path &&
      (s.status === "open" || s.status === "kept"),
  );
const syncedAt = (store: string): number =>
  Math.max(
    0,
    ...memoryRun.notes
      .filter((n) => n.store === store)
      .map((n) => n.syncedAt ?? 0),
  );
function ago(ms: number | null): string {
  if (!ms) return "never";
  const d = Date.now() - ms;
  if (d < 36e5) return `${String(Math.max(1, Math.round(d / 6e4)))} min ago`;
  if (d < DAY) return `${String(Math.round(d / 36e5))} h ago`;
  const days = Math.round(d / DAY);
  return days === 1 ? "yesterday" : `${String(days)} days ago`;
}
const IDEA_LABEL: Record<string, string> = {
  duplicate: "Duplicate",
  contradiction: "Disagrees",
  stale: "Out of date",
};
/** Which run can apply a change to a store. */
const whoApplies = (store: string): string =>
  store.startsWith("claude-code:")
    ? "the next Claude Code run on your computer"
    : "the next Claude chat or task that syncs memory";

/* ---------- pieces ---------- */
const dot = (n: MemoryNote): string =>
  `<span class="mdot${n.kind === "casual" ? " casual" : ""}${n.body === null ? " locked" : ""}" style="--c:${tintOf(n.store)}" aria-hidden="true"></span>`;

function noteRow(n: MemoryNote): string {
  const ideas = ideasFor(n).length,
    edits = editsFor(n).length;
  return `<button class="mrow" data-act="mem-open" data-id="${escapeHtml(n.id)}"${memoryView.sel === n.id ? ' aria-current="true"' : ""}>${dot(n)}<span class="mt"><span class="mtt">${escapeHtml(n.title)}</span><span class="mtp">${escapeHtml(n.path)}</span></span>${n.body === null ? '<span class="mtag lock">Title only</span>' : ""}${n.kind === "casual" ? '<span class="mtag">Casual</span>' : ""}${ideas ? `<span class="mtag idea">${plural(ideas, "idea")}</span>` : ""}${edits ? '<span class="mtag">Edit asked</span>' : ""}</button>`;
}

function listPane(): string {
  const q = memoryView.query.trim().toLowerCase(),
    ideas = openIdeas().length;
  const withReview = memoryRun.notes.filter(
    (n) => ideasFor(n).length || editsFor(n).length,
  ).length;
  let h = "";
  if (ideas)
    h += `<div class="card mban"><p><b>${plural(ideas, "cleanup idea")}</b> from Claude's weekly memory review.</p><button class="btn sm" data-act="mem-view" data-val="review">Review</button></div>`;
  h += `<input id="memQ" class="msearch" type="search" placeholder="Find a note" aria-label="Find a note" value="${escapeHtml(memoryView.query)}">`;
  if (withReview)
    h += `<div class="scroller mfilt" role="group" aria-label="Filter notes"><button class="seg" data-act="mem-only" data-val="all" aria-pressed="${String(!memoryView.onlyReview)}">All notes</button><button class="seg" data-act="mem-only" data-val="review" aria-pressed="${String(memoryView.onlyReview)}">Has review <span class="ct">${String(withReview)}</span></button></div>`;
  let any = false;
  for (const s of stores()) {
    const notes = memoryRun.notes
      .filter(
        (n) =>
          n.store === s &&
          (!memoryView.onlyReview ||
            ideasFor(n).length ||
            editsFor(n).length) &&
          (!q ||
            n.title.toLowerCase().includes(q) ||
            n.path.toLowerCase().includes(q) ||
            (n.body ?? "").toLowerCase().includes(q)),
      )
      .sort((a, b) => a.path.localeCompare(b.path));
    if (!notes.length) continue;
    any = true;
    const label = storeLabel(s),
      at = syncedAt(s),
      old = Date.now() - at > OLD_AFTER,
      shut = !q && !memoryView.onlyReview && memoryView.collapsed[s];
    h += `<section class="mstore" style="--c:${tintOf(s)}"><button class="mshead" data-act="mem-fold" data-val="${escapeHtml(s)}" aria-expanded="${String(!shut)}"><span class="mdot" aria-hidden="true"></span><span class="msn">${escapeHtml(label.name)}</span>${label.kind && label.kind !== label.name ? `<span class="msk">${escapeHtml(label.kind)}</span>` : ""}<span class="msy${old ? " old" : ""}">${String(notes.length)} · synced ${ago(at)}</span></button>${shut ? "" : `<div class="card mlist">${notes.map(noteRow).join("")}</div>`}</section>`;
  }
  if (!any)
    h += `<p class="empty">${q ? `No notes match “${escapeHtml(memoryView.query)}”.` : "No notes to review."}</p>`;
  return h;
}

/** A note's text as paragraphs, bullets and headings; wiki links become buttons when they resolve. */
function bodyHTML(n: MemoryNote, flagged: readonly string[]): string {
  const g = memoryRun.graph,
    targets = new Map(
      (g?.linksTo.get(n.id) ?? []).map((id) => [id, g?.byId.get(id)]),
    );
  const linkify = (line: string): string =>
    escapeHtml(line).replace(
      /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g,
      (_m, t: string, alias?: string) => {
        const key = t.trim().toLowerCase(),
          hit = [...targets.values()].find(
            (x) =>
              x &&
              (x.title.toLowerCase() === key ||
                x.path.toLowerCase().replace(/\.md$/, "").endsWith(key)),
          );
        const label = alias ?? t;
        return hit
          ? `<button class="mlink" data-act="mem-open" data-id="${escapeHtml(hit.id)}">${label}</button>`
          : `<span class="mlink broken">${label}</span>`;
      },
    );
  let out = "",
    inList = false;
  for (const raw of (n.body ?? "")
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .split("\n")) {
    const line = raw.trimEnd(),
      flag = flagged.some((f) => f && line.includes(f.trim()));
    const mark = (html: string): string =>
      flag ? `<mark class="mflag">${html}</mark>` : html;
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      if (!inList) out += "<ul>";
      inList = true;
      out += `<li>${mark(linkify(bullet[1] ?? ""))}</li>`;
      continue;
    }
    if (inList) out += "</ul>";
    inList = false;
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    if (head) out += `<h4>${mark(linkify(head[1] ?? ""))}</h4>`;
    else if (line.trim()) out += `<p>${mark(linkify(line))}</p>`;
  }
  return out + (inList ? "</ul>" : "");
}

function ideaCard(s: Suggestion, here?: MemoryNote): string {
  const type = s.detail?.type ?? "",
    others = pathsOf(s)
      .filter((p) => !here || p !== here.path)
      .map((p) => noteAt(s.store, p))
      .filter((n): n is MemoryNote => !!n);
  return `<div class="card msug" data-sid="${escapeHtml(s.id)}"><p class="msh">${type ? `<span class="mtag idea">${escapeHtml(IDEA_LABEL[type] ?? type)}</span>` : ""}<b>${escapeHtml(s.request)}</b></p>${s.detail?.why ? `<p class="small muted">${escapeHtml(s.detail.why)}</p>` : ""}${(s.detail?.lines ?? []).length ? `<ul class="mquote">${(s.detail?.lines ?? []).map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>` : ""}${others.length ? `<p class="mchips">${others.map((o) => `<button class="mchip" data-act="mem-open" data-id="${escapeHtml(o.id)}">${dot(o)}${escapeHtml(o.title)}</button>`).join("")}</p>` : ""}<div class="row-btns"><button class="btn sm primary" data-act="mem-keep" data-id="${escapeHtml(s.id)}">Keep</button><button class="btn sm" data-act="mem-dismiss" data-id="${escapeHtml(s.id)}">Dismiss</button></div></div>`;
}

function editLine(s: Suggestion): string {
  const n = noteAt(s.store, s.path),
    status =
      s.status === "open" || s.status === "kept"
        ? `Waiting on ${whoApplies(s.store)}`
        : s.status === "done"
          ? `Done${s.result ? `: ${s.result}` : ""}`
          : s.status === "withdrawn"
            ? "Withdrawn"
            : "Dismissed";
  return `<li class="medit"><span><b>${escapeHtml(s.request)}</b><span class="small muted">${n ? escapeHtml(n.title) + " · " : ""}${escapeHtml(status)}</span></span>${s.status === "open" ? `<button class="btn sm ghost" data-act="mem-withdraw" data-id="${escapeHtml(s.id)}">Withdraw</button>` : ""}</li>`;
}

function readerPane(): string {
  const n = noteById(memoryView.sel);
  if (!n)
    return `<div class="card pad mread"><p class="small muted">Pick a note to read it. Lines show where Claude found something to tidy, and the links take you to the notes it points at.</p>${overview()}</div>`;
  const g = memoryRun.graph,
    to = g?.linksTo.get(n.id) ?? [],
    from = (g?.linkedFrom.get(n.id) ?? []).filter((id) => !to.includes(id)),
    ideas = ideasFor(n),
    edits = editsFor(n),
    label = storeLabel(n.store),
    stale = Date.now() - syncedAt(n.store) > OLD_AFTER;
  const chips = (ids: readonly string[]): string =>
    ids
      .map((id) => g?.byId.get(id))
      .filter((x): x is MemoryNote => !!x)
      .map(
        (x) =>
          `<button class="mchip" data-act="mem-open" data-id="${escapeHtml(x.id)}">${dot(x)}${escapeHtml(x.title)}</button>`,
      )
      .join("");
  const flagged = ideas.flatMap((s) => s.detail?.lines ?? []);
  return `<article class="card pad mread"><button class="btn sm ghost mback" data-act="mem-back">${icon("chevL", 18)}All notes</button>
    <p class="mwhere">${dot(n)}${escapeHtml(label.name)} · ${escapeHtml(n.path)}</p>
    <h3>${escapeHtml(n.title)}</h3>
    <p class="small muted">${n.updated ? `Updated ${ago(n.updated)} · ` : ""}snapshot ${ago(n.syncedAt)}${n.kind === "casual" ? " · casual: Claude may know it, never tidies it" : ""}</p>
    ${stale ? `<p class="mwarn small">This store was last synced ${ago(syncedAt(n.store))}, so the note may have changed since.</p>` : ""}
    ${n.body === null ? `<div class="mlocked"><b>Title only.</b> Its folder isn't shared with the board, so the board keeps no text for it. Claude still uses it. Add the folder to <code>checks/memory_sync</code> to show it here.</div>` : `<div class="mbody">${bodyHTML(n, flagged)}</div>`}
    ${ideas.map((s) => ideaCard(s, n)).join("")}
    ${edits.length ? `<ul class="list medits">${edits.map(editLine).join("")}</ul>` : ""}
    ${
      memoryView.suggesting
        ? `<form class="mform" data-form="mem-edit" data-id="${escapeHtml(n.id)}"><label for="memReq">What should change?</label><textarea id="memReq" name="request" rows="3" placeholder="Say it plainly, like “Add that I prefer mockups before UI work”"></textarea><p class="small muted">Saved for ${escapeHtml(whoApplies(n.store))}, which applies it and marks it done.</p><div class="row-btns"><button class="btn sm primary" type="submit">Send</button><button class="btn sm" type="button" data-act="mem-suggest-off">Cancel</button></div></form>`
        : `<div class="row-btns"><button class="btn sm" data-act="mem-suggest">${icon("edit", 18)}Suggest an edit</button><button class="btn sm ghost" data-act="mem-show" data-id="${escapeHtml(n.id)}">Show on map</button></div>`
    }
    ${to.length ? `<p class="mlabel">Links to</p><p class="mchips">${chips(to)}</p>` : ""}
    ${from.length ? `<p class="mlabel">Linked from</p><p class="mchips">${chips(from)}</p>` : ""}
  </article>`;
}

function overview(): string {
  const casual = memoryRun.notes.filter((n) => n.kind === "casual").length,
    locked = memoryRun.notes.filter((n) => n.body === null).length;
  return `<ul class="list mover">${stores()
    .map((s) => {
      const l = storeLabel(s),
        at = syncedAt(s);
      return `<li style="--c:${tintOf(s)}"><span class="mdot" aria-hidden="true"></span><b>${escapeHtml(l.name)}</b><span class="small muted">${escapeHtml(l.kind)}</span><span class="small">${plural(memoryRun.notes.filter((n) => n.store === s).length, "note")}</span><span class="small${Date.now() - at > OLD_AFTER ? " bad" : " muted"}">${ago(at)}</span></li>`;
    })
    .join(
      "",
    )}</ul>${locked ? `<p class="small muted">${plural(locked, "note")} show titles only: their folders aren't shared with the board.</p>` : ""}${casual ? `<p class="small muted">${plural(casual, "casual note")} (hollow dots): Claude may know them, and never suggests tidying them.</p>` : ""}`;
}

/* ---------- map ---------- */
const MAP_W = 640,
  MAP_H = 520;
function currentLayout(): MapLayout | null {
  const g = memoryRun.graph;
  if (!g) return null;
  if (memoryView.neigh && noteById(memoryView.sel))
    return neighbourRing(g, memoryView.sel ?? "", MAP_W, MAP_H);
  memoryRun.layout ??= layoutMap(g, MAP_W, MAP_H);
  return memoryRun.layout;
}
/** The visible box: the owner's zoom, else the focused store, else every note with room for labels. */
function viewBox(L: MapLayout): { x: number; y: number; w: number; h: number } {
  if (memoryView.box && !memoryView.neigh) return memoryView.box;
  const c =
    memoryView.focus && !memoryView.neigh
      ? L.clusters.find((x) => x.store === memoryView.focus)
      : undefined;
  let x0: number, y0: number, x1: number, y1: number;
  if (c) {
    x0 = c.cx - c.r;
    x1 = c.cx + c.r;
    y0 = c.cy - c.r - 14;
    y1 = c.cy + c.r;
  } else {
    const ps = [...L.pos.values()],
      rs = L.clusters;
    x0 = Math.min(...ps.map((p) => p.x), ...rs.map((r) => r.cx - r.r));
    x1 = Math.max(...ps.map((p) => p.x + 70), ...rs.map((r) => r.cx + r.r));
    y0 = Math.min(
      ...ps.map((p) => p.y - 14),
      ...rs.map((r) => r.cy - r.r - 16),
    );
    y1 = Math.max(...ps.map((p) => p.y + 14), ...rs.map((r) => r.cy + r.r));
  }
  const pad = 16,
    minW = L.width * 0.4,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  let w = Math.max(minW, x1 - x0 + pad * 2),
    h = Math.max((minW * L.height) / L.width, y1 - y0 + pad * 2);
  if (w / h < L.width / L.height) w = (h * L.width) / L.height;
  else h = (w * L.height) / L.width;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}
function mapSVG(): string {
  const g = memoryRun.graph,
    L = currentLayout();
  if (!g || !L) return "";
  const sel = noteById(memoryView.sel)?.id ?? null,
    near = new Set(sel ? [sel, ...neighboursOf(g, sel)] : []),
    ideaIds = new Set(
      openIdeas().flatMap((s) =>
        pathsOf(s)
          .map((p) => noteAt(s.store, p)?.id)
          .filter(Boolean),
      ),
    ),
    vb = viewBox(L),
    f = (v: number): string => v.toFixed(1);
  let s = `<svg class="mmap${memoryView.neigh ? " ring" : ""}${sel ? " hl" : ""}" viewBox="${f(vb.x)} ${f(vb.y)} ${f(vb.w)} ${f(vb.h)}" role="group" aria-label="${memoryView.neigh && sel ? "Notes linked with " + escapeHtml(g.byId.get(sel)?.title) : "Map of memory notes, grouped by store"}">`;
  for (const c of L.clusters)
    s += `<circle class="mblob" cx="${f(c.cx)}" cy="${f(c.cy)}" r="${f(c.r)}" style="--c:${tintOf(c.store)}"/><text class="mclab" x="${f(c.cx)}" y="${f(c.cy - c.r - 6)}" text-anchor="middle" style="--c:${tintOf(c.store)}">${escapeHtml(storeLabel(c.store).name)}</text>`;
  for (const [a, b] of g.edges) {
    const A = L.pos.get(a),
      B = L.pos.get(b);
    if (!A || !B) continue;
    const on = sel && (a === sel || b === sel);
    s += `<line class="medge${on ? " on" : ""}" x1="${f(A.x)}" y1="${f(A.y)}" x2="${f(B.x)}" y2="${f(B.y)}"/>`;
  }
  for (const [id, p] of L.pos) {
    const n = g.byId.get(id);
    if (!n) continue;
    const deg = neighboursOf(g, id).length,
      r = memoryView.neigh
        ? id === sel
          ? 11
          : 8
        : 4.5 + Math.min(4.5, Math.sqrt(deg) * 1.3),
      showLabel =
        memoryView.neigh || near.has(id) || deg >= 4 || !!memoryView.focus;
    const title = n.title.length > 22 ? n.title.slice(0, 21) + "…" : n.title;
    s += `<g class="mnode${n.kind === "casual" ? " casual" : ""}${n.body === null ? " locked" : ""}${id === sel ? " sel" : ""}${near.has(id) ? " near" : ""}" data-act="mem-pick" data-id="${escapeHtml(id)}" tabindex="0" role="button" aria-label="${escapeHtml(n.title)}" style="--c:${tintOf(n.store)}"><circle class="mhit" cx="${f(p.x)}" cy="${f(p.y)}" r="16"/><circle class="mdotc" cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r)}"/>${ideaIds.has(id) ? `<circle class="midea" cx="${f(p.x + r * 0.8)}" cy="${f(p.y - r * 0.8)}" r="2.6"/>` : ""}${showLabel ? `<text x="${f(p.x + r + 4)}" y="${f(p.y + 4)}">${escapeHtml(title)}</text>` : ""}<title>${escapeHtml(n.title)}</title></g>`;
  }
  return s + "</svg>";
}
function mapPane(): string {
  const sel = noteById(memoryView.sel),
    g = memoryRun.graph;
  let h = `<div class="mmaptools"><div class="scroller" role="group" aria-label="Zoom to a store"><button class="seg" data-act="mem-focus" data-val="" aria-pressed="${String(!memoryView.focus)}">All stores</button>${stores()
    .map(
      (s) =>
        `<button class="seg" data-act="mem-focus" data-val="${escapeHtml(s)}" aria-pressed="${String(memoryView.focus === s)}" style="--c:${tintOf(s)}"><span class="mdot" aria-hidden="true"></span>${escapeHtml(storeLabel(s).name)}</button>`,
    )
    .join("")}</div></div>`;
  h += `<div class="card mmapbox">${mapSVG()}<div class="mzoom"><button class="btn sm icon-only" data-act="mem-zoom" data-val="in" aria-label="Zoom in">${icon("plus", 18)}</button><button class="btn sm icon-only" data-act="mem-zoom" data-val="out" aria-label="Zoom out">${icon("minus", 18)}</button><button class="btn sm" data-act="mem-zoom" data-val="fit">Fit</button></div>`;
  if (sel && g)
    h += `<div class="mpeek">${dot(sel)}<span class="mt"><b>${escapeHtml(sel.title)}</b><span class="small muted">${plural(neighboursOf(g, sel.id).length, "link")}${sel.body === null ? " · title only" : ""}</span></span><button class="btn sm" data-act="mem-read" data-id="${escapeHtml(sel.id)}">Read</button><button class="btn sm ghost" data-act="mem-neigh" aria-pressed="${String(memoryView.neigh)}">${memoryView.neigh ? "Show all" : "Only neighbours"}</button></div>`;
  else
    h += `<p class="small muted mhint">Tap a dot to see its links. Lines are links between notes; hollow dots are casual notes, faint ones are titles only.</p>`;
  return h + "</div>";
}

/* ---------- review ---------- */
function reviewPane(): string {
  const ideas = openIdeas(),
    edits = myEdits()
      .filter((s) => s.status !== "withdrawn")
      .slice(0, 20);
  return `${ideas.length ? `<p class="small muted mintro">Claude's weekly memory review found these. Keep one and the next run that can reach that store makes the change; dismiss it to drop the idea. Casual notes are never flagged.</p>${ideas.map((s) => ideaCard(s)).join("")}` : `<div class="card pad"><p class="empty">Nothing to review. The weekly memory review adds cleanup ideas here on Sunday nights.</p></div>`}
  ${edits.length ? `<section class="sec"><h3 class="mlabel">Your edit requests</h3><ul class="list card medits">${edits.map(editLine).join("")}</ul></section>` : ""}`;
}

export function memoryBody(): string {
  listen();
  if (memoryRun.failed && !memoryRun.notes.length)
    return `<div class="card pad" style="margin-top:14px"><p class="empty">Memory needs the board's database, which this page can't reach.</p></div>`;
  if (!(memoryRun.loaded & 1))
    return `<div class="card pad" style="margin-top:14px"><p class="empty">Loading memory…</p></div>`;
  if (!memoryRun.notes.length)
    return `<div class="card pad" style="margin-top:14px"><p class="empty" style="padding:0 4px 8px">No memory synced yet. In a Claude chat, ask “sync my memory to the board” (the memory-sync skill). Only folders you opt into show their text here.</p></div>`;
  const v = memoryView.view,
    n = openIdeas().length,
    pane =
      v === "map"
        ? "map"
        : v === "review"
          ? "review"
          : memoryView.reading && noteById(memoryView.sel)
            ? "reader"
            : "list";
  const seg = `<div class="scroller mviews" role="tablist" aria-label="Memory">${(
    [
      ["notes", "Notes"],
      ["map", "Map"],
      ["review", "Review"],
    ] as const
  )
    .map(
      ([id, label]) =>
        `<button class="seg" role="tab" data-act="mem-view" data-val="${id}" aria-selected="${String(v === id)}">${label}${id === "review" && n ? ` <span class="ct mcount">${String(n)}</span>` : ""}</button>`,
    )
    .join("")}</div>`;
  const main =
    v === "map" ? mapPane() : v === "review" ? reviewPane() : listPane();
  return `${seg}<div class="mem v-${v}" data-pane="${pane}"><div class="mmain">${main}</div><div class="mside" data-keep-scroll="mem-side">${readerPane()}</div>${v === "notes" ? `<div class="mmini" data-keep-scroll="mem-map">${mapPane()}</div>` : ""}</div>`;
}

/* ---------- actions ---------- */
async function setStatus(
  id: string,
  patch: Partial<CollectionDoc<"memory_suggestions">>,
  message: string,
  undo: Partial<CollectionDoc<"memory_suggestions">>,
): Promise<void> {
  const db = await useDb();
  if (!db) return;
  const s = memoryRun.suggestions.find((x) => x.id === id);
  if (s) Object.assign(s, patch);
  render();
  try {
    await db.collection("memory_suggestions").doc(id).update(patch);
    toast(message, () => {
      void db.collection("memory_suggestions").doc(id).update(undo);
    });
  } catch {
    toast("Couldn’t save that. Try again.");
  }
}

export function memoryClick(act: string, el: HTMLElement): void {
  const id = el.dataset["id"] ?? "",
    val = el.dataset["val"] ?? "";
  switch (act) {
    case "mem-view":
      memoryView.view = val as MemView;
      memoryView.suggesting = false;
      break;
    case "mem-open":
      memoryView.sel = id;
      memoryView.reading = true;
      memoryView.suggesting = false;
      if (memoryView.view !== "notes" && memoryView.view !== "map")
        memoryView.view = "notes";
      if (memoryView.view === "map") memoryView.view = "notes";
      break;
    case "mem-read":
      memoryView.sel = id;
      memoryView.reading = true;
      memoryView.view = "notes";
      break;
    case "mem-pick":
      memoryView.sel = memoryView.sel === id && !memoryView.neigh ? null : id;
      if (!memoryView.sel) memoryView.neigh = false;
      break;
    case "mem-show":
      memoryView.sel = id;
      memoryView.view = "map";
      memoryView.focus = noteById(id)?.store ?? null;
      memoryView.box = null;
      break;
    case "mem-back":
      memoryView.reading = false;
      memoryView.suggesting = false;
      break;
    case "mem-fold":
      memoryView.collapsed[val] = !memoryView.collapsed[val];
      break;
    case "mem-only":
      memoryView.onlyReview = val === "review";
      break;
    case "mem-focus":
      memoryView.focus = val || null;
      memoryView.neigh = false;
      memoryView.box = null;
      break;
    case "mem-neigh":
      memoryView.neigh = !memoryView.neigh;
      memoryView.box = null;
      break;
    case "mem-zoom": {
      const L = currentLayout();
      if (!L) break;
      if (val === "fit") {
        memoryView.box = null;
        memoryView.focus = null;
        break;
      }
      const b = viewBox(L),
        k = val === "in" ? 0.75 : 1.33,
        w = Math.max(L.width * 0.2, Math.min(L.width * 1.3, b.w * k)),
        h = (w * b.h) / b.w;
      memoryView.box = {
        x: b.x + (b.w - w) / 2,
        y: b.y + (b.h - h) / 2,
        w,
        h,
      };
      break;
    }
    case "mem-suggest":
      memoryView.suggesting = true;
      render();
      document.getElementById("memReq")?.focus();
      return;
    case "mem-suggest-off":
      memoryView.suggesting = false;
      break;
    case "mem-keep":
      void setStatus(
        id,
        { status: "kept", decided_at: Date.now() },
        "Kept. The next run that can reach that memory applies it.",
        { status: "open", decided_at: null },
      );
      return;
    case "mem-dismiss":
      void setStatus(
        id,
        { status: "dismissed", decided_at: Date.now() },
        "Dismissed.",
        { status: "open", decided_at: null },
      );
      return;
    case "mem-withdraw":
      void setStatus(
        id,
        { status: "withdrawn", decided_at: Date.now() },
        "Edit request withdrawn.",
        { status: "open", decided_at: null },
      );
      return;
    default:
      return;
  }
  render();
}

export function memorySearch(value: string): void {
  memoryView.query = value;
  const at = (document.getElementById("memQ") as HTMLInputElement | null)
    ?.selectionStart;
  render();
  const input = document.getElementById("memQ") as HTMLInputElement | null;
  if (input) {
    input.focus();
    if (at != null) input.setSelectionRange(at, at);
  }
}

export function memorySubmit(form: HTMLFormElement): void {
  const n = noteById(form.dataset["id"] ?? null),
    request = (
      form.querySelector<HTMLTextAreaElement>("[name=request]")?.value ?? ""
    ).trim();
  if (!n || !request) {
    toast("Say what should change first.");
    return;
  }
  const doc: CollectionDoc<"memory_suggestions"> = {
    store: n.store,
    path: n.path,
    kind: "edit",
    request,
    status: "open",
    created_at: Date.now(),
  };
  memoryView.suggesting = false;
  void (async () => {
    const db = await useDb();
    if (!db) return;
    try {
      await db.collection("memory_suggestions").doc().set(doc);
      toast(`Saved for ${whoApplies(n.store)}.`);
    } catch {
      toast("Couldn’t save that. Try again.");
    }
  })();
  render();
}
