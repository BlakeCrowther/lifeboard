/* The Ecosystem card's DOM, persistent across app renders. Class names and data-h hooks are styled by index.html and
   capture.html, so they keep their short names. Full screen: one tap on the scene opens it over the whole page; the close
   button or Esc closes it. A fixed overlay, not the Fullscreen API (inside the artifact frame that API took the whole page first).
   Zoom: a pinch, ctrl+wheel or a trackpad pinch (any wheel while full screen), the zoom buttons, and + - 0 while full
   screen. A one-finger drag over the card still scrolls the page; full screen, it looks around, or slides the view when
   zoomed in. Closing full screen puts the view back. */
import type { LookState } from './engine.ts';
import { NO_ZOOM, panBy, pinchFactor, wheelFactor, wheelZooms, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, zoomBy, type ViewPoint, type Zoom } from './zoom.ts';

export interface Card {
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  look: LookState;
  field(name: 'phase' | 'fs' | 'biome' | 'resident' | 'note' | 'bar' | 'line' | 'msg'): HTMLElement;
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
  const element = document.createElement('section');
  element.className = 'sec eco-card';
  element.setAttribute('aria-label', 'Ecosystem');
  element.innerHTML = `<div class="sec-h"><h3 class="sec-t">Ecosystem</h3><span class="hab-ph" data-h="phase"></span></div>
    <div class="hab"><canvas aria-hidden="true"></canvas><button type="button" class="hab-fs" data-h="fs" aria-label="Open ecosystem full screen"></button><div class="hab-chips"><span class="hab-chip" data-h="biome"></span><span class="hab-chip" data-h="resident" hidden></span></div>
    <div class="hab-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="in" aria-label="Zoom in"></button><button type="button" data-zoom="out" aria-label="Zoom out"></button><button type="button" data-zoom="reset" aria-label="Reset zoom"></button></div>
    <p class="hab-note" data-h="note" role="status"></p><div class="hab-info"><div class="hab-bar"><div data-h="bar"></div></div><p data-h="line"></p></div><p class="hab-msg" data-h="msg">Ecosystem loads when you scroll here.</p></div>`;
  const field: Card['field'] = (name) => {
    const found = element.querySelector<HTMLElement>(`[data-h="${name}"]`);
    if (!found) throw new Error(`[ecosystem] card has no ${name}`);
    return found;
  };
  const canvas = element.querySelector('canvas');
  const stage = element.querySelector<HTMLElement>('.hab');
  const zoomButtons = element.querySelector<HTMLElement>('.hab-zoom');
  if (!canvas || !stage || !zoomButtons) throw new Error('[ecosystem] card markup incomplete');
  const fullScreenButton = field('fs');
  const isOpen = (): boolean => stage.classList.contains('open');
  const look: LookState = { yaw: 0, pitch: 0, zoom: NO_ZOOM };

