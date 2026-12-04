/* The riddle marker (SPEC.md Riddles): a small bottle glinting in a corner of the scene while the daily routine has left a
   riddle for what comes next. Hover, focus or tap shows the riddle; a tap keeps it open until the next tap, Esc or a tap
   elsewhere. It sits over the canvas, so a tap on it never opens full screen. No riddle, no marker. index.html styles it. */

/** What the marker shows: a short label for the button ("Riddle for phase 3") and the riddle itself. */
export interface RiddleView {
  label: string;
  text: string;
}

export interface RiddleMarker {
  set(riddle: RiddleView | null): void;
}

const BOTTLE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="rb-glass" d="M10 2.5h4v3.2c0 .5.3 1 .7 1.3 1.9 1.3 3 3.3 3 5.6V19a2.5 2.5 0 0 1-2.5 2.5h-6.4A2.5 2.5 0 0 1 6.3 19v-6.4c0-2.3 1.1-4.3 3-5.6.4-.3.7-.8.7-1.3z"/>' +
  '<path class="rb-cork" d="M9.6 1.5h4.8v2.4H9.6z"/><path class="rb-note" d="M9 11.5h6v6.5H9z"/><path class="rb-line" d="M10.3 13.6h3.4M10.3 15.8h2.4"/></svg>' +
  '<i class="rb-glint" aria-hidden="true"></i>';

let markers = 0;

export function createRiddleMarker(stage: HTMLElement): RiddleMarker {
  const id = `hab-riddle-${String(++markers)}`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "hab-riddle";
  button.hidden = true;
  button.innerHTML = BOTTLE;
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", id);
  const bubble = document.createElement("p");
  bubble.className = "hab-riddle-t";
  bubble.id = id;
  bubble.hidden = true;
  stage.append(button, bubble);

  let pinned = false;
  let hovered = false;
  /* closed with Esc: stays closed while it keeps focus */
  let dismissed = false;
  const show = (): void => {
    const open =
      !button.hidden &&
      !dismissed &&
      (pinned || hovered || button.matches(":focus-visible"));
    bubble.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    pinned = !pinned || dismissed;
    dismissed = false;
    show();
  });
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") hovered = true;
    show();
  });
  button.addEventListener("pointerleave", () => {
    hovered = false;
    show();
  });
  button.addEventListener("focus", show);
  button.addEventListener("blur", () => {
    pinned = false;
    dismissed = false;
    show();
  });
  button.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || bubble.hidden) return;
    event.stopPropagation();
    pinned = false;
    dismissed = true;
    show();
  });
  bubble.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  document.addEventListener("pointerdown", (event) => {
    if (
      pinned &&
      event.target instanceof Node &&
      !button.contains(event.target) &&
      !bubble.contains(event.target)
    ) {
      pinned = false;
      show();
    }
  });

  let shown = "";
  return {
    set(riddle) {
      const key = riddle ? `${riddle.label}\n${riddle.text}` : "";
      if (key === shown) return;
      shown = key;
      button.hidden = !riddle;
      if (riddle) {
        button.setAttribute(
          "aria-label",
          `${riddle.label}: a hint at what comes next`,
        );
        bubble.textContent = "";
        const label = document.createElement("b");
        label.textContent = riddle.label;
        bubble.append(label, document.createTextNode(` ${riddle.text}`));
      } else pinned = false;
      show();
    },
  };
}
