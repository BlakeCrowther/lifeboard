/* The Settings sheet: every board setting the page can change, each saved as soon as it is picked. Settings only
   lifeboard-setup can change (the nightly routine, publishing, the board's own copy) are named, not editable. */
import {
  INSTALLED_THEMES,
  VOICE_MAX,
  VOICE_PRESETS,
} from "../../themes/index.ts";
import {
  cityOfZone,
  dateOfInstant,
  todayDate,
  zoneHistoryOf,
} from "../../dates/clock.ts";
import { hardModeChosen, hardModeOn } from "../../game/index.ts";
import { lengthText } from "../../../../break/desktop/src/break-type.ts";
import { breakApp, type BreakStatus } from "../shared/break-app.ts";
import {
  firstDayOfHabitWeek,
  inSentence,
  relativeDay,
} from "../shared/clock.ts";
import { escapeHtml, timeOfDay } from "../shared/format.ts";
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
import { model, profile, store, viewState } from "../shared/state.ts";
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
/* Settings pages: a side menu on wide screens, a dropdown on phones, and a search that shows the
   matching rows of every page. Every page is in the markup; applySettingsView shows one, or filters them all, without
   a redraw, so typing in the search box keeps its focus. */
export const SETTINGS_PAGES = [
  ["display", "Display"],
  ["game", "Game"],
  ["assistant", "Assistant"],
  ["break", "Break"],
  ["you", "You"],
  ["elsewhere", "Set up elsewhere"],
] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number][0];
export const isSettingsPage = (v: string): v is SettingsPage =>
  SETTINGS_PAGES.some(([id]) => id === v);

const section = (id: SettingsPage, body: string): string =>
  `<section class="set-sec" data-sec="${id}" aria-labelledby="set-h-${id}"><h3 class="set-h" id="set-h-${id}">${SETTINGS_PAGES.find(([k]) => k === id)?.[1] ?? ""}</h3>${body}</section>`;

/* Settings → Break: what Lifeboard Break is doing on this computer and buttons to steer it (shared/break-app.ts).
   Only the board's desktop app can see it; elsewhere this shows the last break the board logged. */
function lastBreakLine(): string {
  let at = 0;
  for (const l of model.logs)
    if (l.kind === "break" && (l.label === "done" || l.label === "skip"))
      at = Math.max(at, l.at ?? 0);
  if (!at) return "No breaks from Break logged yet.";
  return `Last break ${inSentence(relativeDay(dateOfInstant(at)))} at ${timeOfDay(at)}.`;
}
const breakWords =
  'data-words="break timer start stop pause resume login lifeboard break"';
const breakBtn = (act: string, label: string, primary = false): string =>
  `<button type="button" class="btn${primary ? " primary" : ""}" data-act="${act}"${breakApp.busy ? " disabled" : ""}>${label}</button>`;

/** What Settings shows for each thing Break can be doing: the card, its dot, the buttons and the menu summary. */
interface BreakLook {
  title: string;
  sub: string;
  dot: "on" | "off" | "wait";
  buttons: string;
  summary: string;
}
function breakLook(s: BreakStatus, running: boolean): BreakLook {
  if (!running)
    return {
      title: "Break is off",
      sub: `${lastBreakLine()} ${s.login === false ? "It doesn’t start at login, so start it here." : "It starts again at your next login, or start it now."}`,
      dot: "off",
      buttons: breakBtn("break-start", "Start Break", true),
      summary: "Off",
    };
  if (s.state === "paused" && s.pausedUntil === null)
    return {
      title: "Break is stopped",
      sub: `No breaks until you start it${s.login ? ", or your next login" : ""}.`,
      dot: "wait",
      buttons: breakBtn("break-resume", "Start", true),
      summary: "Stopped",
    };
  if (s.state === "paused")
    return {
      title: "Break is paused",
      sub: `Back on at ${timeOfDay(s.pausedUntil ?? 0)}.`,
      dot: "wait",
      buttons: breakBtn("break-resume", "Resume", true),
      summary: "Paused",
    };
  if (s.state === "break")
    return {
      title: "On a break now",
      sub: `${escapeHtml(s.types.find((t) => t.id === s.type)?.name ?? "Break")}: the board is covering your screens.`,
      dot: "on",
      buttons: "",
      summary: "On a break",
    };
  if (s.state === "away")
    return {
      title: "Break is waiting",
      sub: "It starts counting again when you’re back at this computer.",
      dot: "wait",
      buttons: "",
      summary: "Waiting for you",
    };
  const nextType =
    s.types.length > 1 ? s.types.find((t) => t.id === s.type)?.name : undefined;
  const next =
    s.minutesLeft == null
      ? ""
      : `Next ${nextType ? escapeHtml(nextType) : "break"} in ${String(s.minutesLeft)} min.`;
  return {
    title: "Break is on",
    sub: next,
    dot: "on",
    buttons:
      breakBtn("break-now", "Break now") +
      breakBtn("break-pause", "Pause 1 hour"),
    summary:
      s.minutesLeft == null
        ? "On"
        : `On · next in ${String(s.minutesLeft)} min`,
  };
}
/** A Break setting: preset buttons (the current value joins them when it isn't one), sent to Break as it is pressed.
    `type`: the break type it belongs to; none for a Break from before break types, which takes flat settings. */
