/* Zoom on the scene (pure: no three.js, no DOM): the part of the full view that is shown. Zooming never shows less than
   the scene was composed for (scale 1), and the shown part never leaves the full view. */
import { clamp } from "./rules.ts";

export interface Zoom {
  /** 1 = the whole view */
  scale: number;
  /** the middle of the shown part, as fractions of the full view (0..1 from the left and from the top) */
  x: number;
  y: number;
}

export interface ViewPoint {
  x: number;
  y: number;
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
/** one press of a zoom button, or one keyboard step */
export const ZOOM_STEP = 1.5;
export const NO_ZOOM: Readonly<Zoom> = { scale: 1, x: 0.5, y: 0.5 };
const MIDDLE: ViewPoint = { x: 0.5, y: 0.5 };

function within(scale: number, x: number, y: number): Zoom {
  const half = 0.5 / scale;
  return { scale, x: clamp(x, half, 1 - half), y: clamp(y, half, 1 - half) };
}

/** Zoom by `factor` (above 1 = in), keeping the scene under `at` (a point of the shown part, fractions from its top left)
    where it is on screen. */
export function zoomBy(
  zoom: Zoom,
  factor: number,
  at: ViewPoint = MIDDLE,
): Zoom {
  const scale = clamp(zoom.scale * factor, ZOOM_MIN, ZOOM_MAX);
  if (!Number.isFinite(scale)) return zoom;
  const heldX = zoom.x + (at.x - 0.5) / zoom.scale;
  const heldY = zoom.y + (at.y - 0.5) / zoom.scale;
  return within(
    scale,
    heldX - (at.x - 0.5) / scale,
    heldY - (at.y - 0.5) / scale,
  );
}

/** Slide the shown part: the scene moves by (dx, dy), fractions of the shown part's width and height (a drag to the right
    is positive dx and shows what was further left). */
export function panBy(zoom: Zoom, dx: number, dy: number): Zoom {
  return within(zoom.scale, zoom.x - dx / zoom.scale, zoom.y - dy / zoom.scale);
}

/** The shown part as a rectangle of the full view (fractions), or null when the whole view shows. */
export function zoomRect(
  zoom: Zoom,
): { x: number; y: number; width: number; height: number } | null {
  if (zoom.scale <= ZOOM_MIN) return null;
  const size = 1 / zoom.scale;
  return {
    x: zoom.x - size / 2,
    y: zoom.y - size / 2,
    width: size,
    height: size,
  };
}

/** How much two fingers `distance` apart, having started `startDistance` apart, zoom. */
export const pinchFactor = (startDistance: number, distance: number): number =>
  startDistance > 0 && distance > 0 ? distance / startDistance : 1;

/** the most one wheel event counts for, in pixels: a mouse wheel's notch (about 100) zooms about one button step, while a
    trackpad's small movements pass as they are */
const WHEEL_NOTCH = 40;

/** A wheel movement as a zoom factor; a line-mode wheel (a mouse) moves in bigger units than a pixel-mode trackpad. */
export function wheelFactor(deltaY: number, deltaMode: number): number {
  const pixels =
    deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-clamp(pixels, -WHEEL_NOTCH, WHEEL_NOTCH) * 0.01);
}
