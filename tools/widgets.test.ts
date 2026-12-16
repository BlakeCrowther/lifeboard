import { describe, expect, it } from "vitest";
import { contrastRatio } from "../src/packages/themes/schema.ts";
import {
  absoluteSteps,
  demoData,
  lift,
  mix,
  themed,
  widgetMark,
  widgetTheme,
  widgetThemeProblems,
} from "./widgets.ts";
import { loadThemes } from "./themes.ts";
import { widgetFlourish } from "./widget-flourish.ts";

describe("absoluteSteps", () => {
  it("turns relative, H/V and arc commands into absolute M L C Z", () => {
    const steps = absoluteSteps("M3 5h14v14H3Z");
    expect(steps).toEqual([
      ["M", 3, 5],
      ["L", 17, 5],
      ["L", 17, 19],
      ["L", 3, 19],
      ["Z"],
    ]);
    const circle = absoluteSteps("M10 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z");
    expect(
      circle.every((s) => s[0] === "M" || s[0] === "C" || s[0] === "Z"),
    ).toBe(true);
    const ends = circle
      .filter((s) => s[0] === "C")
      .map((s) => [s[5], s[6]] as number[]);
    expect(ends.at(-1)?.map((v) => Math.round(v))).toEqual([10, 4]);
    for (const [x, y] of ends)
      expect(Math.hypot((x ?? 0) - 10, (y ?? 0) - 12)).toBeCloseTo(8, 5);
  });
  it("reflects the control point for S", () => {
    const s = absoluteSteps("M0 0C1 0 2 1 2 2S3 4 4 4");
    expect(s[2]).toEqual(["C", 2, 3, 3, 4, 4, 4]);
  });
});

describe("widgetMark", () => {
  it("fits a mark in 0..1 with its aspect", () => {
    const hex = widgetMark("hex");
    expect(hex.aspect).toBe(1.25);
    expect(hex.d[0]).toEqual(["M", 0.5, 0]);
    for (const s of hex.d)
      for (const v of s.slice(1) as number[])
        expect(v).toBeGreaterThanOrEqual(0);
  });
});

describe("colors", () => {
  it("lift reaches the floor it is asked for", () => {
    const c = lift("#E0A526", "#FFFFFF", 4.5, "#16130D");
    expect(contrastRatio(c, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  });
  it("every theme builds with no problem, a dark card in dark mode", () => {
    for (const t of loadThemes()) {
      const w = widgetTheme(t);
      expect(widgetThemeProblems(w), t.id).toEqual([]);
      expect(w.daily.d).not.toEqual(w.weekly.d);
    }
  });
});

describe("widgetFlourish", () => {
  it("redraws each board flourish in its own box, and none for none", () => {
    expect(widgetFlourish("none")).toBeNull();
    for (const kind of ["sunburst", "fern", "contours", "enso"] as const) {
      const f = widgetFlourish(kind);
      expect(f?.layers.length, kind).toBeGreaterThan(0);
      for (const l of f?.layers ?? []) expect(l.d[0]?.[0], kind).toBe("M");
    }
    /* the sunburst's discs meet at the box's top right corner */
    const sun = widgetFlourish("sunburst");
    expect(sun?.layers[0]?.d[0]).toEqual(["M", 1, 0]);
  });
});

describe("themed", () => {
  it("replaces only the theme block", () => {
    const [ember] = loadThemes();
    if (!ember) throw new Error("no themes");
    const src = "a\n// theme:start\nconst THEME = {};\n// theme:end\nb\n",
      out = themed(src, widgetTheme(ember));
    expect(out.startsWith("a\n// theme:start\nconst THEME = {")).toBe(true);
    expect(out.endsWith("// theme:end\nb\n")).toBe(true);
    expect(themed(out, widgetTheme(ember))).toBe(out);
  });
});

describe("demoData", () => {
  it("dates the demo to today and its week from Monday", () => {
    const d = JSON.parse(
      demoData(
        '{"at":"","weekStart":"","weekEnd":""}',
        "2026-12-16",
        new Date("2026-12-16T10:00:00Z"),
      ),
    ) as Record<string, string>;
    expect(d).toEqual({
      at: "2026-12-16T10:00:00.000Z",
      weekStart: "2026-12-14",
      weekEnd: "2026-12-20",
    });
  });
});
