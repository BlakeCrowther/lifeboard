/* Keeps the owner's own words out of a debug log line. Error messages can quote what the board holds (a task title, a
   list item), so a line loses every text the board stores, quoted runs, links, emails and long numbers before it is
   kept. What stays is code's own wording: error names, field names, codes and ids. */

export const MESSAGE_MAX = 240;
const MIN_PRIVATE = 3;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/* fields that hold the board's own codes, never the owner's words */
const CODE_FIELD =
  /(^|_)(id|ids|key|kind|status|state|date|dates|days|at|tz|zones|format|action|rarity|biome|species|source|week|order)$/i;

/** Every text the owner wrote in these doc bodies (titles, notes, names, list items), for `scrub`. */
export function privateTexts(docs: Iterable<unknown>): Set<string> {
  const found = new Set<string>();
  const visited = new WeakSet<object>();
  const walk = (v: unknown, key: string): void => {
    if (typeof v === "string") {
      const s = v.trim();
      if (s.length >= MIN_PRIVATE && !DATE.test(s) && !CODE_FIELD.test(key))
        found.add(s);
      return;
    }
    if (!v || typeof v !== "object" || visited.has(v)) return;
    visited.add(v);
    if (Array.isArray(v)) for (const x of v) walk(x, key);
    else for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  for (const d of docs) walk(d, "");
  return found;
}

const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `text` with the owner's words taken out, at most MESSAGE_MAX characters. */
export function scrub(text: string, own: Iterable<string> = []): string {
  /* links and emails go first, whole: a stored word inside one would otherwise split it and leave the rest */
  let out = text
    .replace(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, "<email>")
    .replace(/\b(?:https?|blob|data):[^\s"'<>)]+/gi, "<url>");
  const words = [...own]
    .filter((s) => s.length >= MIN_PRIVATE)
    .sort((a, b) => b.length - a.length);
  if (words.length) {
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])(?:${words.map(escapeRe).join("|")})(?![\\p{L}\\p{N}])`,
      "giu",
    );
    out = out.replace(re, "<text>");
  }
  out = out
    .replace(
      /"[^"\n]{1,400}"|“[^”\n]{1,400}”|‘[^’\n]{1,400}’|`[^`\n]{1,400}`/g,
      '"<text>"',
    )
    .replace(/(^|[^\p{L}\p{N}])'[^'\n]{1,400}'(?![\p{L}\p{N}])/gu, "$1'<text>'")
    .replace(/\b\d{5,}\b/g, "<n>")
    .replace(/\s+/g, " ")
    .trim();
  return out.length > MESSAGE_MAX ? `${out.slice(0, MESSAGE_MAX - 1)}…` : out;
}

const FRAMES_MAX = 6;
/** The top frames of a stack as `function file:line:col`, with the page's address cut to its file name. */
export function stackFrames(stack: unknown): string[] {
  if (typeof stack !== "string") return [];
  const frames: string[] = [];
  for (const line of stack.split("\n")) {
    /* V8: "    at fn (https://…/app.js:1:2)" or "    at https://…/app.js:1:2"; WebKit and Gecko: "fn@https://…/app.js:1:2" */
    const m =
      /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line) ??
      /^(.*?)@(.+?):(\d+):(\d+)$/.exec(line);
    if (!m) continue;
    const [, fn, where = "", row = "", col = ""] = m;
    const file =
      where.split(/[?#]/)[0]?.split("/").filter(Boolean).pop() ?? "?";
    frames.push(`${fn ? `${fn} ` : ""}${file}:${row}:${col}`);
    if (frames.length === FRAMES_MAX) break;
  }
  return frames;
}

/** A logged value as text for a log line. Errors and strings as they are (scrub takes the owner's words out); an
    object or array keeps its keys, numbers and booleans, and every string in it becomes "<text>", since a logged
    object is most often the owner's data itself (a doc, a body). */
export function valueText(v: unknown): string {
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === "string") return v;
  if (v === null || typeof v !== "object") return String(v);
  try {
    return JSON.stringify(v, (_key, x: unknown) =>
      typeof x === "string" ? "<text>" : x,
    );
  } catch {
    return Array.isArray(v) ? "array" : "object";
  }
}
