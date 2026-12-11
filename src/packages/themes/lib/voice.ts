/* The board's voice (GLOSSARY "Voice"): one tone sentence for what Claude writes, plus the fixed labels the board
   shows in it. Every theme ships one; the owner may follow it, pick a preset, or write their own. Pure, no DOM. */

/** The board's fixed labels; `{done}`, `{of}` and `{left}` are filled in. */
export interface VoiceStrings {
  readonly empty: string;
  readonly ringOpen: string;
  readonly ringClosed: string;
  readonly addTask: string;
  readonly stamp: string;
}
export const VOICE_STRING_KEYS = [
  "empty",
  "ringOpen",
  "ringClosed",
  "addTask",
  "stamp",
] as const satisfies readonly (keyof VoiceStrings)[];
/** Longest each label may be, in characters before `{done}` and the others are filled in, so it fits its place on a phone. */
export const VOICE_STRING_MAX: Readonly<Record<keyof VoiceStrings, number>> = {
  empty: 60,
  ringOpen: 80,
  ringClosed: 80,
  addTask: 20,
  stamp: 20,
};
/** Longest tone sentence. */
export const VOICE_MAX = 300;

/** A theme's voice: its tone sentence and its labels. */
export interface ThemeVoice {
  readonly tone: string;
  readonly labels: VoiceStrings;
}

interface VoicePreset {
  readonly key: string;
  readonly label: string;
  /** '' for plain: no voice line in prompts */
  readonly tone: string;
  readonly strings: VoiceStrings;
}
/** The presets the settings offer besides the theme's own voice; any other sentence is the owner's own. */
export const VOICE_PRESETS: readonly VoicePreset[] = [
  {
    key: "plain",
    label: "Plain",
    tone: "",
    strings: {
      empty: "Nothing due.",
      ringOpen: "{done} of {of} done. {left} to go.",
      ringClosed: "{done} of {of} done. Ring closed.",
      addTask: "Add",
      stamp: "Closed",
    },
  },
  {
    key: "deadpan",
    label: "Deadpan",
    tone: "Deadpan and a little silly: dry understatement, never corny, no exclamation marks, no emoji.",
    strings: {
      empty: "Nothing here. Suspicious.",
      ringOpen: "{done} of {of}. {left} left, not that anyone is counting.",
      ringClosed: "{done} of {of}. Ring closed. Try to stay calm.",
      addTask: "Add stuff",
      stamp: "Fine",
    },
  },
  {
    key: "warm",
    label: "Warm",
    tone: "Warm and encouraging, but brief. No pep-talk clichés.",
    strings: {
      empty: "All clear. Nice work getting here.",
      ringOpen: "{done} of {of} done. {left} more and today is yours.",
      ringClosed: "{done} of {of} done. Ring closed. Well earned.",
      addTask: "Add something",
      stamp: "Well done",
    },
  },
  {
    key: "blunt",
    label: "Blunt",
    tone: "Blunt and short. Say the thing; skip the cushioning.",
    strings: {
      empty: "Nothing due.",
      ringOpen: "{done}/{of}. {left} left.",
      ringClosed: "{done}/{of}. Done.",
      addTask: "Add",
      stamp: "Done",
    },
  },
];

/** What a label set breaks: missing placeholders, empty or too long. [] when it is fine. */
export function voiceStringProblems(
  strings: Partial<Record<keyof VoiceStrings, unknown>>,
): string[] {
  const out: string[] = [];
  for (const k of VOICE_STRING_KEYS) {
    const s = strings[k];
    if (typeof s !== "string" || !s.trim())
      out.push(`voice.labels.${k} is missing`);
    else if (s.length > VOICE_STRING_MAX[k])
      out.push(
        `voice.labels.${k} is ${String(s.length)} characters, max ${String(VOICE_STRING_MAX[k])}`,
      );
  }
  if (
    typeof strings.ringOpen === "string" &&
    !strings.ringOpen.includes("{left}")
  )
    out.push(
      "voice.labels.ringOpen must say how many are left: include {left}",
    );
  if (
    typeof strings.ringClosed === "string" &&
    !strings.ringClosed.includes("{done}")
  )
    out.push("voice.labels.ringClosed must include {done}");
  return out;
}

/** The voice the board uses. */
export interface BoardVoice {
  /** 'theme', a preset key, or 'custom' */
  readonly key: string;
  /** the sentence for Claude; '' = plain */
  readonly tone: string;
  readonly strings: VoiceStrings;
}

const pickStrings = (s: VoiceStrings): VoiceStrings =>
  Object.fromEntries(
    VOICE_STRING_KEYS.map((k) => [k, s[k]]),
  ) as unknown as VoiceStrings;
/** A label set read from the db or from Claude's reply; null unless every label is usable (`voiceStringProblems`). */
export function parseVoiceStrings(x: unknown): VoiceStrings | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  return voiceStringProblems(o).length
    ? null
    : pickStrings(o as unknown as VoiceStrings);
}

/**
 * Which voice the board uses.
 * @param chosen the owner's choice (`checks/profile.voice`): null follows the theme, '' is plain, else a preset's tone or their own sentence
 * @param ownStrings labels Claude wrote for the owner's own sentence (`checks/profile.voice_strings`), used only with that sentence
 */
export function resolveVoice(
  chosen: string | null,
  ownStrings: VoiceStrings | null,
  theme: ThemeVoice,
): BoardVoice {
  if (chosen == null)
    return { key: "theme", tone: theme.tone, strings: theme.labels };
  const tone = chosen.trim().slice(0, VOICE_MAX);
  const preset = VOICE_PRESETS.find((p) => p.tone === tone);
  if (preset) return { key: preset.key, tone, strings: preset.strings };
  if (tone === theme.tone.trim())
    return { key: "theme", tone, strings: theme.labels };
  return {
    key: "custom",
    tone,
    strings:
      ownStrings && !voiceStringProblems(ownStrings).length
        ? ownStrings
        : theme.labels,
  };
}

/** The prompt line that asks Claude to write in the board's voice; '' when plain. Wording only: facts and safety stay as they are. */
export function voicePromptLine(tone: string): string {
  const v = tone.trim().slice(0, VOICE_MAX);
  return v
    ? `Voice for anything you write for this board: ${v} The voice is wording only: keep facts, dates, amounts and steps exact, and stay plain about anything serious (health, money, grief, safety).`
    : "";
}

/** Fills a label's {done}, {of} and {left}. */
export const fillVoiceString = (
  template: string,
  done: number,
  of: number,
): string =>
  template
    .replaceAll("{done}", String(done))
    .replaceAll("{of}", String(of))
    .replaceAll("{left}", String(of - done));

/** The prompt that asks Claude to write the board's labels in the owner's own voice; the reply is checked with `voiceStringProblems`. */
export function voiceStringsPrompt(tone: string): string {
  const max = VOICE_STRING_MAX;
  return `Write the five short labels a personal to-do board shows, in this voice: ${tone.trim().slice(0, VOICE_MAX)}
Keep each one clear at a glance; the voice is wording only.
Reply with JSON only: {"empty": shown when nothing is due today (max ${String(max.empty)} characters), "ringOpen": today's progress, must contain {done}, {of} and {left} (max ${String(max.ringOpen)}), "ringClosed": shown when everything is done, must contain {done} and {of} (max ${String(max.ringClosed)}), "addTask": the add button on every tab (it adds a task, list item, goal or habit), one to three words (max ${String(max.addTask)}), "stamp": a one or two word stamp on a finished day (max ${String(max.stamp)})}`;
}
