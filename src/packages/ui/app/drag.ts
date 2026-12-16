/* Drag to reorder (pointer): a task's grip lifts the row, which then follows the finger as a floating copy while a gap
   marks where it will land: within its list, or in another Today section (a card marked data-drop), across the board's
   columns too. Held near the top or bottom of the screen the page scrolls; on a phone, held near a side of the board, or
   over a column's chip, the board swipes to the next column. Dropping saves the order, and in another section the task
   takes that section's date.
   As in Notion and most list apps on a phone, the grip is a handle: a finger on it drags at once, and the page scrolls
   from anywhere else. A long press on the row itself also lifts it, and the tap that ends the press opens nothing. */
import { applyOrder, moveToSection } from "../actions/task-actions.ts";
import {
  isDropSection,
  placeBeside,
  type DropSection,
} from "../drop-target.ts";
import { catchUp } from "../shared/redraw.ts";
import { model } from "../shared/state.ts";
import { bucketsOf, type Bucket } from "../shared/tasks.ts";
import { boardEl, columnBeside, goToColumn } from "../today/board.ts";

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
  /** the column chip under the pointer */
  chip: HTMLElement | null;
  /** the column the board swipes to after a dwell (the chip's, or the next one at a side), since when, and the last swipe */
  target: string | null;
  since: number;
  swiped: number;
  frame: number;
  /** false while a long press on the row waits for HOLD_MS (a swipe that starts there scrolls the page); the grip and a
      mouse are armed at once */
  armed: boolean;
  hold: number;
}
const HOLD_MS = 350;
/** how far a finger may drift while it waits for the hold, in pixels */
const HOLD_SLOP = 10;
let drag: Drag | null = null;
/** a long press lifted a row: the click its finger ends with is swallowed */
let pressed = false;
/** The title of a task row that can be dragged (it has a grip), for a long press. */
const rowBody = (el: Element | null): HTMLElement | null => {
  const main = el?.closest<HTMLElement>(".tmain"),
    li = main?.closest<HTMLElement>(".task");
  return main && li?.querySelector("[data-drag]") ? main : null;
};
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
const AFTER_DROP_MS = 400;
let noClickUntil = 0;
const DWELL = 300,
  SWIPE_GAP = 900;

function endDrag(): void {
  if (!drag) return;
  /* the last move may not have had its frame yet */
  if (drag.ghost) place(drag);
  const { li, ghost, chip, from, frame, hold } = drag;
  clearTimeout(hold);
  cancelAnimationFrame(frame);
  ghost?.remove();
  chip?.classList.remove("over");
  li.classList.remove("dragging");
  li.closest(".board")?.classList.remove("dragging");
  document.documentElement.classList.remove("dragging-task");
  const moved = !!ghost;
  /* let go on a chip: the task goes to the top of that column */
  const onChip = chip ? columnList(chip.dataset["val"] ?? "") : null;
  onChip?.prepend(li);
  const ul = onChip ?? drag.ul;
  drag = null;
  if (!moved) return;
  /* the drop re-renders, and the click a browser sends after the release can land on whatever now sits under the finger
     (another row's check circle): ignore clicks for a moment */
  noClickUntil = performance.now() + AFTER_DROP_MS;
  const bucket = ul.dataset["bucket"];
  if (isBucket(bucket)) saveDrop(li, ul, from, bucket);
  catchUp();
}

/* a bucket shows as several lists (Overdue, Slipped and Today are all urgent) and some rows are folded or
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
  const board = boardEl(),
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
/** Where the row should sit for the pointer at x, y: the list under it, before the row whose middle is below y. All
    layout reads come before the writes, so a frame lays out once. */
