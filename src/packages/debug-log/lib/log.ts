/* The board's debug log: problems the page hit, kept in its own db (collection debug_log) so a Claude session reading
   the board can see what went wrong on a live board. One entry per problem: where (the warning's [area] tag), what
   (the message, scrubbed), the code and top stack frames, and the last few actions the owner took (their names
   only). Pure: the page gives it a writer and the texts to keep out. */
import { privateTexts, scrub, stackFrames } from "./scrub.ts";

export interface DebugLogEntry {
  /** epoch ms */
  at: number;
  /** one id per page load, so a session's entries read together */
  session: string;
  /** the warning's [tag] ("lifeboard", "game", "ecosystem"), or "page" for an uncaught error */
  area: string;
  message: string;
  /** the error's code (quota_exceeded, not_granted), when it has one */
  code: string | null;
  stack: string[];
  /** names of the owner's last actions (data-act and data-form values), oldest first */
  actions: string[];
  /** the tab on screen */
  view: string;
}

export interface DebugLogOptions {
  /** stores one entry; may reject */
  write: (entry: DebugLogEntry) => Promise<unknown>;
  /** the stored entries' ids and times, for keeping the newest KEEP */
  list: () => Promise<{ id: string; at: number }[]>;
  remove: (id: string) => Promise<unknown>;
  /** the board's docs as stored now, for the texts a line must not carry */
  docs: () => Iterable<unknown>;
  view: () => string;
  session: string;
  now?: () => number;
}

/** stored entries kept after a page load's first write */
export const KEEP = 150;
/** entries one page load writes at most, so a loop that fails every frame can't fill the db */
export const PER_LOAD = 25;
const ACTIONS_KEPT = 8;

export interface Problem {
  area: string;
  /** the warning's words after its tag, and anything logged with them */
  parts: readonly unknown[];
}

const codeOf = (v: unknown): string | null =>
  v &&
  typeof v === "object" &&
  "code" in v &&
  typeof v.code === "string" &&
  /^[\w-]{1,40}$/.test(v.code)
    ? v.code
    : null;

function partText(v: unknown): string {
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v == null) return String(v);
  try {
    return JSON.stringify(v).slice(0, 400);
  } catch {
    return typeof v;
  }
}

/** Reads a console.warn/error call: its leading "[area] words" tag, or null when it isn't one of the board's own. */
export function problemFromConsole(args: readonly unknown[]): Problem | null {
  const [first, ...rest] = args;
  if (typeof first !== "string") return null;
  const m = /^\[([\w -]{1,30})\]\s*(.*)$/s.exec(first);
  if (!m) return null;
  return { area: m[1] ?? "", parts: [m[2] ?? "", ...rest] };
}

export function createDebugLog(options: DebugLogOptions) {
  const { write, list, remove, docs, view, session, now = Date.now } = options;
  const actions: string[] = [];
  const seen = new Set<string>();
  let written = 0;
  let pruned = false;

  /** Notes an action's name (a data-act or data-form value), never its text. */
  function action(name: string): void {
    if (!/^[\w:-]{1,40}$/.test(name)) return;
    actions.push(name);
    if (actions.length > ACTIONS_KEPT) actions.shift();
  }

  function entryFor(p: Problem, message: string): DebugLogEntry {
    const error = p.parts.find((v): v is Error => v instanceof Error);
    return {
      at: now(),
      session,
      area: p.area,
      message: scrub(message, privateTexts(docs())),
      code: p.parts.map(codeOf).find(Boolean) ?? null,
      stack: stackFrames(error?.stack),
      actions: [...actions],
      view: view(),
    };
  }

  /** Stores the problem unless this load already stored the same one or its budget; never throws or rejects. */
  async function record(p: Problem): Promise<void> {
    if (written >= PER_LOAD) return;
    try {
      const message = p.parts.map(partText).filter(Boolean).join(" ");
      /* repeats are dropped before the scrub, so a warning that fires every frame costs next to nothing */
      const key = `${p.area}|${message}`;
      if (seen.has(key)) return;
      seen.add(key);
      written++;
      await write(entryFor(p, message));
      if (!pruned) await prune();
    } catch {
      /* the log is best effort: a problem it can't store is still in the console */
    }
  }

  async function prune(): Promise<void> {
    pruned = true;
    const stored = await list();
    const old = stored.sort((a, b) => b.at - a.at).slice(KEEP);
    await Promise.all(old.map((e) => remove(e.id)));
  }

  return { action, record };
}
export type DebugLog = ReturnType<typeof createDebugLog>;
