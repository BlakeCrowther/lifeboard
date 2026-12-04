/* Session marks: the shape drawn once per habit session. A theme picks one for daily habits and a different one for
   weekly habits. Every path fits in the box x 2..18, y 2..22; `SPANS` holds how much of that height each one fills. */
import type { SessionMark } from "./slots.ts";

const PATHS: Readonly<Record<SessionMark, string>> = {
  drop: "M10 2C10 2 3 11 3 15a7 7 0 0 0 14 0C17 11 10 2 10 2Z",
  hex: "M10 2L18 7V17L10 22L2 17V7Z",
  leaf: "M3 21C3 10.5 8.5 4 17 3c0 10.5-5.5 17-14 18Z",
  peak: "M10 3.5L18 20.5H2Z",
  circle: "M10 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z",
  square: "M3 5h14v14H3Z",
  seal: "M5.5 4.5h9a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 17V7a2.5 2.5 0 0 1 2.5-2.5Z",
  star: "M10 3l2.2 6.8L18 12l-5.8 2.2L10 21l-2.2-6.8L2 12l5.8-2.2Z",
  tally: "M7.5 3h5v18h-5Z",
  pill: "M10 3a5.5 5.5 0 0 1 5.5 5.5v7a5.5 5.5 0 0 1-11 0v-7A5.5 5.5 0 0 1 10 3Z",
  diamond: "M10 3l8 9-8 9-8-9Z",
  moon: "M13 4.6A8 8 0 1 0 17.4 15 6.5 6.5 0 0 1 13 4.6Z",
  heart:
    "M10 20.5S2.5 15.8 2.5 9.6A4 4 0 0 1 10 7.4a4 4 0 0 1 7.5 2.2c0 6.2-7.5 10.9-7.5 10.9Z",
};
/** SVG path data for a session mark. */
export const sessionMarkPath = (mark: SessionMark): string => PATHS[mark];

/* Each path's top and bottom y, so a mark filled to a fraction shows that fraction of its own height. */
const SPANS: Readonly<Record<SessionMark, readonly [number, number]>> = {
  drop: [2, 22],
  hex: [2, 22],
  leaf: [3, 21],
  peak: [3.5, 20.5],
  circle: [4, 20],
  square: [5, 19],
  seal: [4.5, 19.5],
  star: [3, 21],
  tally: [3, 21],
  pill: [3, 21],
  diamond: [3, 21],
  moon: [4, 20],
  heart: [5.3, 20.5],
};
/** A session mark's top and bottom y in its box. */
export const sessionMarkSpan = (mark: SessionMark): readonly [number, number] =>
  SPANS[mark];

/* What a session over a weekly target adds on top of its cell, one per shape, in the same box. Classes are styled by
   the page: x-dark / x-light / x-red fills, x-line (light) / x-ink (dark) strokes; the hex keeps its honey drip and bee. */
const BONUS: Readonly<Record<SessionMark, string>> = {
  hex: '<path d="M13 19v3a1.5 1.5 0 0 0 3 0v-5z" class="x-deep"/><ellipse cx="14.5" cy="6" rx="3.2" ry="2.2" class="x-dark"/><path d="M13.5 4v4M15.5 4v4" class="x-band"/><ellipse cx="13.5" cy="3.4" rx="1.8" ry="1.2" class="x-wing"/>',
  drop: '<path d="M6.5 15.5a3.5 3.5 0 0 1 1.8-3.6" class="x-line"/><path d="M15.6 2.6s-1.7 2.2-1.7 3.2a1.7 1.7 0 0 0 3.4 0c0-1-1.7-3.2-1.7-3.2Z" class="x-dark"/>',
  leaf: '<circle cx="10.4" cy="12.6" r="2.8" class="x-red"/><circle cx="12.4" cy="10.4" r="1.2" class="x-dark"/><path d="M8.4 14.6l4-4" class="x-ink"/><circle cx="9.2" cy="12" r=".6" class="x-dark"/><circle cx="11.2" cy="14" r=".6" class="x-dark"/>',
  peak: '<path d="M10 3.5L12.9 9.6 11.3 8.6 10 10 8.7 8.6 7.1 9.6Z" class="x-light"/>',
  circle:
    '<ellipse cx="10" cy="12" rx="9.4" ry="2.4" transform="rotate(-18 10 12)" class="x-ink"/>',
  square:
    '<path d="M10 5v14M3 12h14" class="x-line"/><path d="M10 5c-1.6-2.6-4.6-1.4-2.4 0ZM10 5c1.6-2.6 4.6-1.4 2.4 0Z" class="x-ink"/>',
  seal: '<path d="M6.5 12.5l2.4 2.4 4.8-5.4" class="x-line"/><path d="M7 19.4l-1.2 2.6 1.6-.6.9 1.2.9-3.2ZM13 19.4l1.2 2.6-1.6-.6-.9 1.2-.9-3.2Z" class="x-red"/>',
  star: '<circle cx="10" cy="12" r="1.6" class="x-light"/><path d="M16 2.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6Z" class="x-dark"/>',
  tally: '<path d="M3.2 17.5L16.8 6.5" class="x-ink"/>',
  pill: '<path d="M4.5 12h11v3.5a5.5 5.5 0 0 1-11 0Z" class="x-light"/><path d="M7 6.8a3 3 0 0 1 2-1.4" class="x-line"/>',
  diamond: '<path d="M5.6 8h8.8M7.4 8L10 20.4 12.6 8" class="x-line"/>',
  moon: '<circle cx="7.2" cy="13.2" r="1.4" class="x-light"/><path d="M15.4 3.4l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z" class="x-dark"/>',
  heart:
    '<path d="M3 18.5L16.6 6.4" class="x-ink"/><path d="M16.6 6.4l-2.8.2M16.6 6.4l-.2 2.8M3 18.5l-.6-2M3 18.5l2-.6" class="x-ink"/><path d="M5.6 10.4a2.4 2.4 0 0 1 2.2-1.8" class="x-line"/>',
};
/** Inner SVG drawn over a weekly cell for each session past the target: a small mark of the shape's own. */
export const sessionMarkBonus = (mark: SessionMark): string => BONUS[mark];
