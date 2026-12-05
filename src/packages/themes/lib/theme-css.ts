/* Turns themes into the token CSS, fonts link and first-paint script that tools/themes.ts writes into index.html.
   Cascade: base (derived defaults, :root) < a theme's light block < that theme's dark blocks. The default theme also
   applies when no theme id is set, so the page is styled before any script runs. */
import { OPTIONAL_TOKENS, REQUIRED_TOKENS, type Theme } from "./schema.ts";
import {
  DEFAULT_THEME_ID,
  slotAttributes,
  type InstalledTheme,
} from "./slots.ts";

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
];
const decl = (pairs: readonly (readonly [string, string | number])[]): string =>
  pairs.map(([k, v]) => `--${k}:${String(v)}`).join(";");
const DARK_QUERY = "@media (prefers-color-scheme: dark)";

/** Defaults for every optional token, derived from the required ones, as declaration lists: shared, then per mode. */
export function baseTokens(): { shared: string; light: string; dark: string } {
  const shared = decl([
    ["edge", "transparent"],
    ["tabon", "var(--text)"],
    ["tabtext", "var(--bg)"],
    ["tbtn", "var(--accent2)"],
    ["cta", "var(--fill)"],
    ["tex", "none"],
    ["blur", "color-mix(in srgb,var(--bg) 86%,transparent)"],
    ["hot", "color-mix(in srgb,var(--accent) 16%,var(--surface))"],
    ["raise", "var(--surface)"],
    ["panel", "var(--surface)"],
    ["soft", "var(--muted)"],
    ["cal-a", "var(--a-plan)"],
    ["cal-b", "var(--a-home)"],
    ["cal-c", "var(--a-money)"],
    ["r1", "var(--accent)"],
    ["r2", "var(--accent)"],
    ["r3", "var(--accent)"],
    ["r4", "var(--good)"],
    ["amber", "var(--accent2)"],
    ["warn", "var(--accent2)"],
    ["daily", "var(--accent)"],
    ["daily-ok", "var(--ink)"],
    ["daily-bg", "var(--sunk)"],
    ["weekly", "var(--accent2)"],
    ["weekly-deep", "color-mix(in srgb,var(--accent2) 76%,var(--text))"],
    ...AREAS.map((a) => [`a-${a}`, "var(--ink)"] as const),
    ...AREAS.map(
      (a) =>
        [
          `t-${a}`,
          `color-mix(in srgb,var(--a-${a}) var(--tint),var(--surface))`,
        ] as const,
    ),
    ["num", "var(--display)"],
    ["lab", "var(--sans)"],
    ["dz", 1],
    ["wm-scale", 1],
    ["wm-style", "normal"],
    ["chk-rot", "0deg"],
    ["isw", 1.8],
    ["icap", "round"],
    ["ijoin", "round"],
    ["ease", "cubic-bezier(.2,.8,.2,1)"],
  ]);
  const light =
    "color-scheme:light;" +
    decl([
      ["lift", "0 10px 30px rgba(70,45,10,.18)"],
      ["pop", "0 14px 34px rgba(70,45,10,.3)"],
      ["scrim", "rgba(20,14,6,.4)"],
      ["blend", "multiply"],
      ["mc-warm", "#d0612c"],
      ["mc-sun", "#e0a526"],
      ["mc-sunD", "#c98418"],
      ["mc-leaf", "#7c8b3a"],
      ["mc-leafL", "#9aa94f"],
      ["mc-sky", "#2a7f7a"],
      ["mc-plum", "#8a4f6e"],
      ["mc-earth", "#8a5a3a"],
      ["mc-paper", "#efe0c2"],
      ["mc-ink", "#2a2420"],
      ["mc-sh", "rgba(70,40,10,.28)"],
    ]);
  const dark =
    "color-scheme:dark;" +
    decl([
      ["lift", "0 10px 30px rgba(0,0,0,.5)"],
      ["pop", "0 14px 34px rgba(0,0,0,.6)"],
      ["scrim", "rgba(0,0,0,.6)"],
      ["blend", "screen"],
      ["mc-warm", "#e0763f"],
      ["mc-sun", "#e8b440"],
      ["mc-sunD", "#d6962a"],
      ["mc-leaf", "#97a64e"],
      ["mc-leafL", "#b2c060"],
      ["mc-sky", "#3a9a93"],
      ["mc-plum", "#a8678a"],
      ["mc-earth", "#a8734d"],
      ["mc-sh", "rgba(0,0,0,.5)"],
    ]);
  return { shared, light, dark };
}
/** Where a token set's light and dark halves apply: `light` always, `dark` when dark is picked, `deviceDark` on a dark device. */
export interface ModeScope {
  readonly light: string;
  readonly dark: string;
  readonly deviceDark: string;
}
/** The board's scope for a root selector: Mode (`data-theme`) light or dark wins over the device. */
const boardScope = (root: string): ModeScope => ({
  light: root,
  dark: `${root}[data-theme="dark"]`,
  deviceDark: `${root}:not([data-theme="light"])`,
});
/** The one cascade both the board and the gallery use: light tokens, then dark ones for a dark device and for dark picked. */
export const modeCss = (
  scope: ModeScope,
  light: string,
  dark: string,
): string =>
  `${scope.light}{${light}}\n${DARK_QUERY}{${scope.deviceDark}{${dark}}}\n${scope.dark}{${dark}}`;

