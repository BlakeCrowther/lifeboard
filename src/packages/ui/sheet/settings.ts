/* The Settings sheet: every board setting the page can change, each saved as soon as it is picked. Settings only
   lifeboard-setup can change (the nightly routine, publishing, the board's own copy) are named, not editable. */
import {
  INSTALLED_THEMES,
  VOICE_MAX,
  VOICE_PRESETS,
} from "../../themes/index.ts";
import { cityOfZone, todayDate, zoneHistoryOf } from "../../dates/clock.ts";
import { hardModeChosen, hardModeOn } from "../../game/index.ts";
import { firstDayOfHabitWeek } from "../shared/clock.ts";
import { escapeHtml } from "../shared/format.ts";
import {
  ASSISTANT_SPEEDS,
  assistantSpeed,
  commitLockValue,
  devicePrefs,
  hardModeHistory,
  namesAlwaysOn,
  taskVoiceOn,
  tipsOn,
} from "../shared/prefs.ts";
import { profile, store, viewState } from "../shared/state.ts";
import { currentTheme, darkNow, density, soundOn } from "../shared/theme.ts";
import { boardVoice } from "../shared/voice.ts";

/** checks/profile.value as stored, for fields the page model doesn't keep raw (zones). */
export function storedProfile(): Record<string, unknown> {
  const v = store.get("checks", "profile")?.value;
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

const COMMIT_LOCKS: readonly (readonly [string, string])[] = [
  ["0", "Right away"],
  ["5", "5 min"],
  ["180", "3 hours"],
  ["end", "End of day"],
];
const ON_OFF: readonly (readonly [string, string])[] = [
  ["off", "Off"],
  ["on", "On"],
];

/** One choice row: buttons sharing data-act, the current one pressed. */
function choice(
  label: string,
  act: string,
  opts: readonly (readonly [string, string])[],
  cur: string,
  hint = "",
): string {
  return `<div class="set-row"><p class="set-l" id="set-${act}">${label}</p><div class="kinds" style="grid-template-columns:repeat(${String(opts.length)},1fr)" role="group" aria-labelledby="set-${act}">${opts.map(([v, l]) => `<button type="button" data-act="${act}" data-val="${escapeHtml(v)}" aria-pressed="${String(cur === v)}">${l}</button>`).join("")}</div>${hint ? `<p class="qhint">${hint}</p>` : ""}</div>`;
}
/* Hard mode (SPEC.md Residents, Hard mode): the switch, what it does, and when a change takes effect */
function hardModeChoice(): string {
  const history = hardModeHistory(),
    chosen = hardModeChosen(history),
    pending = chosen !== hardModeOn(history, todayDate());
  return choice(
    "Hard mode",
    "set-hard",
    ON_OFF,
    chosen ? "on" : "off",
    `A resident that goes hungry too long dies instead of moving on, and leaves a memorial.${pending ? ` ${chosen ? "Starts" : "Ends"} tomorrow.` : ""}`,
  );
}
/** A text setting saved to checks/profile when it changes (Enter or leaving the field). */
function textField(
  label: string,
  key: string,
  value: string,
  placeholder: string,
  max = 80,
): string {
  return `<label class="fld"><span>${label}</span><input data-profile="${key}" maxlength="${String(max)}" autocomplete="off" enterkeyhint="done" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}"></label>`;
}
/** The prompt "Make your own theme" copies: it hands the owner's description to the theme-make skill in their board's copy. */
export function themeMakePrompt(brief: string, base: string): string {
  const want = brief.trim() || "Ask me what I want it to feel like.";
  return (
    `Use the theme-make skill in my lifeboard repo (my board's own copy) to make a new theme for my board.\n\nWhat I want: ${want}\n\n` +
    `My board uses the ${base} theme now; start from it if it's close. When it passes the checks, show it to me on demo data, then make it my board's theme and publish the page.`
  );
}
const ownTheme =
  (): string => `<details class="th-own" id="thOwn"${viewState.expanded["thOwn"] ? " open" : ""}><summary>Make your own theme…</summary>
  <label class="fld"><span>Describe the look</span><textarea id="thBrief" maxlength="400" rows="3" placeholder="e.g. a 1970s national park poster: warm, grainy, big type">${escapeHtml(viewState.themeBrief)}</textarea></label>
  <button type="button" class="btn sm" data-act="copy-theme-prompt">Copy prompt for Claude Code</button>
  <p class="qhint">Paste it into Claude Code in your board's copy. The theme-make skill builds the theme (colors, type, icons, marks, sound), checks contrast and shows it to you before it publishes. This changes the look; your assistant's voice is under Assistant.</p></details>`;
const section = (title: string, body: string): string =>
  `<section class="set-sec"><h3 class="set-h">${title}</h3>${body}</section>`;

export function settingsFields(): string {
  const mode = document.documentElement.dataset["theme"] || "auto",
    onOff = (b: boolean): string => (b ? "on" : "off");
  const voice = boardVoice(),
    theme = currentTheme(),
    dark = darkNow();
  const voices: readonly (readonly [string, string])[] = [
    ["theme", "Theme"],
    ...VOICE_PRESETS.map((p) => [p.key, p.label] as const),
  ];
  const themePicker = `<div class="set-row"><p class="set-l" id="set-set-theme">Theme</p><div class="th-list" role="group" aria-labelledby="set-set-theme">${INSTALLED_THEMES.map((t) => `<button type="button" data-act="set-theme" data-val="${t.id}" aria-pressed="${String(t.id === theme.id)}"><span class="th-sw" aria-hidden="true">${(dark ? t.swatch.dark : t.swatch.light).map((c) => `<i style="background:${c}"></i>`).join("")}</span>${escapeHtml(t.name)}</button>`).join("")}</div></div>`;
  const pets = profile.pets.map((p) => escapeHtml(p.name)).join(", ") || "none";
  const zone = zoneHistoryOf(storedProfile()).at(-1)?.tz,
    boardZone = zone ? cityOfZone(zone) : "this device’s zone";
  return (
    section(
      "Display",
      themePicker +
        ownTheme() +
        choice(
          "Mode",
          "set-mode",
          [
            ["auto", "Auto"],
            ["light", "Light"],
            ["dark", "Dark"],
          ],
          mode,
        ) +
        choice(
          "Density",
          "set-density",
          [
            ["roomy", "Roomy"],
            ["compact", "Compact"],
          ],
          density(),
        ) +
        choice("Sound", "set-sound", ON_OFF, onOff(soundOn())) +
        choice("Tips", "set-tips", ON_OFF, onOff(tipsOn())),
    ) +
    section(
      "Game",
      choice("Ecosystem", "set-eco", ON_OFF, onOff(devicePrefs.eco)) +
        (devicePrefs.eco
          ? choice(
              "Always show names",
              "set-names",
              ON_OFF,
              onOff(namesAlwaysOn()),
              "Off: a resident’s name shows when you tap it.",
            ) + hardModeChoice()
          : "") +
        choice("Garden", "set-garden", ON_OFF, onOff(devicePrefs.garden)) +
        choice(
          "Commit lock",
          "set-commit-lock",
          COMMIT_LOCKS,
          commitLockValue(),
          "How long after a task lands on today you can still move it off without it counting as missed.",
        ),
    ) +
    section(
      "Assistant",
      choice(
        "Voice",
        "set-voice",
        voices,
        voice.key,
        "How the assistant writes, and the board’s labels. Theme follows the picked theme; a preset or your own sentence replaces it. The look stays the theme’s.",
      ) +
        `<label class="fld"><span class="sr">Your own voice</span><input data-profile="voice" maxlength="${String(VOICE_MAX)}" autocomplete="off" enterkeyhint="done" placeholder="Or describe your own voice" value="${escapeHtml(voice.key === "custom" ? voice.tone : "")}"></label>` +
        choice(
          "Voice on new tasks",
          "set-task-voice",
          ON_OFF,
          onOff(taskVoiceOn()),
          "A new task saves with your words right away; then the assistant rewords the title in your voice, with Undo. Health and Money tasks keep your words.",
        ) +
        choice(
          "Speed for quick jobs",
          "set-speed-quick",
          ASSISTANT_SPEEDS,
          assistantSpeed("quick"),
          "Rewording tasks and suggestions.",
        ) +
        choice(
          "Speed for chat",
          "set-speed-chat",
          ASSISTANT_SPEEDS,
          assistantSpeed("chat"),
          "Ask on a task. Deeper is slower and uses more of your plan.",
        ),
    ) +
    section(
      "You",
      textField("First name", "name", profile.name, "For the greeting") +
        textField(
          "Place",
          "place",
          profile.placeName,
          "For the conditions card",
        ) +
        `<p class="qhint">Board time: ${escapeHtml(boardZone)}, following the device you open the board on. Pets: ${pets}.</p>`,
    ) +
    section(
      "Set up elsewhere",
      `<p class="qhint">Week starts ${escapeHtml(firstDayOfHabitWeek())}. Pets, the week start, lessons a day, the nightly routine and publishing change through <code>lifeboard-setup</code> in your board's copy. To change anything else about your board, tell Claude Code there what you want; the <code>suggest</code> skill turns a wish into ways to build it.</p>`,
    )
  );
}
