/* The Settings sheet: every board setting the page can change, each saved as soon as it is picked. Settings only
   lifeboard-setup can change (the weekly run, publishing, the board's own copy) are named, not editable. */
import { INSTALLED_THEMES, VOICE_MAX, VOICE_PRESETS } from '../../themes/index.ts';
import { firstDayOfHabitWeek } from '../shared/clock.ts';
import { escapeHtml } from '../shared/format.ts';
import { ASSISTANT_SPEEDS, assistantSpeed, commitLockValue, devicePrefs, taskVoiceOn, tipsOn } from '../shared/prefs.ts';
import { profile, store } from '../shared/state.ts';
import { currentTheme, darkNow, density, soundOn } from '../shared/theme.ts';
import { boardVoice } from '../shared/voice.ts';

/** checks/profile.value as stored, for fields the page model doesn't keep raw (tz). */
export function storedProfile(): Record<string, unknown> {
  const v = store.get('checks', 'profile')?.value;
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const COMMIT_LOCKS: readonly (readonly [string, string])[] = [['0', 'Right away'], ['5', '5 min'], ['180', '3 hours'], ['end', 'End of day']];
const ON_OFF: readonly (readonly [string, string])[] = [['off', 'Off'], ['on', 'On']];

/** One choice row: buttons sharing data-act, the current one pressed. */
function choice(label: string, act: string, opts: readonly (readonly [string, string])[], cur: string, hint = ''): string {
  return `<div class="set-row"><p class="set-l" id="set-${act}">${label}</p><div class="kinds" style="grid-template-columns:repeat(${String(opts.length)},1fr)" role="group" aria-labelledby="set-${act}">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-val="${escapeHtml(v)}" aria-pressed="${String(cur === v)}">${l}</button>`).join('')}</div>${hint ? `<p class="qhint">${hint}</p>` : ''}</div>`;
}
/** A text setting saved to checks/profile when it changes (Enter or leaving the field). */
function textField(label: string, key: string, value: string, placeholder: string, max = 80): string {
  return `<label class="fld"><span>${label}</span><input data-profile="${key}" maxlength="${String(max)}" autocomplete="off" enterkeyhint="done" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}"></label>`;
}
const section = (title: string, body: string): string => `<section class="set-sec"><h3 class="set-h">${title}</h3>${body}</section>`;

export function settingsFields(): string {
  const mode = document.documentElement.dataset['theme'] || 'auto', onOff = (b: boolean): string => (b ? 'on' : 'off');
  const voice = boardVoice(), theme = currentTheme(), dark = darkNow();
  const voices: readonly (readonly [string, string])[] = [['theme', 'Theme'], ...VOICE_PRESETS.map((p) => [p.key, p.label] as const)];
  const themePicker = `<div class="set-row"><p class="set-l" id="set-set-theme">Theme</p><div class="th-list" role="group" aria-labelledby="set-set-theme">${INSTALLED_THEMES.map((t) => `<button type="button" data-act="set-theme" data-val="${t.id}" aria-pressed="${String(t.id === theme.id)}"><span class="th-sw" aria-hidden="true">${(dark ? t.swatch.dark : t.swatch.light).map((c) => `<i style="background:${c}"></i>`).join('')}</span>${escapeHtml(t.name)}</button>`).join('')}</div></div>`;
  const pets = profile.pets.map((p) => escapeHtml(p.name)).join(', ') || 'none';
  return section('Display', themePicker + choice('Mode', 'set-mode', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], mode)
      + choice('Density', 'set-density', [['roomy', 'Roomy'], ['compact', 'Compact']], density()) + choice('Sound', 'set-sound', ON_OFF, onOff(soundOn())) + choice('Tips', 'set-tips', ON_OFF, onOff(tipsOn())))
    + section('Game', choice('Ecosystem', 'set-eco', ON_OFF, onOff(devicePrefs.eco)) + choice('Garden', 'set-garden', ON_OFF, onOff(devicePrefs.garden))
      + choice('Commit lock', 'set-commit-lock', COMMIT_LOCKS, commitLockValue(), 'How long after a task lands on today you can still move it off without it counting as missed.'))
    + section('Assistant', choice('Voice', 'set-voice', voices, voice.key, 'Theme follows the picked theme. A preset or your own sentence changes how the assistant writes and the board’s labels.')
      + `<label class="fld"><span class="sr">Your own voice</span><input data-profile="voice" maxlength="${String(VOICE_MAX)}" autocomplete="off" enterkeyhint="done" placeholder="Or describe your own" value="${escapeHtml(voice.key === 'custom' ? voice.tone : '')}"></label>`
      + choice('Voice on new tasks', 'set-task-voice', ON_OFF, onOff(taskVoiceOn()), 'A new task saves with your words right away; then the assistant rewords the title in your voice, with Undo. Health and Money tasks keep your words.')
      + choice('Speed for quick jobs', 'set-speed-quick', ASSISTANT_SPEEDS, assistantSpeed('quick'), 'Rewording tasks and suggestions.')
      + choice('Speed for chat', 'set-speed-chat', ASSISTANT_SPEEDS, assistantSpeed('chat'), 'Ask on a task. Deeper is slower and uses more of your plan.'))
    + section('You', textField('First name', 'name', profile.name, 'For the greeting') + textField('Place', 'place', profile.placeName, 'For the conditions card')
      + textField('Time zone', 'tz', typeof storedProfile()['tz'] === 'string' ? String(storedProfile()['tz']) : '', 'e.g. America/Los_Angeles') + `<p class="qhint">Pets: ${pets}.</p>`)
    + section('Set up elsewhere', `<p class="qhint">Week starts ${escapeHtml(firstDayOfHabitWeek())}. Pets, the week start, lessons a day, the weekly 3D run and publishing change through <code>lifeboard-setup</code> in your board's copy.</p>`);
}