function breakChoice(
  label: string,
  key: string,
  presets: readonly (number | "never")[],
  cur: number | "never",
  text: (v: number | "never") => string,
  hint: string,
  type?: string,
): string {
  const nums = [
    ...new Set([...presets, cur].filter((v) => v !== "never")),
  ].sort((a, b) => a - b);
  const all =
    presets.includes("never") || cur === "never"
      ? [...nums, "never" as const]
      : nums;
  const id = `set-bk-${type ?? "x"}-${key}`;
  const typeAttr = type ? ` data-type="${escapeHtml(type)}"` : "";
  return `<div class="set-row" ${breakWords}><p class="set-l" id="${id}">${label}</p><div class="kinds" style="grid-template-columns:repeat(${String(all.length)},1fr)" role="group" aria-labelledby="${id}">${all.map((v) => `<button type="button" data-act="break-set" data-key="${key}"${typeAttr} data-val="${String(v)}" aria-pressed="${String(v === cur)}"${breakApp.busy ? " disabled" : ""}>${text(v)}</button>`).join("")}</div><p class="qhint">${hint}</p></div>`;
}
const minText = (v: number | "never"): string =>
  v === "never" ? "Never" : lengthText(v);
const countText = (v: number | "never"): string => String(v);
const skipText = (v: number | "never"): string =>
  v === "never" ? "Never" : v === 0 ? "Any time" : `${String(v)} s`;

/** One break type's settings. A Break from before break types (`legacy`) gets its flat keys instead. */
function breakTypeFields(
  t: BreakStatus["types"][number],
  legacy: boolean,
  removable: boolean,
): string {
  const type = legacy ? undefined : t.id;
  const rows =
    breakChoice(
      "Work",
      "workMinutes",
      [20, 30, 45, 50, 60, 90],
      t.workMinutes,
      minText,
      "Time between these breaks.",
      type,
    ) +
    breakChoice(
      "Break",
      "breakMinutes",
      [0.5, 1, 2, 5, 10, 15],
      t.breakMinutes,
      minText,
      "How long each one lasts.",
      type,
    ) +
    breakChoice(
      "Skip",
      legacy ? "skipDelaySeconds" : "skip",
      legacy ? [0, 15, 30, 60] : [0, 15, 30, 60, "never"],
      t.skip,
      skipText,
      t.skip === "never"
        ? "No Skip button: this break always runs to the end."
        : "When Skip unlocks after a break starts.",
      type,
    ) +
    breakChoice(
      "Postpones",
      "maxPostpones",
      [0, 1, 2, 3, 5],
      t.maxPostpones,
      countText,
      "0 turns the “more min” button off.",
      type,
    ) +
    (t.maxPostpones > 0
      ? breakChoice(
          "Postpone by",
          "postponeMinutes",
          [3, 5, 10, 15],
          t.postponeMinutes,
          minText,
          "What the “more min” button adds.",
          type,
        )
      : "");
  if (legacy) return rows;
  return `<fieldset class="set-type" ${breakWords}><legend class="sr">${escapeHtml(t.name)}</legend><div class="set-row"><label class="fld"><span>Name</span><input data-break-name="${escapeHtml(t.id)}" maxlength="40" autocomplete="off" enterkeyhint="done" value="${escapeHtml(t.name)}"></label></div>${rows}${
    removable
      ? `<div class="row-btns"><button type="button" class="btn" data-act="break-remove" data-type="${escapeHtml(t.id)}"${breakApp.busy ? " disabled" : ""}>Remove ${escapeHtml(t.name)}</button></div>`
      : ""
  }</fieldset>`;
}

