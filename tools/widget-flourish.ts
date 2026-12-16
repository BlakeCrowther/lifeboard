// A theme's flourish (src/packages/themes/lib/flourish.ts) redrawn as widget Path layers, so a widget carries the same
// faint corner decoration as the board. Geometry is the board's, in its own viewBox; x and y go from 0 to 1 of the box.
import type { Flourish } from "../src/packages/themes/lib/slots.ts";
import { absoluteSteps, type Step } from "./widgets.ts";

/** One shape: filled or stroked in a theme tone, at an opacity. lineWidth is in board pixels. */
export interface FlourishLayer {
  d: Step[];
  tone: "accent" | "accent2" | "ink";
  opacity: number;
  fill?: boolean;
  lineWidth?: number;
  lineCap?: "round";
}
/** The layers in a box of w x h board pixels whose top right sits `right` and `top` pixels in from the container's. */
export interface WidgetFlourish {
  w: number;
  h: number;
  right: number;
  top: number;
  layers: FlourishLayer[];
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** SVG path data in a vw x vh viewBox as widget steps in 0..1. */
const steps = (path: string, vw: number, vh: number): Step[] =>
  absoluteSteps(path).map(([cmd, ...xy]) => [
    cmd as string,
    ...(xy as number[]).map((v, i) => r3(i % 2 ? v / vh : v / vw)),
  ]);

/* sunburst: quarter discs around the top right corner */
function sunburst(): WidgetFlourish {
  const disc = (
    r: number,
    tone: "accent" | "accent2",
    opacity: number,
  ): FlourishLayer => ({
    d: steps(
      `M140 0V${String(r)}A${String(r)} ${String(r)} 0 0 1 ${String(140 - r)} 0Z`,
      140,
      140,
    ),
    tone,
    opacity,
    fill: true,
  });
  return {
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

/* fern: a curving stem with paired leaves, as the board draws it */
function fern(): WidgetFlourish {
  let leaves = "";
  const stem: string[] = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14,
      x = 14 + 104 * u + 16 * Math.sin(u * 2.6),
      y = 154 - 144 * u;
    stem.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
    if (i === 0 || i === 14) continue;
    const len = 26 * (1 - u) + 5,
      ry = 3 - 1.6 * u;
    for (const side of [-1, 1]) {
      const a = ((-56 - u * 14 + side * 58) * Math.PI) / 180,
        [c, s] = [Math.cos(a), Math.sin(a)],
        [x1, y1, x2, y2] = [x, y, x + c * len, y + s * len];
      const arc = `${(len / 2).toFixed(2)} ${ry.toFixed(2)} ${((a * 180) / Math.PI).toFixed(1)} 0 1`;
      leaves += `M${x1.toFixed(2)} ${y1.toFixed(2)}A${arc} ${x2.toFixed(2)} ${y2.toFixed(2)}A${arc} ${x1.toFixed(2)} ${y1.toFixed(2)}Z`;
    }
  }
  return {
    w: 190,
    h: 210,
    right: -12,
    top: -14,
    layers: [
      { d: steps(leaves, 140, 160), tone: "accent", opacity: 0.16, fill: true },
      {
        d: steps(stem.join(""), 140, 160),
        tone: "accent",
        opacity: 0.16,
        lineWidth: 1.4,
      },
    ],
  };
}

/* contours: nested closed loops, like a map's height lines */
function contours(): WidgetFlourish {
  let d = "";
  for (let i = 1; i <= 7; i++)
    d += `M${String(80 - i * 10)} 60 C${String(80 - i * 10)} ${String(60 - i * 9)} ${String(90 + i * 4)} ${String(52 - i * 9)} ${String(96 + i * 9)} ${String(60 - i * 3)} S${String(86 + i * 5)} ${String(66 + i * 9)} ${String(78 - i * 3)} ${String(64 + i * 8)} S${String(80 - i * 10)} ${String(70 + i * 2)} ${String(80 - i * 10)} 60Z`;
  return {
    w: 280,
    h: 230,
    right: -40,
    top: -50,
    layers: [
      { d: steps(d, 180, 140), tone: "ink", opacity: 0.14, lineWidth: 1 },
    ],
  };
}

/* enso: one brushed open circle */
function enso(): WidgetFlourish {
  const at = (deg: number): string => {
    const a = (deg * Math.PI) / 180;
    return `${(50 + 36 * Math.cos(a)).toFixed(2)} ${(50 + 36 * Math.sin(a)).toFixed(2)}`;
  };
  /* the board's dash shows 205 of the 226 circumference, from 120 degrees */
  const end = 120 + (205 / 226) * 360;
  return {
    w: 260,
    h: 260,
    right: -40,
    top: -50,
    layers: [
      {
        d: steps(`M${at(120)}A36 36 0 1 1 ${at(end)}`, 100, 100),
        tone: "ink",
        opacity: 0.07,
        lineWidth: 9,
        lineCap: "round",
      },
    ],
  };
}

/** The flourish as widget layers; null for none. */
export function widgetFlourish(kind: Flourish): WidgetFlourish | null {
  switch (kind) {
    case "sunburst":
      return sunburst();
    case "fern":
      return fern();
    case "contours":
      return contours();
    case "enso":
      return enso();
    case "none":
      return null;
  }
}
