/* The task board under the rings: Now, Tomorrow, This week and Later as columns. Side by side on a wide screen; on a
   narrow one a sideways-swiping row of cards (the next one peeks in) with chips to jump between them. */
import { escapeHtml } from "../shared/format.ts";
import { reducedMotion } from "../shared/media.ts";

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

export function taskBoard(cols: BoardColumn[]): string {
  const chips = cols
    .map(
      (c) =>
        `<button class="bchip ${c.tier}" data-act="board-go" data-val="${c.key}" aria-controls="bc-${c.key}">${escapeHtml(c.title)} <b class="num">${String(c.count)}</b>${c.late ? '<i class="bdot" aria-hidden="true"></i>' : ""}</button>`,
    )
    .join("");
  const columns = cols
    .map(
      (c) =>
        `<section class="bcol ${c.tier}" id="bc-${c.key}" aria-labelledby="bc-${c.key}-h"><div class="bcol-h"><h3 id="bc-${c.key}-h"><span class="bt">${escapeHtml(c.title)}</span> <span class="ct num">${String(c.count)}</span>${c.late ? ` <span class="lt">${c.late}</span>` : ""}</h3>${c.sub ? `<p class="bs">${c.sub}</p>` : ""}${c.action ?? ""}</div>${c.body}</section>`,
    )
    .join("");
  return `<section class="tboard" aria-label="Tasks by when"><div class="bchips" role="group" aria-label="Jump to a column">${chips}</div><div class="board">${columns}</div></section>`;
}

/* the swipe position survives redraws (ticking a task in Tomorrow must not jump back to Now) */
let boardLeft = 0;
const boardEl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("#main .board");
/** Marks the chip of the column in view; on a wide screen every column is in view and no chip shows. */
function markChip(board: HTMLElement): void {
  const cols = [...board.querySelectorAll<HTMLElement>(".bcol")],
    left = board.getBoundingClientRect().left;
  let at = 0;
  cols.forEach((c, i) => {
    if (c.getBoundingClientRect().left - left < c.offsetWidth / 2) at = i;
  });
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
  markChip(board);
}
/** Brings a column into view (on a wide screen it already is, so the page doesn't move). */
export function goToColumn(key: string): void {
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
