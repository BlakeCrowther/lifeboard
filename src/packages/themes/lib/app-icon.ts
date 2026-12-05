// The app icon: the theme's paper color with "lb" in its wordmark font, in the text color (themes/README.md).
// One painter for the tab icon (ui/shared/theme.ts) and the desktop app icon (tools/app-icon.ts), so they can't drift.
// paintAppIcon is self-contained (no closures, no imports): tools/app-icon.ts sends its source into a browser page.
import type { InstalledTheme } from "./slots.ts";

export interface AppIconSpec {
  /** canvas side in px; the tile is drawn on a 64-unit grid scaled to fit inside `inset` */
  size: number;
  /** empty margin around the tile in px (macOS icons leave one for the drop shadow); 0 fills the canvas */
  inset: number;
  paper: string;
  ink: string;
  /** a CSS color for a drop shadow under the tile, or '' for none */
  shadow: string;
  wordmark: Pick<
    InstalledTheme["wordmark"],
    "family" | "weight" | "case" | "style"
  >;
}

/** Paints the icon onto a 2D context the size of `spec.size`. */
export function paintAppIcon(
  c: CanvasRenderingContext2D,
  spec: AppIconSpec,
): void {
  const { inset, wordmark: w } = spec,
    k = (spec.size - 2 * inset) / 64;
  c.save();
  if (spec.shadow) {
    c.shadowColor = spec.shadow;
    c.shadowBlur = 1.75 * k;
    c.shadowOffsetY = 0.75 * k;
  }
  c.fillStyle = spec.paper;
  c.beginPath();
  c.roundRect(inset, inset, 64 * k, 64 * k, 14 * k);
  c.fill();
  c.restore();
  c.fillStyle = spec.ink;
  c.font = `${w.style === "italic" ? "italic " : ""}${String(w.weight)} ${String(40 * k)}px ${w.family}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(
    w.case === "uppercase" ? "LB" : "lb",
    inset + 32 * k,
    inset + 35 * k,
    56 * k,
  );
}

/** The theme's paper and text colors for one mode, as the swatch lists them (bg, accent, accent2, text). */
export const appIconColors = (
  t: InstalledTheme,
  mode: "light" | "dark",
): { paper: string; ink: string } => ({
  paper: t.swatch[mode][0] ?? "",
  ink: t.swatch[mode][3] ?? "",
});