function breakSettings(s: BreakStatus): string {
  const many = s.types.length > 1;
  return (
    s.types.map((t) => breakTypeFields(t, s.legacy, many)).join("") +
    (s.legacy
      ? `<p class="qhint" ${breakWords}>Run break-setup again to update Break and add more break types.</p>`
      : `<div class="row-btns" ${breakWords}>${breakBtn("break-add-type", "Add a short break")}</div><p class="qhint" ${breakWords}>Each break type has its own countdown. When two are due together the longer one runs, and it counts for the shorter one too. A new one starts as 30 seconds every 20 minutes with no Skip; change it above.</p>`) +
    `<div class="set-row" ${breakWords}><label class="fld"><span>Break page</span><input data-break-url maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="Your board’s link (empty shows a plain page)" value="${escapeHtml(s.url)}"></label><p class="qhint">The page shown on every screen during a break. Press Enter to save.</p></div>`
  );
}
function breakFields(): string {
  const v = breakApp.view;
  const card = (title: string, sub: string, dot: BreakLook["dot"]): string =>
    `<div class="set-break" ${breakWords}><p class="set-bt"><i class="set-dot ${dot}" aria-hidden="true"></i>${title}</p>${sub ? `<p class="qhint">${sub}</p>` : ""}</div>`;
  if (v.kind === "loading") return card("Checking Break…", "", "wait");
  if (v.kind === "elsewhere")
    return (
      card("Break runs on your computer", lastBreakLine(), "wait") +
      `<div class="set-row" ${breakWords}><p class="qhint">Start, pause and set up Lifeboard Break from the board’s desktop app on that computer.</p>${
        v.install === "available"
          ? `<div class="row-btns">${breakBtn("break-install", "Install the board as an app", true)}</div>`
          : v.install === "installed"
            ? `<div class="row-btns">${breakBtn("break-open", "Open the board’s app", true)}</div>`
            : ""
      }</div>`
    );
  if (v.kind === "allow")
    return (
      card(
        "Show Break here",
        v.denied
          ? "Full access is off for this app, so the board can’t see Break. Turn it on in the app’s permissions."
          : "To see and steer Break, the board’s app asks once for full access to this computer. It uses it only to read Break’s status and start or pause Break.",
        "wait",
      ) +
      `<div class="row-btns" ${breakWords}>${breakBtn("break-allow", v.denied ? "Open permissions" : "Allow", true)}</div>`
    );
  if (v.kind === "missing")
    return (
      card(
        "Break isn’t set up on this computer",
        "Lifeboard Break covers your screens with the board when it’s time for a break.",
        "off",
      ) +
      `<div class="row-btns" ${breakWords}>${breakBtn("copy-break-prompt", "Copy prompt for Claude Code", true)}</div><p class="qhint" ${breakWords}>Paste it into Claude Code in your board’s copy. The break-setup skill installs Break and starts it.</p>`
    );
  const { status: s, running } = v;
  const look = breakLook(s, running);
  return (
    card(look.title, look.sub, look.dot) +
    (look.buttons
      ? `<div class="row-btns" ${breakWords}>${look.buttons}</div>`
      : "") +
    (running && s.login !== null
      ? choice("Start at login", "break-login", ON_OFF, s.login ? "on" : "off")
      : "") +
    (running
      ? breakSettings(s)
      : `<p class="qhint" ${breakWords}>Start Break to change its settings here.</p>`) +
    (s.login === null
      ? `<p class="qhint" ${breakWords}>Break has no login entry: run break-setup to add one.</p>`
      : "")
  );
}
const breakSummary = (): string =>
  breakApp.view.kind === "status"
    ? breakLook(breakApp.view.status, breakApp.view.running).summary
    : lastBreakLine().replace(/\.$/, "");

