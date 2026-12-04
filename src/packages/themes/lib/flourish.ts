/* A theme's flourish: one large, faint decoration behind the top of the board. Colored by theme tokens. */
import type { Flourish } from "./slots.ts";

function fern(): string {
  let leaves = "";
  const stem: string[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14,
      x = 14 + 104 * u + 16 * Math.sin(u * 2.6),
      y = 154 - 144 * u;
    stem.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    if (i > 0 && i < 14) {
      const len = 26 * (1 - u) + 5;
      for (const side of [-1, 1])
        leaves += `<ellipse cx="${(len / 2).toFixed(1)}" cy="0" rx="${(len / 2).toFixed(1)}" ry="${(3 - 1.6 * u).toFixed(1)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${String(-56 - u * 14 + side * 58)})"/>`;
    }
  }
  return `<svg style="right:-12px;top:-14px;width:190px;height:210px;opacity:.16" viewBox="0 0 140 160"><g fill="var(--accent)">${leaves}</g><polyline points="${stem.join(" ")}" fill="none" stroke="var(--accent)" stroke-width="1.4"/></svg>`;
}
function contours(): string {
  let s = "";
  for (let i = 1; i <= 7; i++)
    s += `<path d="M${String(80 - i * 10)} 60 C${String(80 - i * 10)} ${String(60 - i * 9)} ${String(90 + i * 4)} ${String(52 - i * 9)} ${String(96 + i * 9)} ${String(60 - i * 3)} S${String(86 + i * 5)} ${String(66 + i * 9)} ${String(78 - i * 3)} ${String(64 + i * 8)} S${String(80 - i * 10)} ${String(70 + i * 2)} ${String(80 - i * 10)} 60Z"/>`;
  return `<svg style="right:-40px;top:-50px;width:280px;height:230px;opacity:.14" viewBox="0 0 180 140"><g fill="none" stroke="var(--text)" stroke-width="1">${s}</g></svg>`;
}
/** SVG markup for a flourish, positioned from the top right of its container; '' for none. */
export function flourish(kind: Flourish): string {
  switch (kind) {
    case "sunburst":
      return '<svg style="right:0;top:0;width:240px;height:240px" viewBox="0 0 140 140"><circle cx="140" cy="0" r="124" fill="var(--accent2)" opacity=".08"/><circle cx="140" cy="0" r="96" fill="var(--accent)" opacity=".07"/><circle cx="140" cy="0" r="68" fill="var(--accent2)" opacity=".12"/><circle cx="140" cy="0" r="40" fill="var(--accent)" opacity=".12"/></svg>';
    case "fern":
      return fern();
    case "contours":
      return contours();
    case "enso":
      return '<svg style="right:-40px;top:-50px;width:260px;height:260px;opacity:.07" viewBox="0 0 100 100"><circle cx="50" cy="50" r="36" fill="none" stroke="var(--text)" stroke-width="9" stroke-linecap="round" stroke-dasharray="205 226" transform="rotate(120 50 50)" filter="url(#lb-brush)"/></svg>';
    case "none":
      return "";
  }
}
/** SVG filters the brush, pen and pixel looks refer to by id; the page holds one copy. */
export const THEME_FILTERS =
  '<svg id="lbFx" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="lb-brush" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="2"/><feDisplacementMap in="SourceGraphic" scale="1.5"/></filter><filter id="lb-pen" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".35" numOctaves="1" seed="7"/><feDisplacementMap in="SourceGraphic" scale=".9"/></filter><filter id="lb-pixel" x="0" y="0" width="100%" height="100%"><feFlood x="1" y="1" height="1" width="1"/><feComposite width="2" height="2"/><feTile result="grid"/><feComposite in="SourceGraphic" in2="grid" operator="in"/><feMorphology operator="dilate" radius="1"/></filter></defs></svg>';
