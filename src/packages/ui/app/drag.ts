/* Drag to reorder (pointer): a task's grip lifts the row, which then follows the finger as a floating copy while a gap
   marks where it will land: within its list, or in another Today section (a card marked data-drop), across the board's
   columns too. Held near the top or bottom of the screen the page scrolls; on a phone, held near a side of the board, or
   over a column's chip, the board swipes to the next column. Dropping saves the order, and in another section the task
   takes that section's date. */
import { applyOrder, moveToSection } from "../actions/task-actions.ts";
import {
  isDropSection,
  placeBeside,
  type DropSection,
} from "../drop-target.ts";
import { catchUp } from "../shared/redraw.ts";
import { model } from "../shared/state.ts";
import { bucketsOf, type Bucket } from "../shared/tasks.ts";
import { columnBeside, goToColumn } from "../today/board.ts";

interface Drag {
  li: HTMLElement;
  ul: HTMLElement;
  from: string | undefined;
  x: number;
  y: number;
  startX: number;
  startY: number;
  /** null until the pointer has moved: a tap on the grip is not a drag */
  ghost: HTMLElement | null;
  /** where in the row it was picked up */
  dx: number;
  dy: number;
  /** the column chip under the pointer, and since when */
  chip: HTMLElement | null;
  chipSince: number;
  /** held at a side of the board since, and when it last swiped */
  sideSince: number;
  swiped: number;
  frame: number;
}
let drag: Drag | null = null;
export const isDragging = (): boolean => !!drag;
const BUCKETS: readonly string[] = ["urgent", "week", "later", "none"];
const isBucket = (k: string | undefined): k is Bucket =>
  !!k && BUCKETS.includes(k);
const sectionOf = (ul: HTMLElement): string | undefined =>
  ul.closest<HTMLElement>("[data-drop]")?.dataset["drop"];
/** The bucket each drop section's tasks land in, for the list made when a section is empty. */
const SECTION_BUCKET: Record<DropSection, Bucket> = {
  today: "urgent",
  tomorrow: "week",
  week: "week",
  later: "later",
  none: "none",
};
/** ms a drag must rest on a chip or a side of the board before the board swipes, and between swipes */
const DWELL = 300,
  SWIPE_GAP = 900;

function endDrag(): void {
  if (!drag) return;
  const { li, ghost, chip, from, frame } = drag;
  cancelAnimationFrame(frame);
  ghost?.remove();
  chip?.classList.remove("over");
  li.classList.remove("dragging");
  li.closest(".board")?.classList.remove("dragging");
  document.documentElement.classList.remove("dragging-task");
  const moved = !!ghost;
  /* let go on a chip: the task goes to the top of that column */
  if (chip) {
    const ul = columnList(chip.dataset["val"] ?? "");
    if (ul) {
      ul.prepend(li);
      drag.ul = ul;
    }
  }
  const { ul } = drag;
  drag = null;
  if (!moved) return;
  const bucket = ul.dataset["bucket"];
  if (isBucket(bucket)) saveDrop(li, ul, from, bucket);
  catchUp();
}

/* a bucket shows as several lists (Overdue, Slipped, Today and the River are all urgent) and some rows are folded or
   behind "Show more", so the order saved is the whole bucket's, with the task placed beside the row it landed next to */
function saveDrop(
  li: HTMLElement,
  ul: HTMLElement,
  from: string | undefined,
  bucket: Bucket,
): void {
  const id = li.dataset["id"] ?? "",
    near = (el: Element | null): string | null =>
      (el as HTMLElement | null)?.dataset["id"] ?? null,
    ids = placeBeside(
      bucketsOf(model.tasks)[bucket].map((t) => t.id),
      id,
      near(li.nextElementSibling),
      near(li.previousElementSibling),
    ),
    to = sectionOf(ul);
  if (to !== from && isDropSection(to)) moveToSection(id, to, ids);
  else applyOrder(bucket, ids, id);
}

/** A drop section's list, made if the section is empty. */
function listOf(card: HTMLElement): HTMLElement {
  let ul = card.querySelector<HTMLElement>("ul.list");
  if (!ul) {
    ul = document.createElement("ul");
    ul.className = "list";
    const section = card.dataset["drop"];
    if (isDropSection(section)) ul.dataset["bucket"] = SECTION_BUCKET[section];
    card.querySelector(".empty")?.setAttribute("hidden", "");
    card.prepend(ul);
  }
  return ul;
}
/** The first drop section's list in a board column (Now's is Today). */
function columnList(key: string): HTMLElement | null {
  const card = document.querySelector<HTMLElement>(`#bc-${key} [data-drop]`);
  return card ? listOf(card) : null;
}

/** On the board but off its cards (below a short column's last card, in the gap between cards): that column's nearest
    drop section above the pointer, so a column takes a drop anywhere along its height. */
