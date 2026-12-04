/* The Ecosystem card's DOM, persistent across app renders. Class names and data-h hooks are styled by index.html and
   capture.html, so they keep their short names. Full screen: one tap on the scene opens it over the whole page; the close
   button or Esc closes it. A fixed overlay, not the Fullscreen API (inside the artifact frame that API took the whole page first).
   Zoom: a one-finger drag over the card still scrolls the page (two fingers pinch); full screen, a drag looks around, or
   slides the view when zoomed in. Closing full screen puts the view back. */
import type { LookState } from "./engine.ts";
import { clamp } from "./rules.ts";
import {
  NO_ZOOM,
  panBy,
  pinchFactor,
  wheelFactor,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  zoomBy,
  type ViewPoint,
  type Zoom,
} from "./zoom.ts";

export interface Card {
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  look: LookState;
  field(
    name:
      "phase" | "fs" | "biome" | "resident" | "note" | "bar" | "line" | "msg",
  ): HTMLElement;
  isOpen: () => boolean;
}

/** Safari's trackpad pinch: a gesture event carrying the scale since the gesture began */
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

/** a click this soon after a pinch is the fingers lifting, not a tap */
const PINCH_CLICK_MS = 350;

/** onLookChange: the view moved (full screen opened or closed, a drag, a zoom) and the scene should draw a frame. */
export function createCard(onLookChange: () => void): Card {
  const element = document.createElement("section");
  element.className = "sec eco-card";
  element.setAttribute("aria-label", "Ecosystem");
  element.innerHTML = `<div class="sec-h"><h3 class="sec-t">Ecosystem</h3><span class="hab-ph" data-h="phase"></span></div>
    <div class="hab"><canvas aria-hidden="true"></canvas><button type="button" class="hab-fs" data-h="fs" aria-label="Open ecosystem full screen"></button><div class="hab-chips"><span class="hab-chip" data-h="biome"></span><span class="hab-chip" data-h="resident" hidden></span></div>
    <div class="hab-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="in" aria-label="Zoom in"></button><button type="button" data-zoom="out" aria-label="Zoom out"></button><button type="button" data-zoom="reset" aria-label="Reset zoom"></button></div>
    <p class="hab-note" data-h="note" role="status"></p><div class="hab-info"><div class="hab-bar"><div data-h="bar"></div></div><p data-h="line"></p></div><p class="hab-msg" data-h="msg">Ecosystem loads when you scroll here.</p></div>`;
  const field: Card["field"] = (name) => {
    const found = element.querySelector<HTMLElement>(`[data-h="${name}"]`);
    if (!found) throw new Error(`[ecosystem] card has no ${name}`);
    return found;
  };
  const canvas = element.querySelector("canvas");
  const stage = element.querySelector<HTMLElement>(".hab");
  const zoomButtons = element.querySelector<HTMLElement>(".hab-zoom");
  const zoomIn = zoomButtons?.querySelector<HTMLElement>('[data-zoom="in"]');
  const zoomOut = zoomButtons?.querySelector<HTMLElement>('[data-zoom="out"]');
  const zoomReset = zoomButtons?.querySelector<HTMLElement>(
    '[data-zoom="reset"]',
  );
  if (!canvas || !stage || !zoomButtons || !zoomIn || !zoomOut || !zoomReset)
    throw new Error("[ecosystem] card markup incomplete");
  const fullScreenButton = field("fs");
  const isOpen = (): boolean => stage.classList.contains("open");
  const look: LookState = { yaw: 0, pitch: 0, zoom: NO_ZOOM };

  /* aria-disabled, not disabled: a button that reaches its limit keeps keyboard focus */
  const paintZoom = (): void => {
    const zoomed = look.zoom.scale > ZOOM_MIN;
    stage.classList.toggle("zoomed", zoomed);
    zoomIn.setAttribute("aria-disabled", String(look.zoom.scale >= ZOOM_MAX));
    zoomOut.setAttribute("aria-disabled", String(!zoomed));
    zoomReset.setAttribute("aria-disabled", String(!zoomed));
  };
  const setZoom = (zoom: Zoom): void => {
    if (
      zoom.scale === look.zoom.scale &&
      zoom.x === look.zoom.x &&
      zoom.y === look.zoom.y
    )
      return;
    look.zoom = zoom;
    paintZoom();
    onLookChange();
  };
  paintZoom();
  /** a point of the page as fractions of the canvas */
  const viewPoint = (
    clientX: number,
    clientY: number,
    rect = canvas.getBoundingClientRect(),
  ): ViewPoint => {
    return {
      x: (clientX - rect.left) / (rect.width || 1),
      y: (clientY - rect.top) / (rect.height || 1),
    };
  };
  const stepZoom = (name: string | undefined): void => {
    if (name === "in") setZoom(zoomBy(look.zoom, ZOOM_STEP));
    else if (name === "out") setZoom(zoomBy(look.zoom, 1 / ZOOM_STEP));
    else if (name === "reset") {
      /* the reset button hides once there is nothing to reset: keep keyboard focus in the group */
      if (document.activeElement === zoomReset)
        zoomIn.focus({ preventScroll: true });
      setZoom(NO_ZOOM);
    }
  };
  zoomButtons.addEventListener("click", (event) => {
    /* the scene behind the buttons opens full screen on a click */
    event.stopPropagation();
    stepZoom(
      (event.target as Element | null)?.closest<HTMLElement>("[data-zoom]")
        ?.dataset["zoom"],
    );
  });

  const setFullScreen = (on: boolean): void => {
    if (on === isOpen()) return;
    stage.classList.toggle("open", on);
    document.documentElement.classList.toggle("hab-lock", on);
    fullScreenButton.setAttribute(
      "aria-label",
      on ? "Close full screen" : "Open ecosystem full screen",
    );
    if (!on) {
      look.yaw = 0;
      look.pitch = 0;
      look.zoom = NO_ZOOM;
      paintZoom();
    }
    onLookChange();
  };
  fullScreenButton.addEventListener("click", (event) => {
    event.stopPropagation();
    setFullScreen(!isOpen());
  });
  let pinchedAt = -Infinity;
  /* capture: the fingers lifting after a pinch must not reach the tap handlers (a resident's card, full screen) */
  stage.addEventListener(
    "click",
    (event) => {
      if (performance.now() - pinchedAt < PINCH_CLICK_MS)
        event.stopPropagation();
    },
    true,
  );
  stage.addEventListener("click", () => {
    if (!isOpen()) setFullScreen(true);
  });
  document.addEventListener("keydown", (event) => {
    if (!isOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") {
      setFullScreen(false);
      return;
    }
    /* a resident's card opens over the full-screen scene: its fields take these keys as text */
    if (
      event.target instanceof Element &&
      event.target.closest("input, textarea, select, [contenteditable]")
    )
      return;
    if (event.key === "+" || event.key === "=") stepZoom("in");
    else if (event.key === "-" || event.key === "_") stepZoom("out");
    else if (event.key === "0") stepZoom("reset");
  });

  stage.addEventListener(
    "wheel",
    (event) => {
      /* over the card a plain wheel scrolls the page; a trackpad pinch and ctrl+wheel both arrive as a wheel with the ctrl key */
      if (!isOpen() && !event.ctrlKey) return;
      const zoom = zoomBy(
        look.zoom,
        wheelFactor(event.deltaY, event.deltaMode),
        viewPoint(event.clientX, event.clientY),
      );
      /* at a zoom limit over the card, the gesture is the page's (its own zoom) */
      if (!isOpen() && zoom.scale === look.zoom.scale) return;
      event.preventDefault();
      setZoom(zoom);
    },
    { passive: false },
  );

  /* Fingers down on the canvas (touch only: a mouse press released off the canvas would never be cleared). Two: a pinch,
     which zooms about the point between the fingers and slides the view with them. One pointer of any kind, full screen
     only: a drag (over the card the browser scrolls the page and cancels the pointer). */
  const fingers = new Map<number, { x: number; y: number }>();
  let drag: {
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    lastX: number;
    lastY: number;
  } | null = null;
  let pinch: {
    distance: number;
    middle: { x: number; y: number };
    zoom: Zoom;
  } | null = null;
  const twoFingers = (): {
    distance: number;
    middle: { x: number; y: number };
  } | null => {
    const down = fingers.values();
    const first = down.next().value;
    const second = down.next().value;
    if (!first || !second) return null;
    return {
      distance: Math.hypot(first.x - second.x, first.y - second.y),
      middle: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    };
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch")
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const spread = fingers.size === 2 ? twoFingers() : null;
    if (spread) {
      drag = null;
      pinch = { ...spread, zoom: look.zoom };
      for (const id of fingers.keys()) canvas.setPointerCapture(id);
      return;
    }
    if (!isOpen() || fingers.size > 1) return;
    drag = {
      x: event.clientX,
      y: event.clientY,
      yaw: look.yaw,
      pitch: look.pitch,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    const finger = fingers.get(event.pointerId);
    if (finger) {
      finger.x = event.clientX;
      finger.y = event.clientY;
    }
    const spread = pinch ? twoFingers() : null;
    if (pinch && spread) {
      const rect = canvas.getBoundingClientRect();
      /* zoom about where the fingers began, then slide by how far they have moved (the whole view cannot slide, so the
         slide comes after the zoom) */
      const zoomed = zoomBy(
        pinch.zoom,
        pinchFactor(pinch.distance, spread.distance),
        viewPoint(pinch.middle.x, pinch.middle.y, rect),
      );
      setZoom(
        panBy(
          zoomed,
          (spread.middle.x - pinch.middle.x) / (rect.width || 1),
          (spread.middle.y - pinch.middle.y) / (rect.height || 1),
        ),
      );
      pinchedAt = performance.now();
      return;
    }
    if (!drag) return;
    if (look.zoom.scale > ZOOM_MIN) {
      /* step by step from the view as it is, so a wheel or key zoom during the drag stays */
      setZoom(
        panBy(
          look.zoom,
          (event.clientX - drag.lastX) / (canvas.clientWidth || 1),
          (event.clientY - drag.lastY) / (canvas.clientHeight || 1),
        ),
      );
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      return;
    }
    const sensitivity = 2.2 / Math.max(320, canvas.clientWidth);
    look.yaw = clamp(drag.yaw - (event.clientX - drag.x) * sensitivity, -1, 1);
    look.pitch = clamp(
      drag.pitch + (event.clientY - drag.y) * sensitivity * 0.5,
      -0.25,
      0.35,
    );
    onLookChange();
  });
  const endPointer = (event: PointerEvent): void => {
    fingers.delete(event.pointerId);
    drag = null;
    if (pinch) pinchedAt = performance.now();
    pinch = null;
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  /* Safari reports a trackpad pinch as gesture events, not a ctrl+wheel. On a touch screen it sends them alongside the
     pointers, which already zoom, so they count only with no finger down. */
  let gestureZoom: Zoom | null = null;
  stage.addEventListener("gesturestart", (event) => {
    event.preventDefault();
    gestureZoom = fingers.size ? null : look.zoom;
  });
  stage.addEventListener("gesturechange", (event) => {
    event.preventDefault();
    const gesture = event as GestureEvent;
    if (gestureZoom)
      setZoom(
        zoomBy(
          gestureZoom,
          gesture.scale,
          viewPoint(gesture.clientX, gesture.clientY),
        ),
      );
  });
  return { element, canvas, look, field, isOpen };
}
