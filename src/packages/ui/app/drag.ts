/* Drag to reorder (pointer): a task's grip moves its row within its list, or into another Today section (a card marked
   data-drop), across the board's columns too. Dropping saves the order, and in another section the task takes that section's date. */
import { applyOrder, moveToSection } from "../actions/task-actions.ts";
import {
  isDropSection,
  placeBeside,
  type DropSection,
} from "../drop-target.ts";
import { catchUp } from "../shared/redraw.ts";
import { model } from "../shared/state.ts";
import { bucketsOf, type Bucket } from "../shared/tasks.ts";

interface Drag {
  li: HTMLElement;
  ul: HTMLElement;
  from: string | undefined;
  startY: number;
  moved: boolean;
}
let drag: Drag | null = null;
export const isDragging = (): boolean => !!drag;
const BUCKETS: readonly string[] = ["urgent", "week", "later", "none"];
const isBucket = (k: string | undefined): k is Bucket =>
  !!k && BUCKETS.includes(k);
const sectionOf = (ul: HTMLElement): string | undefined =>
  ul.closest<HTMLElement>("[data-drop]")?.dataset["drop"];
const EDGE = 56;
/** The bucket each drop section's tasks land in, for the list made when a section is empty. */
const SECTION_BUCKET: Record<DropSection, Bucket> = {
  today: "urgent",
  tomorrow: "week",
  week: "week",
  later: "later",
  none: "none",
};

function endDrag(): void {
  if (!drag) return;
  const { li, ul, from, moved } = drag;
  drag = null;
  li.classList.remove("dragging");
  li.closest(".board")?.classList.remove("dragging");
  li.style.transform = "";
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

/** The list of the drop section under the pointer, made if the section is empty; null when not over another section. */
function listUnder(x: number, y: number, li: HTMLElement): HTMLElement | null {
  const card = document
    .elementsFromPoint(x, y)
    .map((el) => el.closest<HTMLElement>("[data-drop]"))
    .find((el) => el && !el.contains(li));
  if (!card) return null;
  let ul = card.querySelector<HTMLElement>("ul.list");
  const section = card.dataset["drop"];
  if (!ul) {
    ul = document.createElement("ul");
    ul.className = "list";
    if (isDropSection(section)) ul.dataset["bucket"] = SECTION_BUCKET[section];
    card.querySelector(".empty")?.setAttribute("hidden", "");
    card.prepend(ul);
  }
  return ul;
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
    drag = { li, ul, from: sectionOf(ul), startY: e.clientY, moved: false };
    li.classList.add("dragging");
    li.closest(".board")?.classList.add("dragging");
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const { li } = drag,
      y = e.clientY;
    if (Math.abs(y - drag.startY) > 3) drag.moved = true;
    /* the page scrolls under a drag held near the top or bottom edge, so far sections can be reached */
    if (y < EDGE) scrollBy(0, -12);
    else if (y > innerHeight - EDGE) scrollBy(0, 12);
    /* on a narrow screen the board's columns sit side by side off screen: held near a side edge, the board swipes */
    const board = li.closest<HTMLElement>(".board");
    if (board && board.scrollWidth > board.clientWidth) {
      if (e.clientX < EDGE / 2) board.scrollBy(-12, 0);
      else if (e.clientX > innerWidth - EDGE / 2) board.scrollBy(12, 0);
    }
    const other = drag.moved ? listUnder(e.clientX, y, li) : null;
    if (other && other !== drag.ul) {
      const before =
        [...other.children].find((c) => {
          const r = c.getBoundingClientRect();
          return y < r.top + r.height / 2;
        }) ?? null;
      other.insertBefore(li, before);
      drag.ul = other;
      li.style.transform = "";
      drag.startY = y;
      return;
    }
    const ul = drag.ul,
      next = li.nextElementSibling,
      prev = li.previousElementSibling;
    if (next) {
      const r = next.getBoundingClientRect();
      if (y > r.top + r.height / 2) {
        ul.insertBefore(next, li);
        drag.startY += r.height;
      }
    }
    if (prev) {
      const r = prev.getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        ul.insertBefore(li, prev);
        drag.startY -= r.height;
      }
    }
    li.style.transform = `translateY(${String(y - drag.startY)}px)`;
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
