/* The task board inside the ring card: Now, Tomorrow, This week and Later as sections stacked under the rings, each
   folding open or shut from its title (remembered per device). A shut section shows its count and its first tasks.
   Dropping a task on a section's title moves it there, open or shut. On a wide screen the card is one screen tall and
   the sections scroll inside it. */
import { escapeHtml } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { reducedMotion } from "../shared/media.ts";
import { isFoldOpen, setFoldOpen } from "../shared/prefs.ts";

export interface BoardColumn {
  /** the column's element id is `bc-<key>` */
  key: string;
  title: string;
  /** a short line beside the title */
  sub?: string;
  count: number;
  /** a red pill beside the count, e.g. '1 late' */
  late?: string;
  /** now: needs me today; soon: the next few days; later: the horizon */
  tier: "now" | "soon" | "later";
  /** a control at the header's end */
  action?: string;
  /** shown beside the title while the section is shut: its first tasks */
  peek?: string;
  body: string;
}

const OPEN_DEFAULT = new Set(["now", "tomorrow"]);
/** Open or shut: a device pref, fold `board:<key>`. */
export const columnShown = (key: string): boolean =>
  isFoldOpen("board:" + key, OPEN_DEFAULT.has(key));
/** Opens or shuts a section. */
export function toggleColumn(key: string): void {
  setFoldOpen("board:" + key, !columnShown(key));
}

export function taskBoard(cols: BoardColumn[]): string {
  const columns = cols
    .map((c) => {
      const open = columnShown(c.key);
      return `<section class="bcol ${c.tier}${open ? "" : " shut"}" id="bc-${c.key}" data-key="${c.key}" aria-labelledby="bc-${c.key}-h"><div class="bcol-h"><h3 id="bc-${c.key}-h"><button class="bhead" data-act="board-go" data-val="${c.key}" aria-expanded="${String(open)}" aria-controls="bc-${c.key}-b" title="${open ? "Fold" : "Open"} ${escapeHtml(c.title)}. Drop a task here to move it"><span class="bt">${escapeHtml(c.title)}</span> <span class="ct num">${String(c.count)}</span>${c.late ? ` <span class="lt">${c.late}</span>` : ""}${c.sub ? `<span class="bs">${c.sub}</span>` : ""}${!open && c.peek ? `<span class="bpeek">${escapeHtml(c.peek)}</span>` : ""}<span class="bchev" aria-hidden="true">${icon("chevR", 16)}</span></button></h3>${open ? (c.action ?? "") : ""}</div><div class="bcol-b" id="bc-${c.key}-b"${open ? "" : " hidden"}>${c.body}</div></section>`;
    })
    .join("");
  return `<section class="tboard" data-keep-scroll="board" aria-label="Tasks by when"><div class="board">${columns}</div></section>`;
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
