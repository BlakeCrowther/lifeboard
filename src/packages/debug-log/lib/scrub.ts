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
  const walk = (v: unknown, key: string, depth: number): void => {
    if (typeof v === "string") {
      const s = v.trim();
      if (s.length >= MIN_PRIVATE && !DATE.test(s) && !CODE_FIELD.test(key))
        found.add(s);
    } else if (Array.isArray(v)) {
      if (depth < 4) for (const x of v) walk(x, key, depth + 1);
    } else if (v && typeof v === "object" && depth < 4) {
      for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
    }
  };
  for (const d of docs) walk(d, "", 0);
  return found;
}

const escapeRe = (s: string): string =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `text` with the owner's words taken out, at most MESSAGE_MAX characters. */
export function scrub(text: string, own: Iterable<string> = []): string {
  let out = text;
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
    .replace(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, "<email>")
    .replace(/\b(?:https?|blob|data):[^\s"'<>)]+/gi, "<url>")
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
