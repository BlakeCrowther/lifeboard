/* A day's progress mark: what the week row draws for tasks done ÷ the day's pace (SPEC.md Ring %), one renderer per
   PROGRESS_MARKS value, plus each mark's own overflow look for tasks done past a full ring. Each returns inner SVG for a
   40×40 viewBox, colored only by theme tokens. `.pm-arc` marks a stroke that sweeps in when the day's count grows;
   `.pm-tip`, `.pm-flame` and `.pm-over` are animated by the stylesheet. */
import type { ProgressMark } from "./slots.ts";

let uid = 0;
const nextId = (): string => "pm" + String(++uid);
const litOf = (p: number, steps: number): number =>
  p >= 1
    ? steps
    : p <= 0
      ? 0
      : Math.min(steps - 1, Math.max(1, Math.round(p * steps)));
const arc = (r: number, p: number): string => {
  const c = 2 * Math.PI * r;
  return `stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 20 20)"`;
};
const at = (r: number, deg: number, cx = 20, cy = 20): string =>
  `${(cx + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(cy + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;

type Renderer = (p: number, of: number) => string;
const RENDERERS: Readonly<Record<ProgressMark, Renderer>> = {
  ring: (p) =>
    `<circle cx="20" cy="20" r="15" fill="${p >= 1 ? "color-mix(in srgb,var(--good) 13%,transparent)" : "none"}" stroke="var(--sunk)" stroke-width="5"/><circle class="pm-arc" cx="20" cy="20" r="15" fill="none" stroke="${p >= 1 ? "var(--good)" : "var(--accent)"}" stroke-width="5" stroke-linecap="round" ${arc(15, p)}/>`,
  ember: (p) => {
    const id = nextId();
    return (
      `<defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="var(--accent2)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs><circle cx="20" cy="20" r="15" fill="${p >= 1 ? "color-mix(in srgb,var(--accent2) 22%,transparent)" : "none"}" stroke="var(--sunk)" stroke-width="5"/>` +
      (p > 0
        ? `<circle class="pm-arc${p >= 1 ? " full" : ""}" cx="20" cy="20" r="15" fill="none" stroke="url(#${id})" stroke-width="5" stroke-linecap="round" ${arc(15, p)}${p >= 1 ? ' style="filter:drop-shadow(0 0 3px var(--accent))"' : ""}/>`
        : "") +
      (p > 0 && p < 1
        ? `<circle class="pm-tip" cx="${at(15, -90 + 360 * p).replace(" ", '" cy="')}" r="3.6" fill="var(--accent2)" stroke="var(--surface)" stroke-width="1.2" style="filter:drop-shadow(0 0 3px var(--accent))"/>`
        : "") +
      (p >= 1
        ? '<path class="pm-flame" d="M20 26.5c-2.6 0-4.3-1.8-4.3-4.2 0-2.5 1.9-3.7 2.5-6.3 1.3 1 1.9 2.4 1.9 3.7.7-.5 1.2-1.3 1.3-2.4 1.4 1.2 2.9 3.2 2.9 5 0 2.4-1.7 4.2-4.3 4.2z" fill="var(--accent)"/>'
        : "")
    );
  },
  treering: (p) => {
    const k = 5,
      lit = litOf(p, k);
    let s = "";
    for (let i = k - 1; i >= 0; i--)
      s += `<circle cx="${String(20 + (i % 2 ? 0.5 : -0.4))}" cy="${String(20 + (i % 3 ? 0.4 : -0.3))}" r="${(3.5 + i * 3.1).toFixed(1)}" fill="${i === k - 1 ? "var(--surface)" : "none"}" stroke="${i < lit ? "var(--accent)" : "var(--sunk)"}" stroke-width="${i < lit ? "2.4" : "1.8"}"/>`;
    return s + '<circle cx="20" cy="20" r="1.5" fill="var(--accent2)"/>';
  },
  summit: (p) => {
    const id = nextId(),
      M = "M2 36 L15 8 L22 21 L28 13 L38 36Z";
    return `<defs><clipPath id="${id}"><rect x="0" y="${(36 - 28 * p).toFixed(1)}" width="40" height="40"/></clipPath></defs><path d="${M}" fill="var(--sunk)"/><path d="${M}" fill="${p >= 1 ? "var(--good)" : "var(--accent)"}" clip-path="url(#${id})"/><path d="${M}" fill="none" stroke="var(--text)" stroke-width="1.6" stroke-linejoin="round"/>${p >= 1 ? '<path class="pm-flame" d="M15 8V1.5l6.5 2.4L15 6.2" fill="var(--bad)" stroke="var(--text)" stroke-width="1.1" stroke-linejoin="round"/>' : ""}`;
  },
  tide: (p) => {
    const id = nextId(),
      y = 35 - 30 * p,
      wave = (o: number): string =>
        `M-10 ${(y + o).toFixed(1)} q5 -4 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 V42 H-10Z`;
    return `<defs><clipPath id="${id}"><circle cx="20" cy="20" r="15"/></clipPath></defs><circle cx="20" cy="20" r="15" fill="var(--sunk)"/>${p > 0 ? `<g clip-path="url(#${id})"><path d="${wave(-3)}" fill="var(--accent)" opacity=".4" transform="translate(5 0)"/><path d="${wave(0)}" fill="${p >= 1 ? "var(--good)" : "var(--accent)"}"/></g>` : ""}<circle cx="20" cy="20" r="15" fill="none" stroke="var(--line2)" stroke-width="1.2"/>`;
  },
  moon: (p) =>
    `<circle cx="20" cy="20" r="14" fill="var(--sunk)"/>${p > 0 ? `<path d="M20 6 A14 14 0 0 1 20 34 A${(14 * Math.abs(1 - 2 * p)).toFixed(2)} 14 0 0 ${p > 0.5 ? "1" : "0"} 20 6Z" fill="var(--accent)"${p >= 1 ? ' style="filter:drop-shadow(0 0 4px var(--accent))"' : ""}/>` : ""}<circle cx="24" cy="15" r="2.2" fill="var(--bg)" opacity=".16"/><circle cx="16" cy="25" r="1.5" fill="var(--bg)" opacity=".14"/><circle cx="25" cy="26" r="1" fill="var(--bg)" opacity=".14"/>`,
  stamp: (p) =>
    `<rect x="6" y="6" width="28" height="28" fill="var(--surface)"/><rect x="6" y="${(34 - 28 * p).toFixed(1)}" width="28" height="${(28 * p).toFixed(1)}" fill="var(--accent)"/><rect x="8.5" y="${(36.5 - 28 * p).toFixed(1)}" width="28" height="${(28 * p).toFixed(1)}" fill="var(--accent2)" opacity=".5" style="mix-blend-mode:var(--blend)"/><rect x="6" y="6" width="28" height="28" fill="none" stroke="var(--text)" stroke-width="2"/>`,
  bar: (p, of) => {
    const segs = Math.min(7, Math.max(3, of)),
      lit = litOf(p, segs),
      w = (34 - (segs - 1) * 2) / segs;
    let s = "";
    for (let i = 0; i < segs; i++)
      s += `<rect x="${(3 + i * (w + 2)).toFixed(2)}" y="15" width="${w.toFixed(2)}" height="10" fill="${i < lit ? "var(--text)" : "none"}" stroke="var(--text)" stroke-width="1"/>`;
    return (
      s +
      (p >= 1
        ? '<rect x="3" y="28" width="34" height="2" fill="var(--accent)"/>'
        : "")
    );
  },
  petals: (p) => {
    const k = 6,
      lit = litOf(p, k);
    let s = "";
    for (let i = 0; i < k; i++)
      s += `<ellipse cx="20" cy="9.5" rx="5" ry="7.5" fill="${i < lit ? "var(--accent)" : "var(--sunk)"}" transform="rotate(${String(i * 60)} 20 20)"/>`;
    return s + '<circle cx="20" cy="20" r="4.6" fill="var(--accent2)"/>';
  },
  hearts: (p) => {
    const rows = [
        ".XX.XX.",
        "XXXXXXX",
        "XXXXXXX",
        ".XXXXX.",
        "..XXX..",
        "...X...",
      ],
      count = 3,
      lit = litOf(p, count),
      u = 1.6,
      w = 7 * u,
      x0 = (40 - (count * w + (count - 1) * 2)) / 2;
    let s = "";
    for (let h = 0; h < count; h++)
      rows.forEach((row, y) => {
        Array.from(row).forEach((c, x) => {
          if (c === "X")
            s += `<rect x="${(x0 + h * (w + 2) + x * u).toFixed(2)}" y="${(14 + y * u).toFixed(2)}" width="${String(u + 0.05)}" height="${String(u + 0.05)}" fill="${h < lit ? "var(--bad)" : "var(--sunk)"}"/>`;
        });
      });
    return `<g shape-rendering="crispEdges">${s}</g>`;
  },
  enso: (p) => {
    const c = 2 * Math.PI * 14,
      len = c * 0.93 * p;
    return `<circle cx="20" cy="20" r="14" fill="none" stroke="var(--line2)" stroke-width=".8" stroke-dasharray="1 3"/>${p > 0 ? `<g filter="url(#lb-brush)" fill="none" stroke="var(--accent)" stroke-linecap="round" transform="rotate(115 20 20)"><circle class="pm-arc" cx="20" cy="20" r="14" stroke-width="5.2" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}"/><circle cx="20" cy="20" r="11.6" stroke-width="1" opacity=".5" stroke-dasharray="${(len * 0.6).toFixed(1)} ${c.toFixed(1)}"/></g>` : ""}${p >= 1 ? '<rect class="pm-flame" x="27" y="27" width="9" height="9" rx="1.5" fill="var(--accent2)"/>' : ""}`;
  },
  compass: (p) => {
    let ticks = "";
    for (let i = 0; i < 12; i++)
      ticks += `<path d="M${at(15.5, i * 30)} L${at(18, i * 30)}"/>`;
    return `<g fill="none" stroke="var(--text)" stroke-width=".7" opacity=".7">${ticks}<circle cx="20" cy="20" r="13"/><path d="M20 3v34M3 20h34" stroke-dasharray="2 2" opacity=".5"/></g>${p > 0 ? `<circle class="pm-arc" cx="20" cy="20" r="13" fill="none" stroke="${p >= 1 ? "var(--good)" : "var(--accent2)"}" stroke-width="3.2" ${arc(13, p)}/>` : ""}${p > 0 && p < 1 ? `<path d="M20 20 L${at(13, -90 + 360 * p)}" stroke="var(--text)" stroke-width="1"/>` : ""}<circle cx="20" cy="20" r="1.6" fill="var(--text)"/>`;
  },
};

