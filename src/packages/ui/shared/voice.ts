/* The board's voice right now: the owner's choice, else the theme's (GLOSSARY "Voice"). */
import { resolveVoice, type BoardVoice } from '../../themes/index.ts';
import { profile } from './state.ts';
import { currentTheme } from './theme.ts';

export const boardVoice = (): BoardVoice => resolveVoice(profile.voice, profile.voiceStrings, currentTheme().voice);
