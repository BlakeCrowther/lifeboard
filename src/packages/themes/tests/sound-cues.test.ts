import { describe, expect, it } from "vitest";
import {
  INSTALLED_THEMES,
  SOUND_CUES,
  soundCue,
  type SoundCue,
} from "../index.ts";

describe("sound cues", () => {
  it("give every cue real notes for every theme, even one with a single note", () => {
    const themes = [
      ...INSTALLED_THEMES.map((t) => t.sound),
      { wave: "sine" as const, notes: [440] },
    ];
    for (const sound of themes)
      for (const cue of SOUND_CUES) {
        const notes = soundCue(sound, cue);
        expect(notes.length).toBeGreaterThan(0);
        for (const n of notes)
          expect(
            Number.isFinite(n.frequency) &&
              n.frequency > 0 &&
              n.length > 0 &&
              n.gain > 0,
          ).toBe(true);
      }
  });
  it("keep closing the ring the loudest and longest moment", () => {
    for (const { sound } of INSTALLED_THEMES) {
      const span = (cue: SoundCue): number =>
        Math.max(...soundCue(sound, cue).map((n) => n.at + n.length));
      const peak = (cue: SoundCue): number =>
        Math.max(...soundCue(sound, cue).map((n) => n.gain));
      for (const cue of SOUND_CUES.filter(
        (c) => c !== "ringClose" && c !== "resident",
      )) {
        expect(peak(cue)).toBeLessThan(peak("ringClose"));
        expect(span(cue)).toBeLessThanOrEqual(span("ringClose"));
      }
    }
  });
});
