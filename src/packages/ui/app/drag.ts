/* Drag to reorder (pointer): a task's grip moves its row within its list, or into another Today section (a card marked
   data-drop). Dropping saves the order, and in another section the task takes that section's date. */
import { applyOrder, moveToSection } from "../actions/task-actions.ts";
import { isDropSection } from "../drop-target.ts";
import { catchUp } from "../shared/redraw.ts";
import type { Bucket } from "../shared/tasks.ts";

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

function endDrag(): void {
  if (!drag) return;
  const { li, ul, from, moved } = drag;
  drag = null;
  li.classList.remove("dragging");
  li.style.transform = "";
  if (!moved) return;
  const ids = [...ul.children].map(
      (c) => (c as HTMLElement).dataset["id"] ?? "",
    ),
    id = li.dataset["id"] ?? "",
    to = sectionOf(ul);
  if (to !== from && isDropSection(to)) moveToSection(id, to, ids);
  else if (isBucket(ul.dataset["bucket"]))
    applyOrder(ul.dataset["bucket"], ids, id);
  catchUp();
}

/** The list of the drop section under the pointer, made if the section is empty; null when not over another section. */
function listUnder(x: number, y: number, li: HTMLElement): HTMLElement | null {
  const card = document
    .elementsFromPoint(x, y)
    .map((el) => el.closest<HTMLElement>("[data-drop]"))
    .find((el) => el && !el.contains(li));
  if (!card) return null;
  let ul = card.querySelector<HTMLElement>("ul.list");
  if (!ul) {
    ul = document.createElement("ul");
    ul.className = "list";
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
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const { li } = drag,
      y = e.clientY;
    if (Math.abs(y - drag.startY) > 3) drag.moved = true;
    /* the page scrolls under a drag held near the top or bottom edge, so far sections can be reached */
    if (y < EDGE) scrollBy(0, -12);
    else if (y > innerHeight - EDGE) scrollBy(0, 12);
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