/** The side menu (wide screens) and dropdown (phones) entries, each with a one-line summary of the page. */
function settingsNav(summaries: Record<SettingsPage, string>): string {
  const page = viewState.settingsPage;
  return `<nav class="set-nav" aria-label="Settings pages">
    <label class="set-q"><span class="sr">Search settings</span><input type="search" id="setQ" placeholder="Search settings" autocomplete="off" enterkeyhint="search" value="${escapeHtml(viewState.settingsQuery)}"></label>
    <label class="set-pick"><span class="sr">Settings page</span><select id="setPick">${SETTINGS_PAGES.map(([id, name]) => `<option value="${id}"${id === page ? " selected" : ""}>${name}</option>`).join("")}</select></label>
    <div class="set-tabs">${SETTINGS_PAGES.map(([id, name]) => `<button type="button" data-act="set-page" data-val="${id}" aria-current="${String(id === page)}">${name}<span>${escapeHtml(summaries[id])}</span></button>`).join("")}</div>
  </nav>`;
}

/** Shows the chosen page, or with a search typed, every row (on any page) whose words or page name match it. */
export function applySettingsView(root: ParentNode): void {
  const q = viewState.settingsQuery.trim().toLowerCase();
  let shown = 0;
  root.querySelectorAll<HTMLElement>(".set-sec").forEach((sec) => {
    const id = sec.dataset["sec"] ?? "",
      title = sec.querySelector(".set-h")?.textContent.toLowerCase() ?? "";
    let any = false;
    sec
      .querySelectorAll<HTMLElement>(":scope > :not(.set-h)")
      .forEach((row) => {
        const hit =
          !q ||
          title.includes(q) ||
          `${row.textContent} ${row.dataset["words"] ?? ""}`
            .toLowerCase()
            .includes(q);
        row.hidden = !hit;
        any ||= hit;
      });
    sec.hidden = q ? !any : id !== viewState.settingsPage;
    if (!sec.hidden) shown++;
  });
  const none = root.querySelector<HTMLElement>(".set-none");
  if (none) none.hidden = shown > 0;
  root.querySelectorAll<HTMLElement>(".set-tabs button").forEach((b) => {
    b.setAttribute(
      "aria-current",
      String(!q && b.dataset["val"] === viewState.settingsPage),
    );
  });
  const pick = root.querySelector<HTMLSelectElement>("#setPick");
  if (pick) {
    pick.value = viewState.settingsPage;
    pick.parentElement?.toggleAttribute("hidden", !!q);
  }
}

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
  const summaries: Record<SettingsPage, string> = {
    display: `${theme.name} · ${mode === "auto" ? "Auto" : mode === "dark" ? "Dark" : "Light"}`,
    game: `Ecosystem ${onOff(devicePrefs.eco)} · Garden ${onOff(devicePrefs.garden)}`,
    break: breakSummary(),
    assistant: `${voice.key === "theme" ? "Theme" : voice.key === "custom" ? "Your own" : (VOICE_PRESETS.find((p) => p.key === voice.key)?.label ?? "")} voice`,
    you:
      [profile.name, profile.placeName].filter(Boolean).join(" · ") ||
      "Name and place",
    elsewhere: "Week start, routine, publishing",
  };
  return `<div class="set-wrap">${settingsNav(summaries)}<div class="set-main">${
    section(
      "display",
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
      "game",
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
      "assistant",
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
    section("break", breakFields()) +
    section(
      "you",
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
      "elsewhere",
      `<p class="qhint">Week starts ${escapeHtml(firstDayOfHabitWeek())}. Pets, the week start, lessons a day, the nightly routine and publishing change through <code>lifeboard-setup</code> in your board's copy. To change anything else about your board, tell Claude Code there what you want; the <code>suggest</code> skill turns a wish into ways to build it.</p>`,
    )
  }<p class="qhint set-none" hidden>Nothing matches. Try a word like theme, voice or garden.</p></div></div>`;
}