function columnCardAt(x: number, y: number): HTMLElement | undefined {
  const board = document.querySelector<HTMLElement>("#main .board"),
    b = board?.getBoundingClientRect();
  if (!board || !b || y < b.top || y > b.bottom) return undefined;
  const col = [...board.querySelectorAll<HTMLElement>(".bcol")].find((c) => {
      const r = c.getBoundingClientRect();
      return x >= r.left && x <= r.right;
    }),
    cards = [...(col?.querySelectorAll<HTMLElement>("[data-drop]") ?? [])];
  return (
    cards.filter((c) => c.getBoundingClientRect().top <= y).pop() ?? cards[0]
  );
}
/** Where the row should sit for the pointer at x, y: the list under it, before the row whose middle is below y. */
function place(d: Drag): void {
  const { li, x, y } = d;
  if (d.ghost)
    d.ghost.style.transform = `translate3d(${String(x - d.dx)}px,${String(y - d.dy)}px,0)`;
  const under = document.elementsFromPoint(x, y),
    chip = under.map((el) => el.closest<HTMLElement>(".bchip")).find(Boolean);
  if (chip !== d.chip) {
    d.chip?.classList.remove("over");
    chip?.classList.add("over");
    d.chip = chip ?? null;
    d.chipSince = performance.now();
  }
  if (chip) return;
  const card =
    under.map((el) => el.closest<HTMLElement>("[data-drop]")).find(Boolean) ??
    columnCardAt(x, y);
  let ul: HTMLElement;
  if (card) ul = listOf(card);
  else {
    /* off any drop section (Overdue, Later): the row can still move within its own list */
    const r = d.ul.getBoundingClientRect();
    if (x < r.left || x > r.right) return;
    ul = d.ul;
  }
  const before =
    [...ul.children].find((c) => {
      if (c === li) return false;
      const r = c.getBoundingClientRect();
      return y < r.top + r.height / 2;
    }) ?? null;
  if (li.parentElement === ul && li.nextElementSibling === before) return;
  ul.insertBefore(li, before);
  d.ul = ul;
}

/** Each frame while dragging: scroll the page near its top or bottom, swipe the board near its sides or over a chip. */
function tick(now: number): void {
  const d = drag;
  if (!d) return;
  const zone = Math.min(96, innerHeight * 0.14);
  let dy = 0;
  if (d.y < zone) dy = -Math.ceil(18 * (1 - d.y / zone));
  else if (d.y > innerHeight - zone)
    dy = Math.ceil(18 * (1 - (innerHeight - d.y) / zone));
  if (dy) scrollBy(0, dy);
  const board = document.querySelector<HTMLElement>("#main .board");
  if (board && d.chip && now - d.chipSince > DWELL) {
    goToColumn(d.chip.dataset["val"] ?? "", false);
    d.chipSince = Infinity;
  }
  if (board && !d.chip) {
    const r = board.getBoundingClientRect(),
      left = Math.max(r.left, 0),
      right = Math.min(r.right, innerWidth),
      side = Math.max(36, (right - left) * 0.12),
      dir =
        d.y < r.top || d.y > r.bottom
          ? 0
          : d.x < left + side
            ? -1
            : d.x > right - side
              ? 1
              : 0;
    if (!dir) d.sideSince = 0;
    else if (!d.sideSince) d.sideSince = now;
    else if (now - d.sideSince > DWELL && now - d.swiped > SWIPE_GAP) {
      const key = columnBeside(board, dir);
      if (key) goToColumn(key, false);
      d.swiped = now;
    }
  }
  place(d);
  d.frame = requestAnimationFrame(tick);
}

function lift(d: Drag): void {
  const { li } = d,
    r = li.getBoundingClientRect(),
    ghost = document.createElement("ul");
  /* a list of its own, so the row keeps the list's styles */
  ghost.className = "list drag-ghost";
  ghost.append(li.cloneNode(true));
  ghost.querySelectorAll("[id]").forEach((el) => {
    el.removeAttribute("id");
  });
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.width = `${String(r.width)}px`;
  d.dx = d.startX - r.left;
  d.dy = d.startY - r.top;
  d.ghost = ghost;
  document.body.append(ghost);
  li.classList.add("dragging");
  li.closest(".board")?.classList.add("dragging");
  document.documentElement.classList.add("dragging-task");
  if ("vibrate" in navigator) navigator.vibrate(8);
  d.frame = requestAnimationFrame(tick);
}

export function listenForDrags(): void {
  document.addEventListener("pointerdown", (e) => {
    const handle = (e.target as Element | null)?.closest<HTMLElement>(
      "[data-drag]",
    );
    if (!handle || e.button > 0) return;
    const li = handle.closest<HTMLElement>(".task"),
      ul = li?.parentElement;
    if (!li || !ul) return;
    e.preventDefault();
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or ended pointer */
    }
    drag = {
      li,
      ul,
      from: sectionOf(ul),
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      ghost: null,
      dx: 0,
      dy: 0,
      chip: null,
      chipSince: 0,
      sideSince: 0,
      swiped: 0,
      frame: 0,
    };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 4) return;
      lift(drag);
    }
    place(drag);
  });
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  document.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element | null)?.closest("[data-drag]"))
        e.stopPropagation();
    },
    true,
  );
}