/** Overflow drawn at most this many tasks deep: ring.overflowCap ÷ ring.overflowPts. */
export const OVERFLOW_SHOWN = 5;
/* n small marks spaced around the mark at radius r from angle `from`, each drawn by `one(x, y, i)` */
const around = (
  n: number,
  r: number,
  one: (x: string, y: string, i: number) => string,
  from = -90,
  step = 360 / OVERFLOW_SHOWN,
): string =>
  Array.from({ length: n }, (_, i) => {
    const [x = "0", y = "0"] = at(r, from + i * step).split(" ");
    return one(x, y, i);
  }).join("");

/* each mark's overflow: n = tasks past the full ring, 1..OVERFLOW_SHOWN */
type OverflowRenderer = (n: number) => string;
const OVERFLOW: Readonly<Record<ProgressMark, OverflowRenderer>> = {
  ring: (n) =>
    `<circle class="pm-arc pm-over" cx="20" cy="20" r="19" fill="none" stroke="var(--accent2)" stroke-width="1.8" stroke-linecap="round" ${arc(19, n / OVERFLOW_SHOWN)}/>`,
  ember: (n) =>
    around(
      n,
      18.5,
      (x, y) =>
        `<circle class="pm-over" cx="${x}" cy="${y}" r="1.4" fill="var(--accent2)" style="filter:drop-shadow(0 0 2px var(--accent))"/>`,
      -150,
      30,
    ),
  treering: (n) =>
    `<circle class="pm-over" cx="20" cy="20" r="18.8" fill="none" stroke="var(--accent2)" stroke-width="1.4" stroke-dasharray="${(n * 3).toFixed(1)} 2.4"/>`,
  summit: (n) =>
    around(
      n,
      0,
      (_x, _y, i) =>
        `<path class="pm-over" d="M${String(25 + i * 3)} ${String(4 + (i % 2) * 3)}l.8 1.6 1.7.2-1.3 1.1.4 1.7-1.6-.9-1.6.9.4-1.7-1.3-1.1 1.7-.2z" fill="var(--accent2)"/>`,
    ),
  tide: (n) =>
    around(
      n,
      0,
      (_x, _y, i) =>
        `<path class="pm-over" d="M${String(8 + i * 6)} ${String(3 + (i % 2) * 2)}q1.6 2.4 0 3.6q-1.6-1.2 0-3.6z" fill="var(--accent2)"/>`,
    ),
  moon: (n) =>
    around(
      n,
      18.4,
      (x, y) =>
        `<circle class="pm-over" cx="${x}" cy="${y}" r="1.1" fill="var(--accent2)"/>`,
      -60,
      30,
    ),
  stamp: (n) =>
    `<path class="pm-over" d="M36 ${String(34 - n * 5.6)}V36H${String(36 - n * 5.6)}" fill="none" stroke="var(--accent2)" stroke-width="2.4"/>`,
  bar: (n) =>
    around(
      n,
      0,
      (_x, _y, i) =>
        `<rect class="pm-over" x="${String(3 + i * 7)}" y="32" width="5" height="2" fill="var(--accent2)"/>`,
    ),
  petals: (n) =>
    around(
      n,
      18.6,
      (x, y) =>
        `<circle class="pm-over" cx="${x}" cy="${y}" r="1.6" fill="var(--accent2)"/>`,
      -60,
      60,
    ),
  hearts: (n) =>
    `<g class="pm-over" shape-rendering="crispEdges" fill="var(--accent2)">${around(
      n,
      0,
      (_x, _y, i) =>
        `<rect x="${String(9 + i * 5)}" y="27" width="3" height="1"/><rect x="${String(10 + i * 5)}" y="26" width="1" height="3"/>`,
    )}</g>`,
  enso: (n) =>
    `<circle class="pm-arc pm-over" cx="20" cy="20" r="18.5" fill="none" stroke="var(--accent2)" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="${((2 * Math.PI * 18.5 * n) / OVERFLOW_SHOWN / 2).toFixed(1)} 200" transform="rotate(-60 20 20)" opacity=".8"/>`,
  compass: (n) =>
    around(
      n,
      18.2,
      (x, y) =>
        `<circle class="pm-over" cx="${x}" cy="${y}" r="1.3" fill="var(--accent2)" stroke="var(--text)" stroke-width=".4"/>`,
      -90,
      30,
    ),
};

/** Inner SVG (viewBox 0 0 40 40) for a day at `fraction` done of `of` tasks (the ring's target), and `over` tasks
    finished past a full ring, drawn in the mark's own overflow look. */
export function progressMark(
  kind: ProgressMark,
  fraction: number,
  of = 0,
  over = 0,
): string {
  const p = Math.min(1, Math.max(0, fraction || 0));
  const n =
    p >= 1 ? Math.min(OVERFLOW_SHOWN, Math.max(0, Math.floor(over))) : 0;
  return RENDERERS[kind](p, of) + (n ? OVERFLOW[kind](n) : "");
}
