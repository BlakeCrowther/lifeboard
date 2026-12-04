/* The board's sounds, all built from one theme's `sound` (waveform + notes) so every theme sounds like itself.
   Pure: returns the notes to play; ui/shared/theme.ts plays them with Web Audio. */
import type { InstalledTheme } from "./slots.ts";

export const SOUND_CUES = [
  "ringClose",
  "task",
  "habit",
  "habitTarget",
  "lesson",
  "undo",
  "resident",
] as const;
export type SoundCue = (typeof SOUND_CUES)[number];

/** One note: frequency in Hz, start offset and length in seconds, peak gain (0..1), and an optional pitch slide target in Hz. */
export interface CueNote {
  frequency: number;
  at: number;
  length: number;
  gain: number;
  slideTo?: number;
}

/** The smaller cues: each note picks one of the theme's notes by index (negative counts from the last), quieter and shorter than ringClose. */
const CUES: Record<
  Exclude<SoundCue, "ringClose" | "undo">,
  {
    gain: number;
    notes: readonly (readonly [index: number, at: number, length: number])[];
  }
> = {
  task: { gain: 0.05, notes: [[-1, 0, 0.12]] },
  habit: {
    gain: 0.06,
    notes: [
      [0, 0, 0.14],
      [1, 0.07, 0.18],
    ],
  },
  habitTarget: {
    gain: 0.07,
    notes: [
      [0, 0, 0.22],
      [1, 0.07, 0.22],
      [2, 0.14, 0.22],
    ],
  },
  lesson: {
    gain: 0.05,
    notes: [
      [1, 0, 0.14],
      [2, 0.09, 0.2],
    ],
  },
  resident: {
    gain: 0.04,
    notes: [
      [-2, 0, 0.9],
      [-1, 0.28, 1.1],
    ],
  },
};

/** The notes for one cue. Only ringClose plays every note at full strength, so closing the ring stays the big moment. */
export function soundCue(
  sound: InstalledTheme["sound"],
  cue: SoundCue,
): CueNote[] {
  const notes = sound.notes,
    pick = (i: number): number =>
      notes[
        Math.max(0, Math.min(i < 0 ? notes.length + i : i, notes.length - 1))
      ] ?? 440;
  if (cue === "ringClose")
    return notes.map((frequency, i) => ({
      frequency,
      at: i * 0.11,
      length: 0.45,
      gain: 0.1,
    }));
  if (cue === "undo")
    return [
      {
        frequency: pick(0) * 0.75,
        at: 0,
        length: 0.2,
        gain: 0.045,
        slideTo: pick(0) * 0.5,
      },
    ];
  const { gain, notes: ns } = CUES[cue];
  return ns.map(([i, at, length]) => ({
    frequency: pick(i),
    at,
    length,
    gain,
  }));
}
