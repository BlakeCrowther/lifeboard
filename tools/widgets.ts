// Builds the board's iPhone widgets (widgets/today, widgets/habits) in a theme: fills the `theme:` block of each
// widget.js from themes/<id>/theme.md (colors for light and dark mode, the daily and weekly session marks as widget
// paths, the flourish, section-header mark, icon style and rounded font where the theme has them), raising any color that misses the widget's contrast floor. The widget-setup skill publishes the result.
//   node tools/widgets.ts <theme> [--demo] [--out <dir>]   writes <dir>/{today,habits}/ (default widgets/out/<theme>);
//                                                          --demo adds data.json from widgets/*/demo.json, dated today
//   node tools/widgets.ts --check                          builds every theme, fails on a problem or a stale template
//   node tools/widgets.ts --fix                            sets the templates' theme block to the default theme
// Run: pnpm widgets <theme>; `pnpm verify` runs --check.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  sessionMarkPath,
  sessionMarkSpan,
} from "../src/packages/themes/lib/session-marks.ts";
import type {
  Flourish,
  HeaderStyle,
  IconStyle,
  SessionMark,
} from "../src/packages/themes/lib/slots.ts";
import {
  FLOURISH_SHAPES,
  type FlourishLayer,
} from "../src/packages/themes/lib/flourish.ts";
import { addDays, weekStartOf } from "../src/packages/dates/index.ts";
import { hexRgb, luminance } from "../src/packages/themes/lib/schema.ts";
import { baseTokens } from "../src/packages/themes/lib/theme-css.ts";
import {
  contrastRatio,
  DEFAULT_THEME_ID,
  type Theme,
} from "../src/packages/themes/schema.ts";
import { loadThemes } from "./themes.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WIDGETS = ["today", "habits"] as const;
const START = "// theme:start",
  END = "// theme:end";

type Step = (string | number)[];
type Pair = { light: string; dark: string };
interface Mark {
  /** the shape as widget Path steps, x and y from 0 to 1 */
  d: Step[];
  /** height over width */
  aspect: number;
  fill: Pair;
  /** a session past the target */
  deep: Pair;
}
export interface WidgetTheme {
  id: string;
  name: string;
  ground: Pair;
  ink: Pair;
  muted: Pair;
  accent: Pair;
  accent2: Pair;
  card: Pair;
  onCard: Pair;
  warn: Pair;
  empty: Pair;
  daily: Mark;
  weekly: Mark;
  /** the board's corner decoration, null for none */
  flourish: WidgetFlourish | null;
  /** the mark the board puts beside its section headers, and whether it follows the words */
  header: { mark: HeaderMark | null; after: boolean };
  /** the Phosphor style for the widget's own icons, from the theme's icon style; null = regular */
  iconStyle: "fill" | "duotone" | "bold" | null;
  /** "rounded" when the theme's body font is a rounded face; null = the system font. (Monospaced is too wide for the
      widgets' rows, so a pixel or mono theme keeps the system font.) */
  design: "rounded" | null;
}
type HeaderMark = "spark" | "leaf" | "play" | "dot" | "rule" | "sign";

/* ---- colors ---- */
const rgb = (c: string): [number, number, number] => {
  const v = hexRgb(c);
  if (!v) throw new Error(`not a hex color: ${c}`);
  return v;
};
const hex = (c: number[]): string =>
  "#" +
  c
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
/** a, moved a share t (0..1) of the way to b */
export const mix = (a: string, b: string, t: number): string => {
  const x = rgb(a),
    y = rgb(b);
  return hex(x.map((v, i) => v + ((y[i] ?? 0) - v) * t));
};
const ratio = (a: string, b: string): number => contrastRatio(a, b) ?? 0;
const lum = (c: string): number => luminance(rgb(c));

/** fg, moved toward `toward` in steps until it has `min` contrast on bg. */
export function lift(
  fg: string,
  bg: string,
  min: number,
  toward: string,
): string {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = mix(fg, toward, t);
    if (ratio(c, bg) >= min) return c;
  }
  throw new Error(`${fg} cannot reach ${String(min)}:1 on ${bg}`);
}

