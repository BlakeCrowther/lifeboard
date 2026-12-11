import { describe, expect, it } from "vitest";
import { themeCss } from "../css.ts";
import {
  DEFAULT_THEME_ID,
  INSTALLED_THEMES,
  VOICE_PRESETS,
  fillVoiceString,
  OVERFLOW_SHOWN,
  progressMark,
  resolveVoice,
  sessionMarkBonus,
  sessionMarkPath,
  slotAttributes,
  voicePromptLine,
  voiceStringProblems,
} from "../index.ts";
import {
  PROGRESS_MARKS,
  SESSION_MARKS,
  contrastRatio,
  themeProblems,
  themeSchema,
  type Theme,
} from "../schema.ts";
import { loadThemes } from "../../../../tools/themes.ts";

const themes = loadThemes();
const ember = (): Theme =>
  structuredClone(themes.find((t) => t.id === DEFAULT_THEME_ID) as Theme);

describe("theme checks", () => {
  it("measures contrast as WCAG does", () => {
    expect(contrastRatio("#000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("rejects text that cannot be read on its surface", () => {
    const t = ember();
    t.dark.text = t.dark.surface;
    expect(themeProblems(t).join("\n")).toMatch(/dark: text on surface/);
  });

  it("rejects an optional token set in one mode only, since the light value would show in dark", () => {
    const t = ember();
    delete t.dark.hot;
    expect(themeProblems(t).join("\n")).toMatch(/hot/);
  });

  it("rejects daily and weekly sessions drawn with the same mark", () => {
    const t = ember();
    t.slots.weekly = t.slots.daily;
    expect(themeProblems(t).join("\n")).toMatch(/daily and weekly/i);
  });

  it("rejects a slot value the board cannot draw", () => {
    const t = ember() as unknown as { slots: { progress: string } };
    t.slots.progress = "spiral";
    expect(themeSchema.safeParse(t).success).toBe(false);
  });
});

describe("installed themes", () => {
  it("lists the default theme first and matches the theme files", () => {
    expect(INSTALLED_THEMES[0]?.id).toBe(DEFAULT_THEME_ID);
    expect(INSTALLED_THEMES.map((t) => t.id)).toEqual(themes.map((t) => t.id));
  });

  it("gives every theme a look no other theme has", () => {
    const looks = INSTALLED_THEMES.map((t) =>
      JSON.stringify([slotAttributes(t), t.swatch]),
    );
    expect(new Set(looks).size).toBe(INSTALLED_THEMES.length);
  });

  it("scopes a theme to its id, and the default theme also to a page with no id", () => {
    const canopy = themes.find((t) => t.id === "canopy") as Theme;
    expect(themeCss(canopy)).toContain(':root[data-theme-id="canopy"]');
    expect(themeCss(ember())).toContain(":not([data-theme-id])");
  });
});

describe("slot renderers", () => {
  it("draws every progress and session mark each theme picks", () => {
    for (const t of INSTALLED_THEMES) {
      for (const fraction of [0, 0.4, 1])
        expect(progressMark(t.slots.progress, fraction, 5), t.id).toMatch(
          /^<(defs|circle|path|g|rect|line|polygon|ellipse)/,
        );
      expect(sessionMarkPath(t.slots.daily), t.id).toMatch(/^M/);
      expect(sessionMarkPath(t.slots.weekly), t.id).toMatch(/^M/);
    }
  });

  it("draws each progress, session and bonus mark differently, so no two themes share a look by accident", () => {
    const noIds = (svg: string): string => svg.replace(/\bpm\d+\b/g, "pm");
    for (const fraction of [0.4, 1])
      expect(
        new Set(PROGRESS_MARKS.map((k) => noIds(progressMark(k, fraction, 5))))
          .size,
      ).toBe(PROGRESS_MARKS.length);
    expect(new Set(SESSION_MARKS.map(sessionMarkPath)).size).toBe(
      SESSION_MARKS.length,
    );
    expect(new Set(SESSION_MARKS.map(sessionMarkBonus)).size).toBe(
      SESSION_MARKS.length,
    );
  });

  it("draws overflow only past a full ring, in each mark's own look, up to OVERFLOW_SHOWN", () => {
    const noIds = (svg: string): string => svg.replace(/\bpm\d+\b/g, "pm");
    for (const k of PROGRESS_MARKS) {
      expect(progressMark(k, 0.8, 4, 3), k).not.toContain("pm-over");
      expect(progressMark(k, 1, 4, 2), k).toContain("pm-over");
      expect(noIds(progressMark(k, 1, 4, 99)), k).toBe(
        noIds(progressMark(k, 1, 4, OVERFLOW_SHOWN)),
      );
    }
    expect(
      new Set(PROGRESS_MARKS.map((k) => noIds(progressMark(k, 1, 4, 3)))).size,
    ).toBe(PROGRESS_MARKS.length);
  });

  it("draws a closed ring in the done color, and an open one in the accent", () => {
    expect(progressMark("ring", 1, 3)).toContain("var(--good)");
    expect(progressMark("ring", 0.5, 2)).not.toContain("var(--good)");
  });
});

describe("board voice", () => {
  const theme = ember().voice;
  it("follows the theme until the owner picks, then uses the pick and its labels", () => {
    expect(resolveVoice(null, null, theme)).toMatchObject({
      key: "theme",
      tone: theme.tone,
      strings: { addTask: theme.labels.addTask },
    });
    const deadpan = VOICE_PRESETS.find((p) => p.key === "deadpan");
    expect(resolveVoice(deadpan?.tone ?? "", null, theme)).toEqual({
      key: "deadpan",
      tone: deadpan?.tone,
      strings: deadpan?.strings,
    });
    expect(resolveVoice("", null, theme)).toMatchObject({
      key: "plain",
      tone: "",
    });
  });
  it("uses Claude's labels for the owner's own sentence, else the theme's", () => {
    const own = {
      empty: "Nil.",
      ringOpen: "{done}/{of}, {left} left",
      ringClosed: "{done}/{of}",
      addTask: "Task",
      stamp: "Done",
    };
    expect(resolveVoice("Like a pirate.", own, theme)).toEqual({
      key: "custom",
      tone: "Like a pirate.",
      strings: own,
    });
    expect(resolveVoice("Like a pirate.", null, theme).strings.addTask).toBe(
      theme.labels.addTask,
    );
  });
  it("every preset and theme has usable labels", () => {
    for (const p of VOICE_PRESETS)
      expect(voiceStringProblems(p.strings), p.key).toEqual([]);
    for (const t of INSTALLED_THEMES) expect(t.voice.tone, t.id).not.toBe("");
  });
  it("asks Claude to keep facts exact and adds nothing when plain", () => {
    expect(voicePromptLine("  ")).toBe("");
    expect(voicePromptLine("Deadpan.")).toMatch(
      /Deadpan\..*facts, dates, amounts.*serious/,
    );
    expect(fillVoiceString("{done} of {of}, {left} left", 2, 5)).toBe(
      "2 of 5, 3 left",
    );
  });
});
