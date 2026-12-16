/* The shape of a theme file's data (themes/<id>/theme.md front matter) and the checks a theme must pass. */
import { z } from "zod";
import {
  CELEBRATIONS,
  FLOURISHES,
  HEADER_STYLES,
  ICON_STYLES,
  LINE_STYLES,
  PROGRESS_MARKS,
  SESSION_MARKS,
  SOUND_WAVES,
} from "./slots.ts";
import { VOICE_MAX, voiceStringProblems } from "./voice.ts";

/** Color tokens every theme sets, in each mode. The key is the CSS custom property name without `--`. */
export const REQUIRED_TOKENS = [
  "bg",
  "surface",
  "sunk",
  "line",
  "line2",
  "text",
  "muted",
  "faint",
  "accent",
  "accent2",
  "fill",
  "ink",
  "on",
  "good",
  "bad",
  "shadow",
] as const;
const AREAS = [
  "today",
  "plan",
  "lists",
  "health",
  "money",
  "home",
  "hobbies",
  "habits",
  "goals",
] as const;
const ART_COLORS = [
  "warm",
  "sun",
  "sunD",
  "leaf",
  "leafL",
  "sky",
  "plum",
  "earth",
  "paper",
  "ink",
  "sh",
] as const;
/** Tokens a theme may set; unset ones fall back to a value derived from the required tokens (baseCss in theme-css.ts). */
export const OPTIONAL_TOKENS = [
  "edge",
  "tabon",
  "tabtext",
  "tbtn",
  "cta",
  "tex",
  "lift",
  "pop",
  "scrim",
  "blur",
  "hot",
  "raise",
  "panel",
  "soft",
  "cal-a",
  "cal-b",
  "cal-c",
  "r1",
  "r2",
  "r3",
  "r4",
  "amber",
  "warn",
  "daily",
  "daily-ok",
  "daily-bg",
  "weekly",
  "weekly-deep",
  ...AREAS.map((a) => `a-${a}`),
  ...AREAS.map((a) => `t-${a}`),
  ...ART_COLORS.map((c) => `mc-${c}`),
] as const;

const cssValue = z
  .string()
  .min(1)
  .refine((v) => !/[;{}<]/.test(v), "no ; { } < in a CSS value");
const palette = z
  .object({
    ...Object.fromEntries(REQUIRED_TOKENS.map((k) => [k, cssValue])),
    ...Object.fromEntries(OPTIONAL_TOKENS.map((k) => [k, cssValue.optional()])),
  })
  .strict() as unknown as z.ZodType<Record<string, string | undefined>>;

export const themeSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    name: z.string().min(1),
    tag: z.string().min(1),
    vibe: z.string().min(1),
    fonts: z
      .object({
        /** Google Fonts `family=` values, e.g. `Fraunces:ital,opsz,wght@0,9..144,600` */
        google: z.array(
          z.string().regex(/^[A-Za-z0-9+]+(:[a-z,]+@[0-9.,;]+)?$/),
        ),
        wordmark: z
          .object({
            family: cssValue,
            weight: z.number(),
            spacing: cssValue,
            case: z.enum(["lowercase", "uppercase", "none"]),
            style: z.enum(["normal", "italic"]).default("normal"),
            scale: z.number().positive().default(1),
          })
          .strict(),
        display: cssValue,
        body: cssValue,
        numerals: cssValue.optional(),
        labels: cssValue.optional(),
        /** size multiplier for the display face, for faces that run small */
        displayScale: z.number().positive().default(1),
      })
      .strict(),
    shape: z
      .object({
        radius: cssValue,
        radiusSmall: cssValue,
        pill: cssValue,
        button: cssValue,
        border: cssValue,
        tint: cssValue,
        check: cssValue,
        checkTilt: cssValue.default("0deg"),
      })
      .strict(),
    icons: z
      .object({
        style: z.enum(ICON_STYLES),
        line: z.enum(LINE_STYLES).default("plain"),
        stroke: z.number().positive().default(1.8),
        cap: z.enum(["round", "square", "butt"]).default("round"),
        join: z.enum(["round", "miter", "bevel"]).default("round"),
      })
      .strict(),
    slots: z
      .object({
        progress: z.enum(PROGRESS_MARKS),
        daily: z.enum(SESSION_MARKS),
        weekly: z.enum(SESSION_MARKS),
        headers: z.enum(HEADER_STYLES),
        flourish: z.enum(FLOURISHES).default("none"),
        celebration: z.enum(CELEBRATIONS),
      })
      .strict(),
    motion: z
      .object({ ease: cssValue.default("cubic-bezier(.2,.8,.2,1)") })
      .strict()
      .default({ ease: "cubic-bezier(.2,.8,.2,1)" }),
    sound: z
      .object({
        wave: z.enum(SOUND_WAVES),
        notes: z.array(z.number().positive()).min(1).max(6),
      })
      .strict(),
    voice: z
      .object({
        tone: z.string().min(1).max(VOICE_MAX),
        labels: z
          .object({
            empty: z.string().min(1),
            ringOpen: z.string().min(1),
            ringClosed: z.string().min(1),
            addTask: z.string().min(1),
            stamp: z.string().min(1).default("Closed"),
          })
          .strict(),
      })
      .strict(),
    light: palette,
    dark: palette,
  })
  .strict();