/* ---- session marks: SVG path data (absolute or relative M L H V C S Q T A Z) to widget Path steps ---- */
const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
/** An SVG elliptical arc as cubic curves (the endpoint method, SVG 1.1 F.6). */
function arcCurves(
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  phiDeg: number,
  large: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): number[][] {
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (phiDeg * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi);
  const dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2,
    xp = cos * dx + sin * dy,
    yp = -sin * dx + cos * dy;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const scale = xp ** 2 / rx ** 2 + yp ** 2 / ry ** 2;
  if (scale > 1) {
    rx *= Math.sqrt(scale);
    ry *= Math.sqrt(scale);
  }
  const num = rx ** 2 * ry ** 2 - rx ** 2 * yp ** 2 - ry ** 2 * xp ** 2,
    den = rx ** 2 * yp ** 2 + ry ** 2 * xp ** 2,
    k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry,
    cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2,
    cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number): number =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = angle(
    (xp - cxp) / rx,
    (yp - cyp) / ry,
    (-xp - cxp) / rx,
    (-yp - cyp) / ry,
  );
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2)),
    step = dt / n,
    a = (4 / 3) * Math.tan(step / 4);
  const at = (t: number): [number, number] => [
    cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
    cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
  ];
  const d = (t: number): [number, number] => [
    -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin,
    -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos,
  ];
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const ta = t1 + i * step,
      tb = ta + step,
      [ax, ay] = at(ta),
      [bx, by] = at(tb),
      [dax, day] = d(ta),
      [dbx, dby] = d(tb);
    out.push([ax + a * dax, ay + a * day, bx - a * dbx, by - a * dby, bx, by]);
  }
  return out;
}