/** Defaults for every optional token; a theme overrides any of them. */
export function baseCss(): string {
  const { shared, light, dark } = baseTokens();
  return modeCss(boardScope(":root"), `${shared};${light}`, dark);
}

const paletteDecl = (p: Record<string, string | undefined>): string =>
  decl(
    [...REQUIRED_TOKENS, ...OPTIONAL_TOKENS].flatMap((k) =>
      p[k] == null ? [] : [[k, p[k]] as const],
    ),
  );

/** One theme's tokens as declaration lists: shape and type (`fixed`), then each mode's palette. */
export function themeTokens(theme: Theme): {
  fixed: string;
  light: string;
  dark: string;
} {
  const { fonts: f, shape: s, icons: i } = theme;
  const fixed = decl([
    ["sans", f.body],
    ["display", f.display],
    ...(f.numerals ? [["num", f.numerals] as const] : []),
    ...(f.labels ? [["lab", f.labels] as const] : []),
    ["dz", f.displayScale],
    ["wm", f.wordmark.family],
    ["wm-w", f.wordmark.weight],
    ["wm-ls", f.wordmark.spacing],
    ["wm-tt", f.wordmark.case],
    ["wm-style", f.wordmark.style],
    ["wm-scale", f.wordmark.scale],
    ["r", s.radius],
    ["r-s", s.radiusSmall],
    ["r-pill", s.pill],
    ["r-btn", s.button],
    ["bw", s.border],
    ["tint", s.tint],
    ["chk-r", s.check],
    ["chk-rot", s.checkTilt],
    ["isw", i.stroke],
    ["icap", i.cap],
    ["ijoin", i.join],
    ["ease", theme.motion.ease],
  ]);
  return {
    fixed,
    light: paletteDecl(theme.light),
    dark: paletteDecl(theme.dark),
  };
}
/** One theme's tokens: shape, type and the light palette, then the dark palette for a dark device and for Mode = dark. */
export function themeCss(theme: Theme): string {
  const root =
    theme.id === DEFAULT_THEME_ID
      ? `:root:is(:not([data-theme-id]),[data-theme-id="${theme.id}"])`
      : `:root[data-theme-id="${theme.id}"]`;
  const { fixed, light, dark } = themeTokens(theme);
  return modeCss(boardScope(root), `${fixed};${light}`, dark);
}

/** The whole generated token block: base, the default theme, then the rest. */
export function themesCss(themes: readonly Theme[]): string {
  return [baseCss(), ...themes.map(themeCss)].join("\n");
}

/** Google Fonts stylesheet URL for a theme's faces. */
export const fontsHref = (theme: Theme): string =>
  theme.fonts.google.length
    ? `https://fonts.googleapis.com/css2?${theme.fonts.google.map((g) => `family=${g}`).join("&")}&display=swap`
    : "";

/** The first hex color in a palette value (a value may be a gradient or a mix). */
export const firstHex = (v: string | undefined): string =>
  /#[0-9a-f]{3,8}/i.exec(v ?? "")?.[0] ?? "#888888";
/** The part of a theme the running board reads (installed.ts). */
export function installedTheme(
  theme: Theme,
  defaultFontsHref: string,
): InstalledTheme {
  const href = fontsHref(theme),
    sw = (p: Record<string, string | undefined>): string[] => [
      firstHex(p["bg"]),
      firstHex(p["accent"]),
      firstHex(p["accent2"]),
      firstHex(p["text"]),
    ];
  const { scale: _scale, ...wordmark } = theme.fonts.wordmark;
  return {
    id: theme.id,
    name: theme.name,
    tag: theme.tag,
    vibe: theme.vibe,
    icons: { style: theme.icons.style, line: theme.icons.line },
    slots: theme.slots,
    ease: theme.motion.ease,
    sound: theme.sound,
    voice: theme.voice,
    wordmark,
    fontsHref: href === defaultFontsHref ? "" : href,
    swatch: { light: sw(theme.light), dark: sw(theme.dark) },
  };
}

/** Inline script for the page head: applies the stored theme (localStorage `lb-theme-id`) and density before first paint. */
export function bootScript(themes: readonly InstalledTheme[]): string {
  const table = Object.fromEntries(
    themes.map((t) => [t.id, [slotAttributes(t), t.fontsHref]]),
  );
  return `(function(){var T=${JSON.stringify(table)},d=document.documentElement,id,den;try{id=localStorage.getItem("lb-theme-id");den=localStorage.getItem("lb-density")}catch(e){}if(!T[id])id=${JSON.stringify(DEFAULT_THEME_ID)};var t=T[id];for(var k in t[0])d.dataset[k]=t[0][k];if(t[1]){var l=document.createElement("link");l.rel="stylesheet";l.id="themeFonts";l.href=t[1];document.head.appendChild(l)}if(den==="compact")d.dataset.density=den})();`;
}