export type Theme = z.infer<typeof themeSchema>;

export const hexRgb = (hex: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
};
export const luminance = (rgb: [number, number, number]): number => {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio of two hex colors; null when either is not a plain hex color. */
export function contrastRatio(a: string, b: string): number | null {
  const x = hexRgb(a),
    y = hexRgb(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Minimum contrast per pair of tokens: body text 4.5, quieter text and marks 3. */
export const CONTRAST_RULES: readonly (readonly [
  fg: string,
  bg: string,
  min: number,
])[] = [
  ["text", "bg", 4.5],
  ["text", "surface", 4.5],
  ["text", "sunk", 4.5],
  ["muted", "surface", 3],
  ["muted", "bg", 3],
  ["ink", "surface", 3],
  ["on", "fill", 3],
  ["bad", "surface", 3],
];
const SYSTEM_FONTS = new Set([
  "system-ui",
  "-apple-system",
  "Segoe UI",
  "Georgia",
  "Menlo",
  "ui-monospace",
  "Comic Sans MS",
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
]);

/** What is wrong with a theme beyond its shape: one line per problem, none when it is fit to install. */
export function themeProblems(theme: Theme): string[] {
  const out: string[] = [];
  for (const mode of ["light", "dark"] as const) {
    const p = theme[mode];
    for (const [fg, bg, min] of CONTRAST_RULES) {
      const r = contrastRatio(p[fg] ?? "", p[bg] ?? "");
      if (r != null && r < min)
        out.push(
          `${mode}: ${fg} on ${bg} is ${r.toFixed(2)}:1, needs ${String(min)}:1`,
        );
    }
  }
  for (const k of OPTIONAL_TOKENS)
    if ((theme.light[k] == null) !== (theme.dark[k] == null))
      out.push(`${k} is set in one mode only; set it in both or neither`);
  if (theme.slots.daily === theme.slots.weekly)
    out.push(
      "daily and weekly session marks are the same shape; they must differ",
    );
  const loaded = new Set(
    theme.fonts.google.map((g) => g.split(":")[0]?.replaceAll("+", " ")),
  );
  const named = [
    theme.fonts.wordmark.family,
    theme.fonts.display,
    theme.fonts.body,
    theme.fonts.numerals ?? "",
    theme.fonts.labels ?? "",
  ]
    .flatMap((f) => f.split(","))
    .map((f) => f.trim().replace(/^"|"$/g, ""))
    .filter(Boolean);
  for (const f of new Set(named))
    if (!SYSTEM_FONTS.has(f) && !loaded.has(f))
      out.push(`font "${f}" is named but not in fonts.google`);
  out.push(...voiceStringProblems(theme.voice.labels));
  return out;
}
