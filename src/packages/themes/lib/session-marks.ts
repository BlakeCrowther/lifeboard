/* Session marks: the shape drawn once per habit session. A theme picks one for daily habits and a different one for
   weekly habits. Every path sits in the same box (x 2..18, y 2..22) so fills and outlines line up whatever the shape. */
import type { SessionMark } from './slots.ts';

const PATHS: Readonly<Record<SessionMark, string>> = {
  drop: 'M10 2C10 2 3 11 3 15a7 7 0 0 0 14 0C17 11 10 2 10 2Z',
  hex: 'M10 2L18 7V17L10 22L2 17V7Z',
  leaf: 'M3 21C3 10.5 8.5 4 17 3c0 10.5-5.5 17-14 18Z',
  peak: 'M10 3.5L18 20.5H2Z',
  circle: 'M10 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z',
  square: 'M3 5h14v14H3Z',
  seal: 'M5.5 4.5h9a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 17V7a2.5 2.5 0 0 1 2.5-2.5Z',
  star: 'M10 3l2.2 6.8L18 12l-5.8 2.2L10 21l-2.2-6.8L2 12l5.8-2.2Z',
  tally: 'M7.5 3h5v18h-5Z',
  pill: 'M10 3a5.5 5.5 0 0 1 5.5 5.5v7a5.5 5.5 0 0 1-11 0v-7A5.5 5.5 0 0 1 10 3Z',
  diamond: 'M10 3l8 9-8 9-8-9Z',
  moon: 'M13 4.6A8 8 0 1 0 17.4 15 6.5 6.5 0 0 1 13 4.6Z',
  heart: 'M10 20.5S2.5 15.8 2.5 9.6A4 4 0 0 1 10 7.4a4 4 0 0 1 7.5 2.2c0 6.2-7.5 10.9-7.5 10.9Z',
};
/** SVG path data for a session mark. */
export const sessionMarkPath = (mark: SessionMark): string => PATHS[mark];
