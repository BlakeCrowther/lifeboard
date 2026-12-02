// Themes as the running board uses them: the installed list, slot value types, and the slot renderers.
export { INSTALLED_THEMES } from './lib/installed.ts';
export { DEFAULT_THEME_ID, slotAttributes } from './lib/slots.ts';
export type { Celebration, Flourish, HeaderStyle, IconStyle, InstalledTheme, LineStyle, ProgressMark, SessionMark, SoundWave } from './lib/slots.ts';
export { progressMark } from './lib/progress-marks.ts';
export { sessionMarkPath } from './lib/session-marks.ts';
export { THEME_FILTERS, flourish } from './lib/flourish.ts';
export { VOICE_MAX, VOICE_PRESETS, fillVoiceString, resolveVoice, voicePromptLine, voiceStringProblems, voiceStringsPrompt } from './lib/voice.ts';
export type { BoardVoice, ThemeVoice, VoiceStrings } from './lib/voice.ts';