  /* aria-disabled, not disabled: a button that reaches its limit keeps keyboard focus */
  const zoomButton = (name: string): HTMLElement | null => zoomButtons.querySelector<HTMLElement>(`[data-zoom="${name}"]`);
  const paintZoom = (): void => {
    const zoomed = look.zoom.scale > ZOOM_MIN;
    stage.classList.toggle('zoomed', zoomed);
    zoomButton('in')?.setAttribute('aria-disabled', String(look.zoom.scale >= ZOOM_MAX));
    zoomButton('out')?.setAttribute('aria-disabled', String(!zoomed));
    zoomButton('reset')?.setAttribute('aria-disabled', String(!zoomed));
  };
  const setZoom = (zoom: Zoom): void => {
    if (zoom.scale === look.zoom.scale && zoom.x === look.zoom.x && zoom.y === look.zoom.y) return;
    look.zoom = zoom;
    paintZoom();
    onLookChange();
  };
  paintZoom();
  /** a point of the page as fractions of the canvas */
  const viewPoint = (clientX: number, clientY: number): ViewPoint => {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) / (rect.width || 1), y: (clientY - rect.top) / (rect.height || 1) };
  };
  const stepZoom = (name: string | undefined): void => {
    if (name === 'in') setZoom(zoomBy(look.zoom, ZOOM_STEP));
    else if (name === 'out') setZoom(zoomBy(look.zoom, 1 / ZOOM_STEP));
    else if (name === 'reset') {
      /* the reset button hides once there is nothing to reset: keep keyboard focus in the group */
      if (document.activeElement === zoomButton('reset')) zoomButton('in')?.focus({ preventScroll: true });
      setZoom(NO_ZOOM);
    }
  };
  zoomButtons.addEventListener('click', (event) => {
    /* the scene behind the buttons opens full screen on a click */
    event.stopPropagation();
    stepZoom((event.target as Element | null)?.closest<HTMLElement>('[data-zoom]')?.dataset['zoom']);
  });

  const setFullScreen = (on: boolean): void => {
    if (on === isOpen()) return;
    stage.classList.toggle('open', on);
    document.documentElement.classList.toggle('hab-lock', on);
    fullScreenButton.setAttribute('aria-label', on ? 'Close full screen' : 'Open ecosystem full screen');
    if (!on) {
      look.yaw = 0;
      look.pitch = 0;
      setZoom(NO_ZOOM);
    }
    onLookChange();
  };
  fullScreenButton.addEventListener('click', (event) => {
    event.stopPropagation();
    setFullScreen(!isOpen());
  });
  let pinchedAt = -Infinity;
  /* capture: the fingers lifting after a pinch must not reach the tap handlers (a resident's card, full screen) */
  stage.addEventListener(
    'click',
    (event) => {
      if (performance.now() - pinchedAt < PINCH_CLICK_MS) event.stopPropagation();
    },
    true,
  );
  stage.addEventListener('click', () => {
    if (!isOpen()) setFullScreen(true);
  });
  document.addEventListener('keydown', (event) => {
    if (!isOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') setFullScreen(false);
    else if (event.key === '+' || event.key === '=') stepZoom('in');
    else if (event.key === '-' || event.key === '_') stepZoom('out');
    else if (event.key === '0') stepZoom('reset');
  });

  stage.addEventListener(
    'wheel',
    (event) => {
      if (!wheelZooms(event, isOpen())) return;
      event.preventDefault();
      setZoom(zoomBy(look.zoom, wheelFactor(event.deltaY, event.deltaMode), viewPoint(event.clientX, event.clientY)));
    },
    { passive: false },
  );

  /* pointers down on the canvas. One: a drag (full screen only; over the card the browser scrolls the page and cancels
     the pointer). Two: a pinch, which zooms about the point between the fingers and slides the view with it. */
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; yaw: number; pitch: number; zoom: Zoom } | null = null;
  let pinch: { distance: number; middle: { x: number; y: number }; zoom: Zoom } | null = null;
  const twoFingers = (): { distance: number; middle: { x: number; y: number } } | null => {
    const [first, second] = [...pointers.values()];
    if (!first || !second) return null;
    return { distance: Math.hypot(first.x - second.x, first.y - second.y), middle: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 } };
  };
  canvas.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const fingers = pointers.size === 2 ? twoFingers() : null;
    if (fingers) {
      drag = null;
      pinch = { ...fingers, zoom: look.zoom };
      for (const id of pointers.keys()) canvas.setPointerCapture(id);
      return;
    }
    if (!isOpen() || pointers.size !== 1) return;
    drag = { x: event.clientX, y: event.clientY, yaw: look.yaw, pitch: look.pitch, zoom: look.zoom };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const pointer = pointers.get(event.pointerId);
    if (pointer) {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }
    const fingers = pinch ? twoFingers() : null;
    if (pinch && fingers) {
      const rect = canvas.getBoundingClientRect();
      const slid = panBy(pinch.zoom, (fingers.middle.x - pinch.middle.x) / (rect.width || 1), (fingers.middle.y - pinch.middle.y) / (rect.height || 1));
      setZoom(zoomBy(slid, pinchFactor(pinch.distance, fingers.distance), viewPoint(fingers.middle.x, fingers.middle.y)));
      pinchedAt = performance.now();
      return;
    }
    if (!drag) return;
    if (drag.zoom.scale > ZOOM_MIN) {
      setZoom(panBy(drag.zoom, (event.clientX - drag.x) / (canvas.clientWidth || 1), (event.clientY - drag.y) / (canvas.clientHeight || 1)));
      return;
    }
    const sensitivity = 2.2 / Math.max(320, canvas.clientWidth);
    look.yaw = Math.max(-1, Math.min(1, drag.yaw - (event.clientX - drag.x) * sensitivity));
    look.pitch = Math.max(-0.25, Math.min(0.35, drag.pitch + (event.clientY - drag.y) * sensitivity * 0.5));
    onLookChange();
  });
  const endPointer = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    drag = null;
    if (pinch) pinchedAt = performance.now();
    pinch = null;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  /* Safari reports a trackpad pinch as gesture events, not a ctrl+wheel. On a touch screen it sends them alongside the
     pointers, which already zoom, so they count only with no finger down. */
  let gestureZoom: Zoom | null = null;
  stage.addEventListener('gesturestart', (event) => {
    event.preventDefault();
    gestureZoom = pointers.size ? null : look.zoom;
  });
  stage.addEventListener('gesturechange', (event) => {
    event.preventDefault();
    const gesture = event as GestureEvent;
    if (gestureZoom) setZoom(zoomBy(gestureZoom, gesture.scale, viewPoint(gesture.clientX, gesture.clientY)));
  });
  return { element, canvas, look, field, isOpen };
}