function place(d: Drag): void {
  const { li, x, y } = d,
    under = document.elementsFromPoint(x, y),
    /* a chip takes a drop only when its column has somewhere to put it (Now shows no Today list while folded or
       showing a past day) */
    chip =
      under
        .map((el) => el.closest<HTMLElement>(".bhead"))
        .find(
          (c) =>
            c &&
            document.querySelector(`#bc-${c.dataset["val"] ?? ""} [data-drop]`),
        ) ?? null;
  let ul: HTMLElement | null = null,
    before: Element | null = null;
  if (!chip) {
    const card = under
        .map((el) => el.closest<HTMLElement>("[data-drop]"))
        .find(Boolean),
      own = d.ul.getBoundingClientRect();
    if (card) ul = listOf(card);
    else if (
      /* over its own list off any drop section (Overdue, Slipped): the row moves within that list */
      x >= own.left &&
      x <= own.right &&
      y >= own.top - 24 &&
      y <= own.bottom + 24
    )
      ul = d.ul;
    else {
      /* in a gap between or below a column's cards */
      const gap = columnCardAt(x, y);
      if (gap) ul = listOf(gap);
    }
    if (ul)
      before =
        [...ul.children].find((c) => {
          if (c === li) return false;
          const r = c.getBoundingClientRect();
          return y < r.top + r.height / 2;
        }) ?? null;
  }
  if (d.ghost)
    d.ghost.style.transform = `translate3d(${String(x - d.dx)}px,${String(y - d.dy)}px,0)`;
  if (chip !== d.chip) {
    d.chip?.classList.remove("over");
    chip?.classList.add("over");
    d.chip = chip;
  }
  if (!ul || (li.parentElement === ul && li.nextElementSibling === before))
    return;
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
  const board = boardEl();
  let target: string | null = d.chip?.dataset["val"] ?? null;
  if (board && !d.chip) {
    const r = board.getBoundingClientRect(),
      left = Math.max(r.left, 0),
      right = Math.min(r.right, innerWidth),
      side = Math.max(36, (right - left) * 0.12),
      /* a side counts once the row has been carried toward it, so a grip that starts near a side doesn't swipe */
      dir =
        d.y < r.top || d.y > r.bottom
          ? 0
          : d.x < left + side && d.startX - d.x > 24
            ? -1
            : d.x > right - side && d.x - d.startX > 24
              ? 1
              : 0;
    target = dir ? columnBeside(board, dir) : null;
  }
  if (target !== d.target) {
    d.target = target;
    d.since = now;
  } else if (target && now - d.since > DWELL && now - d.swiped > SWIPE_GAP) {
    goToColumn(target, false);
    d.swiped = now;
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
    const target = e.target as Element | null,
      touch = e.pointerType === "touch",
      grip = target?.closest<HTMLElement>("[data-drag]"),
      /* a long press on a row's title lifts it too, on touch only (a mouse clicks there) */
      body = touch && !grip ? rowBody(target) : null,
      handle = grip ?? body;
    if (!handle || e.button > 0) return;
    const li = handle.closest<HTMLElement>(".task"),
      ul = li?.parentElement;
    if (!li || !ul) return;
    if (!body) e.preventDefault();
    const capture = (): void => {
      try {
        handle.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic or ended pointer */
      }
    };
    if (!body) capture();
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
      target: null,
      since: 0,
      swiped: 0,
      frame: 0,
      armed: !body,
      hold: 0,
    };
    if (body) {
      const d = drag;
      d.hold = window.setTimeout(() => {
        if (drag !== d) return;
        d.armed = true;
        pressed = true;
        capture();
        /* lift now, so the row rises under a still finger */
        lift(d);
      }, HOLD_MS);
    }
  });
  /* once the hold has lifted the row, the page must not scroll under the finger */
  document.addEventListener(
    "touchmove",
    (e) => {
      if (drag?.armed && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener("contextmenu", (e) => {
    const t = e.target as Element | null;
    if (
      t?.closest("[data-drag]") ||
      (drag && !drag.armed && rowBody(t)) ||
      pressed
    )
      e.preventDefault();
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.armed) {
      /* the finger moved before the hold: it is scrolling, not dragging */
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > HOLD_SLOP) {
        clearTimeout(drag.hold);
        drag = null;
      }
      return;
    }
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 4) return;
      lift(drag);
    }
    /* the next frame places the row (tick), so a burst of moves lays out once */
  });
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  document.addEventListener(
    "click",
    (e) => {
      const t = e.target as Element | null;
      if (
        t?.closest("[data-drag]") ||
        performance.now() < noClickUntil ||
        (pressed && rowBody(t))
      ) {
        /* a drop, or the tap that ends a long press, opens nothing */
        e.stopPropagation();
        e.preventDefault();
      }
      pressed = false;
    },
    true,
  );
}
