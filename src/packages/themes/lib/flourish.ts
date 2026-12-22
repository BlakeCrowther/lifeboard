/* A theme's flourish: one large, faint decoration behind the top of the board. Colored by theme tokens.
   Kept as path data so the iPhone widgets (tools/widgets.ts) draw the same shapes. */
import type { Flourish } from "./slots.ts";

/** One shape: filled, or stroked lineWidth wide, in a theme tone at an opacity. d is SVG path data in the viewBox. */
export interface FlourishLayer {
  d: string;
  tone: "accent" | "accent2" | "ink";
  opacity: number;
  fill?: boolean;
  lineWidth?: number;
  lineCap?: "round";
}
/** A viewBox drawn in a box of w x h px whose top right sits `right` and `top` px in from its container's. */
export interface FlourishShape {
  view: [number, number];
  w: number;
  h: number;
  right: number;
  top: number;
  brush?: boolean;
  layers: FlourishLayer[];
}

const f1 = (v: number): string => v.toFixed(1);

/* a curving stem with paired leaves; each leaf is an ellipse from the stem, drawn as two half arcs */
function fern(): FlourishShape {
  let leaves = "";
  const stem: string[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14,
      x = 14 + 104 * u + 16 * Math.sin(u * 2.6),
      y = 154 - 144 * u;
    stem.push(`${i ? "L" : "M"}${f1(x)} ${f1(y)}`);
    if (i === 0 || i === 14) continue;
    const len = 26 * (1 - u) + 5,
      arc = `${f1(len / 2)} ${f1(3 - 1.6 * u)}`;
    for (const side of [-1, 1]) {
      const deg = -56 - u * 14 + side * 58,
        a = (deg * Math.PI) / 180;
      const tip = `${f1(x + Math.cos(a) * len)} ${f1(y + Math.sin(a) * len)}`;
      leaves += `M${f1(x)} ${f1(y)}A${arc} ${String(deg)} 0 1 ${tip}A${arc} ${String(deg)} 0 1 ${f1(x)} ${f1(y)}Z`;
    }
  }
  return {
    view: [140, 160],
    w: 190,
    h: 210,
    right: -12,
    top: -14,
    layers: [
      { d: leaves, tone: "accent", opacity: 0.16, fill: true },
      { d: stem.join(""), tone: "accent", opacity: 0.16, lineWidth: 1.4 },
    ],
  };
}
/* nested closed loops, like a map's height lines */
function contours(): FlourishShape {
  let d = "";
  for (let i = 1; i <= 7; i++)
    d += `M${String(80 - i * 10)} 60 C${String(80 - i * 10)} ${String(60 - i * 9)} ${String(90 + i * 4)} ${String(52 - i * 9)} ${String(96 + i * 9)} ${String(60 - i * 3)} S${String(86 + i * 5)} ${String(66 + i * 9)} ${String(78 - i * 3)} ${String(64 + i * 8)} S${String(80 - i * 10)} ${String(70 + i * 2)} ${String(80 - i * 10)} 60Z`;
  return {
    view: [180, 140],
    w: 280,
    h: 230,
    right: -40,
    top: -50,
    layers: [{ d, tone: "ink", opacity: 0.14, lineWidth: 1 }],
  };
}
/* quarter discs around the top right corner */
function sunburst(): FlourishShape {
  const disc = (
    r: number,
    tone: "accent" | "accent2",
    opacity: number,
  ): FlourishLayer => ({
    d: `M140 0V${String(r)}A${String(r)} ${String(r)} 0 0 1 ${String(140 - r)} 0Z`,
    tone,
    opacity,
    fill: true,
  });
  return {
    view: [140, 140],
    w: 240,
    h: 240,
    right: 0,
    top: 0,
    layers: [
      disc(124, "accent2", 0.08),
      disc(96, "accent", 0.07),
      disc(68, "accent2", 0.12),
      disc(40, "accent", 0.12),
    ],
  };
}
/* one brushed open circle: 205 of its 226 circumference, from 120 degrees */
function enso(): FlourishShape {
  const at = (deg: number): string =>
    `${(50 + 36 * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(50 + 36 * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  return {
    view: [100, 100],
    w: 260,
    h: 260,
    right: -40,
    top: -50,
    brush: true,
    layers: [
      {
        d: `M${at(120)}A36 36 0 1 1 ${at(120 + (205 / 226) * 360)}`,
        tone: "ink",
        opacity: 0.07,
        lineWidth: 9,
        lineCap: "round",
      },
    ],
  };
}
/** Each flourish's shapes, for the board and the widgets. */
export const FLOURISH_SHAPES: Record<
  Exclude<Flourish, "none">,
  FlourishShape
> = {
  sunburst: sunburst(),
  fern: fern(),
  contours: contours(),
  enso: enso(),
};

const CSS_TONE: Record<FlourishLayer["tone"], string> = {
  accent: "var(--accent)",
  accent2: "var(--accent2)",
  ink: "var(--text)",
};
/** SVG markup for a flourish, positioned from the top right of its container; '' for none. */
export function flourish(kind: Flourish): string {
  if (kind === "none") return "";
  const f = FLOURISH_SHAPES[kind];
  const paths = f.layers.map((l) => {
    const paint = l.fill
      ? `fill="${CSS_TONE[l.tone]}"`
      : `fill="none" stroke="${CSS_TONE[l.tone]}" stroke-width="${String(l.lineWidth)}"${l.lineCap ? ` stroke-linecap="${l.lineCap}"` : ""}`;
    return `<path d="${l.d}" ${paint} opacity="${String(l.opacity)}"${f.brush ? ' filter="url(#lb-brush)"' : ""}/>`;
  });
  return `<svg style="right:${String(f.right)}px;top:${String(f.top)}px;width:${String(f.w)}px;height:${String(f.h)}px" viewBox="0 0 ${String(f.view[0])} ${String(f.view[1])}">${paths.join("")}</svg>`;
}
/** SVG filters the brush, pen and pixel looks refer to by id; the page holds one copy. */
export const THEME_FILTERS =
  '<svg id="lbFx" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><filter id="lb-brush" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="2"/><feDisplacementMap in="SourceGraphic" scale="1.5"/></filter><filter id="lb-pen" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".35" numOctaves="1" seed="7"/><feDisplacementMap in="SourceGraphic" scale=".9"/></filter><filter id="lb-pixel" x="0" y="0" width="100%" height="100%"><feFlood x="1" y="1" height="1" width="1"/><feComposite width="2" height="2"/><feTile result="grid"/><feComposite in="SourceGraphic" in2="grid" operator="in"/><feMorphology operator="dilate" radius="1"/></filter></defs></svg>';
