/* The task board inside the ring card: Now, Tomorrow, This week and Later as columns, with a pill each in the ring card.
   A pill shows or hides its column (Now always shows); the columns shown share the width on a wide screen, Now taking
   what the hidden ones leave, and stack under Now on a phone. Dropping a task on a pill moves it there, shown or not. */
import { escapeHtml } from "../shared/format.ts";
import { reducedMotion } from "../shared/media.ts";
import { isFoldOpen, setFoldOpen } from "../shared/prefs.ts";

export interface BoardColumn {
  /** the column's element id is `bc-<key>` */
  key: string;
  title: string;
  /** a short line under the title */
  sub?: string;
  count: number;
  /** a red pill beside the count, e.g. '1 late' */
  late?: string;
  /** now: needs me today; soon: the next few days; later: the horizon */
  tier: "now" | "soon" | "later";
  /** a control at the header's end */
  action?: string;
  body: string;
}

/* the columns shown besides Now are device prefs (a phone and a desktop can want different boards): fold `board:<key>` */
const SHOWN_DEFAULT = new Set(["tomorrow", "week"]);
export const columnShown = (key: string): boolean =>
  key === "now" || isFoldOpen("board:" + key, SHOWN_DEFAULT.has(key));
/** Shows or hides a column (never Now); true when it changed. */
export function toggleColumn(key: string): boolean {
  if (key === "now") return false;
  setFoldOpen("board:" + key, !columnShown(key));
  return true;
}

export function taskBoard(cols: BoardColumn[]): string {
  const chips = cols
    .map((c) => {
      const on = columnShown(c.key);
      return `<button class="bchip ${c.tier}" data-act="board-go" data-val="${c.key}" aria-controls="bc-${c.key}" aria-pressed="${String(on)}"${c.key === "now" ? ' aria-disabled="true"' : ""} title="${c.key === "now" ? "Now always shows" : `${on ? "Hide" : "Show"} ${escapeHtml(c.title)}. Drop a task here to move it`}">${escapeHtml(c.title)} <b class="num">${String(c.count)}</b>${c.late ? '<i class="bdot" aria-hidden="true"></i>' : ""}</button>`;
    })
    .join("");
  const columns = cols
    .map(
      (c) =>
        `<section class="bcol ${c.tier}" id="bc-${c.key}" data-key="${c.key}" aria-labelledby="bc-${c.key}-h"${columnShown(c.key) ? "" : " hidden"}><div class="bcol-h"><h3 id="bc-${c.key}-h"><span class="bt">${escapeHtml(c.title)}</span> <span class="ct num">${String(c.count)}</span>${c.late ? ` <span class="lt">${c.late}</span>` : ""}</h3>${c.sub ? `<p class="bs">${c.sub}</p>` : ""}${c.action ?? ""}</div>${c.body}</section>`,
    )
    .join("");
  return `<section class="tboard" aria-label="Tasks by when"><div class="bchips" role="group" aria-label="Show or hide columns">${chips}</div><div class="board">${columns}</div></section>`;
}

/* the swipe position survives redraws (ticking a task in Tomorrow must not jump back to Now) */
let boardLeft = 0;
export const boardEl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("#main .board");
/** The index of the column in view (the leftmost one more than half in). */
function columnInView(board: HTMLElement, cols: HTMLElement[]): number {
  const left = board.getBoundingClientRect().left;
  let at = 0;
  cols.forEach((c, i) => {
    if (c.getBoundingClientRect().left - left < c.offsetWidth / 2) at = i;
  });
  return at;
}
/* the chip last marked, so a scroll that stays on one column touches no chips */
let marked = -1;
/** Marks the chip of the column in view; on a wide screen every column is in view and no chip shows. */
function markChip(board: HTMLElement, force = false): void {
  const at = columnInView(board, [
    ...board.querySelectorAll<HTMLElement>(".bcol"),
  ]);
  if (at === marked && !force) return;
  marked = at;
  board.parentElement?.querySelectorAll(".bchip").forEach((b, i) => {
    if (i === at) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  });
}
/** After a redraw: back to where the board was swiped to. */
export function restoreBoard(): void {
  const board = boardEl();
  if (!board) return;
  board.scrollLeft = boardLeft;
  /* a redraw made new chips */
  markChip(board, true);
}
/** The key of the column beside the one in view (dir -1 or 1), when the board is swiped sideways; null at either end. */
export function columnBeside(board: HTMLElement, dir: -1 | 1): string | null {
  if (board.scrollWidth <= board.clientWidth) return null;
  const cols = [...board.querySelectorAll<HTMLElement>(".bcol")],
    next = cols[columnInView(board, cols) + dir];
  return next?.dataset["key"] ?? null;
}
/** Brings a column into view (on a wide screen it already is, so the page doesn't move). With page false only the board
    swipes, so a drag in progress keeps its place on the page. */
export function goToColumn(key: string, page = true): void {
  const board = boardEl(),
    col = document.getElementById("bc-" + key);
  if (!board || !col) return;
  const behavior = reducedMotion.matches ? "auto" : "smooth";
  if (board.scrollWidth > board.clientWidth)
    board.scrollTo({
      left:
        board.scrollLeft +
        col.getBoundingClientRect().left -
        board.getBoundingClientRect().left -
        (parseFloat(getComputedStyle(board).scrollPaddingLeft) || 0),
      behavior,
    });
  if (!page) return;
  const top = col.getBoundingClientRect().top;
  if (top < 0 || top > innerHeight * 0.6)
    board.parentElement?.scrollIntoView({ block: "start", behavior });
}
export function listenForBoard(): void {
  document.addEventListener(
    "scroll",
    (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || !t.classList.contains("board")) return;
      boardLeft = t.scrollLeft;
      markChip(t);
    },
    { capture: true, passive: true },
  );
}
