/* Notes, their links and backlinks. Link targets are written loosely in memory files ([[work]], [[areas/work]],
   [Work](areas/work.md), /areas/work.md), so a target resolves inside the note's own store first, by path, then by
   file name, then by title; a target nothing matches is kept as broken. */

export type NoteKind = "memory" | "casual";

/** A memory_notes doc as the page reads it. `body` null: the folder is not opted in, so only the title is known. */
export interface MemoryNote {
  id: string;
  store: string;
  path: string;
  title: string;
  body: string | null;
  kind: NoteKind;
  /** Targets as the sync wrote them; null when the sync left them for the page to parse from the body. */
  links: readonly string[] | null;
  updated: number | null;
  syncedAt: number | null;
}

export interface MemoryGraph {
  notes: readonly MemoryNote[];
  byId: ReadonlyMap<string, MemoryNote>;
  /** note id -> ids it links to, in order, no repeats */
  linksTo: ReadonlyMap<string, readonly string[]>;
  /** note id -> ids that link to it */
  linkedFrom: ReadonlyMap<string, readonly string[]>;
  /** note id -> targets that matched no note */
  broken: ReadonlyMap<string, readonly string[]>;
  /** each linked pair once, [a, b] with a < b */
  edges: readonly (readonly [string, string])[];
}

const WIKI = /\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g;
const MD_LINK = /\[[^\]\n]*\]\(([^)\s]+\.md)(?:#[^)\s]*)?\)/g;
const FENCE = /```[\s\S]*?```|`[^`\n]*`/g;

/** Link targets written in a note's text: wiki links and Markdown links to .md files, outside code. */
export function linksInBody(body: string): string[] {
  const text = body.replace(FENCE, " "),
    out: string[] = [];
  for (const m of text.matchAll(WIKI)) out.push((m[1] ?? "").trim());
  for (const m of text.matchAll(MD_LINK)) out.push(m[1] ?? "");
  return [...new Set(out.filter(Boolean))];
}

const fileName = (path: string): string =>
  (path.split("/").pop() ?? "").replace(/\.md$/i, "").toLowerCase();
const normPath = (path: string): string =>
  ("/" + path.replace(/^\.?\//, "").replace(/^\/+/, ""))
    .replace(/\.md$/i, "")
    .toLowerCase();

export function buildGraph(notes: readonly MemoryNote[]): MemoryGraph {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const inStore = new Map<string, MemoryNote[]>();
  for (const n of notes) {
    const list = inStore.get(n.store) ?? [];
    list.push(n);
    inStore.set(n.store, list);
  }
  const resolve = (
    from: MemoryNote,
    target: string,
  ): MemoryNote | undefined => {
    const t = target.trim(),
      same = inStore.get(from.store) ?? [];
    const byPath = (list: readonly MemoryNote[]) =>
      list.find((n) => normPath(n.path) === normPath(t)) ??
      (t.includes("/")
        ? list.find((n) => normPath(n.path).endsWith(normPath(t)))
        : undefined);
    const byName = (list: readonly MemoryNote[]) =>
      list.find((n) => fileName(n.path) === fileName(t));
    const byTitle = (list: readonly MemoryNote[]) =>
      list.find((n) => n.title.toLowerCase() === t.toLowerCase());
    return byPath(same) ?? byName(same) ?? byTitle(same) ?? byTitle(notes);
  };
  const linksTo = new Map<string, string[]>(),
    linkedFrom = new Map<string, string[]>(),
    broken = new Map<string, string[]>(),
    pairs = new Map<string, readonly [string, string]>();
  for (const n of notes) {
    const targets = n.links ?? (n.body ? linksInBody(n.body) : []),
      to: string[] = [],
      miss: string[] = [];
    for (const t of targets) {
      const hit = resolve(n, t);
      if (!hit) miss.push(t);
      else if (hit.id !== n.id && !to.includes(hit.id)) to.push(hit.id);
    }
    linksTo.set(n.id, to);
    if (miss.length) broken.set(n.id, miss);
    for (const id of to) {
      const back = linkedFrom.get(id) ?? [];
      back.push(n.id);
      linkedFrom.set(id, back);
      const pair = n.id < id ? ([n.id, id] as const) : ([id, n.id] as const);
      pairs.set(pair.join("\n"), pair);
    }
  }
  return {
    notes,
    byId,
    linksTo,
    linkedFrom,
    broken,
    edges: [...pairs.values()],
  };
}

/** Every note linked to or from `id`, links first. */
export function neighboursOf(graph: MemoryGraph, id: string): string[] {
  return [
    ...new Set([
      ...(graph.linksTo.get(id) ?? []),
      ...(graph.linkedFrom.get(id) ?? []),
    ]),
  ];
}

export interface StoreLabel {
  /** what the owner calls it: "Account", the project's or repo's name */
  name: string;
  /** "Account", "Project" or "Claude Code" */
  kind: string;
}
export function storeLabel(store: string): StoreLabel {
  if (store === "account") return { name: "Account", kind: "Account" };
  const [prefix, ...rest] = store.split(":"),
    name = rest.join(":") || store;
  if (prefix === "project") return { name, kind: "Project" };
  if (prefix === "claude-code") return { name, kind: "Claude Code" };
  return { name: store, kind: "" };
}
/** Account first, then projects, then Claude Code stores, each by name. */
export function compareStores(a: string, b: string): number {
  const rank = (s: string): number =>
    s === "account" ? 0 : s.startsWith("project:") ? 1 : 2;
  return rank(a) - rank(b) || a.localeCompare(b);
}
