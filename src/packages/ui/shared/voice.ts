/* The board's voice right now: the owner's choice, else the theme's (GLOSSARY "Voice"). */
import {
  resolveVoice,
  voicePromptLine,
  type BoardVoice,
} from "../../themes/index.ts";
import { profile } from "./state.ts";
import { currentTheme } from "./theme.ts";

export const boardVoice = (): BoardVoice =>
  resolveVoice(profile.voice, profile.voiceStrings, currentTheme().voice);
/** The voice line to append to a prompt, after `sep`; '' when the voice is plain. */
export const voiceSuffix = (sep = "\n\n"): string => {
  const line = voicePromptLine(boardVoice().tone);
  return line ? sep + line : "";
};