/** SVG path data as absolute steps of M, L, C, Q and Z only. */
export function absoluteSteps(path: string): Step[] {
  const out: Step[] = [];
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0,
    lastC: [number, number] | null = null,
    lastQ: [number, number] | null = null;
  for (const [, cmd = "", args = ""] of path.matchAll(
    /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi,
  )) {
    const n = (args.match(NUM) ?? []).map(Number),
      rel = cmd === cmd.toLowerCase(),
      C = cmd.toUpperCase();
    if (C === "Z") {
      out.push(["Z"]);
      x = sx;
      y = sy;
      lastC = lastQ = null;
      continue;
    }
    const size =
      { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[C] ?? 0;
    for (let i = 0; i + size <= n.length; i += size) {
      const a = n.slice(i, i + size),
        px = (v: number): number => (rel ? x + v : v),
        py = (v: number): number => (rel ? y + v : v);
      let c: [number, number] | null = null,
        q: [number, number] | null = null;
      if (C === "M" || C === "L" || C === "T") {
        const [nx, ny] = [px(a[0] ?? 0), py(a[1] ?? 0)];
        if (C === "T") {
          const qx: number = lastQ ? 2 * x - lastQ[0] : x,
            qy: number = lastQ ? 2 * y - lastQ[1] : y;
          out.push(["Q", qx, qy, nx, ny]);
          q = [qx, qy];
        } else out.push([C === "M" && i === 0 ? "M" : "L", nx, ny]);
        if (C === "M" && i === 0) [sx, sy] = [nx, ny];
        [x, y] = [nx, ny];
      } else if (C === "H" || C === "V") {
        if (C === "H") x = px(a[0] ?? 0);
        else y = py(a[0] ?? 0);
        out.push(["L", x, y]);
      } else if (C === "C" || C === "S") {
        const [c1x, c1y] =
          C === "S"
            ? lastC
              ? [2 * x - lastC[0], 2 * y - lastC[1]]
              : [x, y]
            : [px(a[0] ?? 0), py(a[1] ?? 0)];
        const o = C === "S" ? 0 : 2;
        const [c2x, c2y, nx, ny] = [
          px(a[o] ?? 0),
          py(a[o + 1] ?? 0),
          px(a[o + 2] ?? 0),
          py(a[o + 3] ?? 0),
        ];
        out.push(["C", c1x, c1y, c2x, c2y, nx, ny]);
        c = [c2x, c2y];
        [x, y] = [nx, ny];
      } else if (C === "Q") {
        const [qx, qy, nx, ny] = [
          px(a[0] ?? 0),
          py(a[1] ?? 0),
          px(a[2] ?? 0),
          py(a[3] ?? 0),
        ];
        out.push(["Q", qx, qy, nx, ny]);
        q = [qx, qy];
        [x, y] = [nx, ny];
      } else if (C === "A") {
        const [nx, ny] = [px(a[5] ?? 0), py(a[6] ?? 0)];
        for (const b of arcCurves(
          x,
          y,
          a[0] ?? 0,
          a[1] ?? 0,
          a[2] ?? 0,
          !!a[3],
          !!a[4],
          nx,
          ny,
        ))
          out.push(["C", ...b]);
        [x, y] = [nx, ny];
      }
      lastC = c;
      lastQ = q;
    }
  }
  return out;
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
/** SVG path data as widget Path steps, x and y in 0..1 of the box at x0, y0 that is w x h. */
const normalizedSteps = (
  path: string,
  x0: number,
  y0: number,
  w: number,
  h: number,
): Step[] =>
  absoluteSteps(path).map(([cmd, ...xy]) => [
    cmd as string,
    ...(xy as number[]).map((v, i) =>
      round(i % 2 ? (v - y0) / h : (v - x0) / w),
    ),
  ]);
/** A session mark as widget Path steps in its own box (x 2..18, y its span), and that box's height over width. */
export function widgetMark(mark: SessionMark): { d: Step[]; aspect: number } {
  const [top, bottom] = sessionMarkSpan(mark),
    h = bottom - top;
  return {
    d: normalizedSteps(sessionMarkPath(mark), 2, top, 16, h),
    aspect: round(h / 16),
  };
}

/** The board's flourish (FLOURISH_SHAPES) as widget layers in its box of w x h board px, placed as on the board. */
export interface WidgetFlourish {
  w: number;
  h: number;
  right: number;
  top: number;
  layers: (Omit<FlourishLayer, "d"> & { d: Step[] })[];
}
/** The flourish as widget layers; null for none. */
export function widgetFlourish(kind: Flourish): WidgetFlourish | null {
  if (kind === "none") return null;
  const {
    view: [vw, vh],
    w,
    h,
    right,
    top,
    layers,
  } = FLOURISH_SHAPES[kind];
  return {
    w,
    h,
    right,
    top,
    layers: layers.map((l) => ({
      ...l,
      d: normalizedSteps(l.d, 0, 0, vw, vh),
    })),
  };
}

/* ---- the theme's look beyond color ---- */
/* The board's section header marks (index.html [data-sect]); the widget keeps sentence case, as iOS widgets do. */
const HEADERS: Record<HeaderStyle, WidgetTheme["header"]> = {
  plain: { mark: null, after: false },
  ember: { mark: "spark", after: false },
  sprig: { mark: "leaf", after: false },
  sign: { mark: "sign", after: false },
  tag: { mark: null, after: false },
  rule: { mark: "rule", after: true },
  dim: { mark: "rule", after: true },
  soft: { mark: null, after: false },
  prompt: { mark: "play", after: false },
  brush: { mark: "dot", after: true },
};
const ICON_STYLE: Record<IconStyle, WidgetTheme["iconStyle"]> = {
  cutpaper: "duotone",
  duotone: "duotone",
  overprint: "duotone",
  stamp: "fill",
  patch: "fill",
  flat: "fill",
  pixel: "bold",
  line: null,
};

/* ---- the theme block ---- */
/** The page's default for each optional token, as CSS (`var(--x)` or a color-mix of two). */
const TOKEN_DEFAULTS = new Map(
  baseTokens()
    .shared.split(";")
    .map(
      (d) => [d.slice(2, d.indexOf(":")), d.slice(d.indexOf(":") + 1)] as const,
    ),
);
const both = (f: (mode: "light" | "dark") => string): Pair => ({
  light: f("light"),
  dark: f("dark"),
});

/** The widget colors and marks for one theme, each color raised to the widget's contrast floor where it falls short. */
export function widgetTheme(theme: Theme): WidgetTheme {
  /* a token as a hex color: the theme's own value, else the page's default for it (theme-css.ts baseTokens) */
  const tok = (mode: "light" | "dark", k: string): string => {
    const v = theme[mode][k] ?? TOKEN_DEFAULTS.get(k);
    const ref = v && /^var\(--([\w-]+)\)$/.exec(v),
      blend = v && /^color-mix\(in srgb,(.+) (\d+)%,(.+)\)$/.exec(v);
    if (ref?.[1]) return tok(mode, ref[1]);
    if (blend?.[1] && blend[3])
      return mix(
        cssColor(mode, blend[3]),
        cssColor(mode, blend[1]),
        Number(blend[2]) / 100,
      );
    if (!v || !hexRgb(v))
      throw new Error(
        `${theme.id} ${mode}.${k} is not a hex color: ${String(v)}`,
      );
    return hex(rgb(v));
  };
  const cssColor = (mode: "light" | "dark", v: string): string => {
    const ref = /^var\(--([\w-]+)\)$/.exec(v);
    return ref?.[1] ? tok(mode, ref[1]) : hex(rgb(v));
  };
  const ground = both((m) => tok(m, "surface")),
    ink = both((m) => tok(m, "text"));
  /* text below 18 pt needs 4.5:1; icons and marks 3:1 */
  const fit = (k: string, min: number): Pair =>
    both((m) => lift(tok(m, k), ground[m], min, ink[m]));
  /* The card under the next task. Light mode: the theme's fill. Dark mode: a deep version of a strong light-mode color
     that stands apart from the dark ground, since a bright ground in dark mode glares. */
  const base =
    ["fill", "ink", "accent"]
      .map((k) => tok("light", k))
      .find((c) => ratio(mix(c, "#000000", 0.4), ground.dark) >= 1.3) ??
    tok("light", "fill");
  let dark = base;
  while (lum(dark) > 0.08) dark = mix(dark, "#000000", 0.05);
  const best = (bg: string, picks: string[]): string =>
    picks.reduce((a, b) => (ratio(b, bg) > ratio(a, bg) ? b : a));
  const lightCard = tok("light", "fill"),
    onLight = best(lightCard, [
      tok("light", "on"),
      "#FFFFFF",
      tok("light", "text"),
    ]),
    onDark = best(dark, ["#FFFFFF", tok("dark", "text"), tok("light", "on")]);
  const card = {
    light: lift(
      lightCard,
      onLight,
      4.5,
      lum(onLight) < lum(lightCard) ? "#FFFFFF" : "#000000",
    ),
    dark,
  };
  const mark = (slot: "daily" | "weekly"): Mark => ({
    ...widgetMark(theme.slots[slot]),
    fill: both((m) => tok(m, slot)),
    deep: both((m) => tok(m, slot === "daily" ? "daily-ok" : "weekly-deep")),
  });
  return {
    id: theme.id,
    name: theme.name,
    ground,
    ink,
    muted: fit("muted", 4.5),
    accent: fit("ink", 3),
    accent2: both((m) => tok(m, "accent2")),
    card,
    onCard: { light: onLight, dark: onDark },
    warn: fit("warn", 3),
    empty: both((m) => ink[m] + "40"),
    daily: mark("daily"),
    weekly: mark("weekly"),
    flourish: widgetFlourish(theme.slots.flourish),
    header: HEADERS[theme.slots.headers],
    iconStyle: ICON_STYLE[theme.icons.style],
    design: /Nunito"|Quicksand|Rounded/.test(theme.fonts.body)
      ? "rounded"
      : null,
  };
}

/** What breaks the widget in this theme: one line per problem. */
export function widgetThemeProblems(w: WidgetTheme): string[] {
  const out: string[] = [];
  for (const m of ["light", "dark"] as const) {
    const need: [string, string, string, number][] = [
      ["ink", w.ink[m], w.ground[m], 4.5],
      ["muted", w.muted[m], w.ground[m], 4.5],
      ["accent", w.accent[m], w.ground[m], 3],
      ["warn", w.warn[m], w.ground[m], 3],
      ["onCard", w.onCard[m], w.card[m], 4.5],
    ];
    for (const [name, fg, bg, min] of need)
      if (ratio(fg, bg) < min)
        out.push(
          `${m}: ${name} ${fg} on ${bg} is ${ratio(fg, bg).toFixed(2)}:1, needs ${String(min)}:1`,
        );
  }
  if (lum(w.card.dark) > 0.08)
    out.push(`dark: card ${w.card.dark} is too bright for a dark ground`);
  for (const l of w.flourish?.layers ?? [])
    if (l.d.length > 200 || l.d.length < 2)
      out.push(`flourish layer has ${String(l.d.length)} path steps`);
  for (const s of ["daily", "weekly"] as const)
    if (w[s].d.length > 200 || w[s].d.length < 3)
      out.push(`${s} mark has ${String(w[s].d.length)} path steps`);
  return out;
}

/** widget.js with its theme block set to `w`. */
export function themed(source: string, w: WidgetTheme): string {
  const a = source.indexOf(START),
    b = source.indexOf(END);
  if (a < 0 || b < a)
    throw new Error(`widget.js has no ${START} … ${END} block`);
  const head = source.slice(a, source.indexOf("\n", a) + 1);
  return (
    source.slice(0, a) +
    head +
    `const THEME = ${JSON.stringify(w)};\n` +
    source.slice(b)
  );
}

/** The widget's json block for the theme: its look names the theme's palette. */
function widgetJson(source: string, w: WidgetTheme): string {
  const json = JSON.parse(source) as { look: { palette: string } };
  json.look.palette = `${w.name} theme: its ground, ink and accent`;
  return JSON.stringify(json, null, 2) + "\n";
}

/** demo.json dated `today` (YYYY-MM-DD): `at` now, `day` today, weekStart/weekEnd the week of today from Monday. */
export function demoData(
  source: string,
  today: string,
  now = new Date(),
): string {
  const d = JSON.parse(source) as Record<string, unknown>,
    monday = weekStartOf(today);
  d.at = now.toISOString();
  if ("day" in d) d.day = today;
  if ("weekStart" in d) {
    d.weekStart = monday;
    d.weekEnd = addDays(monday, 6);
  }
  return JSON.stringify(d, null, 2) + "\n";
}

const read = (widget: string, file: string): string =>
  readFileSync(join(ROOT, "widgets", widget, file), "utf8");

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2),
    themes = loadThemes(),
    def = themes.find((t) => t.id === DEFAULT_THEME_ID);
  if (!def) throw new Error("no default theme");
  const template = widgetTheme(def);
  if (args.includes("--check")) {
    const problems: string[] = [];
    for (const t of themes) {
      try {
        problems.push(
          ...widgetThemeProblems(widgetTheme(t)).map((p) => `${t.id}: ${p}`),
        );
      } catch (e) {
        problems.push(`${t.id}: ${(e as Error).message}`);
      }
    }
    for (const w of WIDGETS) {
      const src = read(w, "widget.js");
      if (themed(src, template) !== src)
        problems.push(
          `widgets/${w}/widget.js: its theme block is stale; run pnpm widgets --fix`,
        );
    }
    if (problems.length) {
      console.error("widgets:\n  " + problems.join("\n  "));
      process.exit(1);
    }
    console.log(`widgets: ${String(themes.length)} themes ok`);
  } else if (args.includes("--fix")) {
    for (const w of WIDGETS)
      writeFileSync(
        join(ROOT, "widgets", w, "widget.js"),
        themed(read(w, "widget.js"), template),
      );
    console.log(`widgets: template blocks set to ${def.id}`);
  } else {
    const id = args.find((a) => !a.startsWith("--")),
      theme = themes.find((t) => t.id === id);
    if (!theme) {
      console.error(
        `usage: pnpm widgets <theme> [--demo] [--out <dir>]; themes: ${themes.map((t) => t.id).join(", ")}`,
      );
      process.exit(1);
    }
    const o = args.indexOf("--out"),
      out = (o >= 0 && args[o + 1]) || join(ROOT, "widgets/out", theme.id),
      w = widgetTheme(theme),
      today = new Date().toLocaleDateString("en-CA");
    for (const name of WIDGETS) {
      const dir = join(out, name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "widget.js"), themed(read(name, "widget.js"), w));
      writeFileSync(
        join(dir, "widget.json"),
        widgetJson(read(name, "widget.json"), w),
      );
      if (args.includes("--demo"))
        writeFileSync(
          join(dir, "data.json"),
          demoData(read(name, "demo.json"), today),
        );
      console.log(`wrote ${dir}`);
    }
  }
}
