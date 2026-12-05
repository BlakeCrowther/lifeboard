// Themes as the running board uses them: the installed list, slot value types, and the slot renderers.
export { INSTALLED_THEMES } from "./lib/installed.ts";
export { DEFAULT_THEME_ID, slotAttributes } from "./lib/slots.ts";
export type { InstalledTheme } from "./lib/slots.ts";
export { appIconColors, paintAppIcon } from "./lib/app-icon.ts";
export type { AppIconSpec } from "./lib/app-icon.ts";
export { progressMark } from "./lib/progress-marks.ts";
export {
  sessionMarkBonus,
  sessionMarkPath,
  sessionMarkSpan,
} from "./lib/session-marks.ts";
export { THEME_FILTERS, flourish } from "./lib/flourish.ts";
export { SOUND_CUES, soundCue } from "./lib/sound-cues.ts";
export type { CueNote, SoundCue } from "./lib/sound-cues.ts";
export {
  VOICE_MAX,
  VOICE_PRESETS,
  fillVoiceString,
  parseVoiceStrings,
  resolveVoice,
  voicePromptLine,
  voiceStringProblems,
  voiceStringsPrompt,
} from "./lib/voice.ts";
export type { BoardVoice, VoiceStrings } from "./lib/voice.ts";
