/* The choices a theme makes for each slot. A slot is one part of the board a theme may redraw; the list of values is
   closed, so a theme picks from what the board knows how to draw (themes/README.md says how to add a value). */
import type { ThemeVoice } from "./voice.ts";

export const DEFAULT_THEME_ID = "ember";

export const ICON_STYLES = [
  "cutpaper",
  "stamp",
  "patch",
  "duotone",
  "overprint",
  "line",
  "flat",
  "pixel",
] as const;
export const LINE_STYLES = ["plain", "glow", "brush", "pen", "crisp"] as const;
export const PROGRESS_MARKS = [
  "ring",
  "ember",
  "treering",
  "summit",
  "tide",
  "moon",
  "stamp",
  "bar",
  "petals",
  "hearts",
  "enso",
  "compass",
] as const;
export const SESSION_MARKS = [
  "drop",
  "hex",
  "leaf",
  "peak",
  "circle",
  "square",
  "seal",
  "star",
  "tally",
  "pill",
  "diamond",
  "moon",
  "heart",
] as const;
export const HEADER_STYLES = [
  "plain",
  "ember",
  "sprig",
  "sign",
  "tag",
  "rule",
  "soft",
  "prompt",
  "brush",
  "dim",
] as const;
export const FLOURISHES = [
  "none",
  "sunburst",
  "fern",
  "contours",
  "enso",
] as const;
export const CELEBRATIONS = [
  "burst",
  "fall",
  "rise",
  "twinkle",
  "stamp",
] as const;
export const SOUND_WAVES = ["sine", "triangle", "square", "sawtooth"] as const;

export type IconStyle = (typeof ICON_STYLES)[number];
export type LineStyle = (typeof LINE_STYLES)[number];
export type ProgressMark = (typeof PROGRESS_MARKS)[number];
export type SessionMark = (typeof SESSION_MARKS)[number];
export type HeaderStyle = (typeof HEADER_STYLES)[number];
export type Flourish = (typeof FLOURISHES)[number];
export type Celebration = (typeof CELEBRATIONS)[number];
export type SoundWave = (typeof SOUND_WAVES)[number];

/** What the running board needs to know about a theme; its colors and shape reach the page as CSS (css.ts). */
export interface InstalledTheme {
  id: string;
  name: string;
  tag: string;
  vibe: string;
  icons: { style: IconStyle; line: LineStyle };
  slots: {
    progress: ProgressMark;
    daily: SessionMark;
    weekly: SessionMark;
    headers: HeaderStyle;
    flourish: Flourish;
    celebration: Celebration;
  };
  /** easing for the celebration and ring animations */
  ease: string;
  sound: { wave: SoundWave; notes: readonly number[] };
  /** the theme's voice: tone sentence for Claude and the board's labels (`{done}`, `{of}`, `{left}` are filled in) */
  voice: ThemeVoice;
  wordmark: {
    family: string;
    weight: number;
    spacing: string;
    case: string;
    style: string;
  };
  /** Google Fonts stylesheet for this theme's faces, '' when it uses the default theme's */
  fontsHref: string;
  /** page background per mode, for the browser's theme-color and the app icon */
  swatch: { light: readonly string[]; dark: readonly string[] };
}

/** Slot choices the stylesheet keys on, as `data-*` names for the root element. */
export const slotAttributes = (t: InstalledTheme): Record<string, string> => ({
  themeId: t.id,
  icons: t.icons.style,
  line: t.icons.line,
  prog: t.slots.progress,
  daily: t.slots.daily,
  weekly: t.slots.weekly,
  sect: t.slots.headers,
});
