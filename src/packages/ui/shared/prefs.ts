/* Two kinds of view preference. Device prefs (folds, list sorts) are remembered per device in localStorage `lb-ui`.
   Board prefs (Ecosystem, resident names, Garden, Tips, mode, theme, density, sound, commit lock, hard mode) live in checks/ui_prefs
   so every device matches. Each change is written on top of the value the db holds, read just before, so a device holding a
   stale copy changes only its own key. The Ecosystem and Garden switches are mirrored into device prefs. */
import {
  hardModeHistoryOf,
  switchHardMode,
  type HardModeEntry,
} from "../../game/index.ts";
import { todayDate } from "../../dates/clock.ts";
import { objectOf } from "./format.ts";
import { scheduleRender } from "./redraw.ts";
import { store } from "./state.ts";
import {
  applyTheme,
  currentTheme,
  density,
  refreshThemeChrome,
  setDensity,
  setSound,
  soundOn,
} from "./theme.ts";
import { toast } from "./toast.ts";

export const devicePrefs: {
  fold: Record<string, boolean>;
  sort: Record<string, string>;
  eco: boolean;
  garden: boolean;
} = { fold: {}, sort: {}, eco: true, garden: true };
try {
  const saved: unknown = JSON.parse(localStorage.getItem("lb-ui") || "null");
  if (saved && typeof saved === "object") {
    const r = saved as {
      fold?: unknown;
      sort?: unknown;
      eco?: unknown;
      garden?: unknown;
      labs?: unknown;
    };
    devicePrefs.fold =
      r.fold && typeof r.fold === "object"
        ? (r.fold as Record<string, boolean>)
        : {};
    devicePrefs.sort =
      r.sort && typeof r.sort === "object"
        ? (r.sort as Record<string, string>)
        : {};
    devicePrefs.eco = (r.eco ?? r.labs) !== false;
    devicePrefs.garden = (r.garden ?? r.labs) !== false;
  }
} catch {
  /* defaults */
}
export function saveDevicePrefs(): void {
  try {
    localStorage.setItem("lb-ui", JSON.stringify(devicePrefs));
  } catch {
    /* private mode: keep in memory */
  }
}
export const isFoldOpen = (key: string, openByDefault: boolean): boolean =>
  key in devicePrefs.fold ? !!devicePrefs.fold[key] : openByDefault;
export function setFoldOpen(key: string, open: boolean): void {
  devicePrefs.fold[key] = open;
  saveDevicePrefs();
}

/** A resident test link (#eco, ?resident=<id>, #resident=<id>, #resident-<id>) turns the Ecosystem on for this visit. */
export const ecosystemLink = { forced: false };
export const ecosystemOn = (): boolean =>
  devicePrefs.eco || ecosystemLink.forced;
export const gardenOn = (): boolean => devicePrefs.garden;
export const gameOn = (): boolean => ecosystemOn() || gardenOn();

/** Explanatory tips (checks/ui_prefs.tips): on unless the board turned them off. */
let tipsEnabled = true;
export const tipsOn = (): boolean => tipsEnabled;

/** Resident names always shown over the Ecosystem (checks/ui_prefs.names); off: a name shows on tap and for a few seconds after naming. */
let namesAlways = false;
export const namesAlwaysOn = (): boolean => namesAlways;

/** Mode = light, dark or auto (follow the device). Stored under the old name `theme` (checks/ui_prefs.theme, localStorage `lb-theme`, `data-theme`). */
export function setMode(mode: string): void {
  if (mode === "auto") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = mode;
  try {
    localStorage.setItem("lb-theme", mode);
  } catch {
    /* ignore */
  }
  refreshThemeChrome();
}

interface BoardPrefs {
  eco?: unknown;
  garden?: unknown;
  /** old name for eco and garden together */
  labs?: unknown;
  /** the mode (light, dark, auto), under its old name */
  theme?: unknown;
  tips?: unknown;
  /** resident names always shown in the Ecosystem */
  names?: unknown;
  /** an installed theme's id (themes/<id>) */
  themeId?: unknown;
  /** 'roomy' or 'compact' */
  density?: unknown;
  /** ring-close chime */
  sound?: unknown;
  /** commit lock minutes, or 'end' */
  commitLock?: unknown;
  /** hard mode's history, [{ on, from }] (game package hard-mode.ts) */
  hardMode?: unknown;
  /** reword new task titles in the board's voice; on unless false */
  taskVoice?: unknown;
  /** assistant speed for quick jobs (rewrites) and for chat: an AssistantSpeed */
  assistantQuick?: unknown;
  assistantChat?: unknown;
}
const prefsValueOf = (
  doc: { value?: unknown } | null | undefined,
): BoardPrefs | null => objectOf(doc?.value);
const boardPrefsValue = (): BoardPrefs | null =>
  prefsValueOf(store.get("checks", "ui_prefs"));
let boardPrefsSeen = 0;
function applyTipsAndNames(v: BoardPrefs | null): void {
  tipsEnabled = v?.tips !== false;
  namesAlways = v?.names === true;
}
/** Applies checks/ui_prefs if it changed since last seen; true when the Ecosystem or Garden switch changed. */
export function applyBoardPrefs(): boolean {
  const d = store.get("checks", "ui_prefs"),
    v = boardPrefsValue();
  if (!d || !v || !((d.updated_at ?? 0) > boardPrefsSeen)) return false;
  boardPrefsSeen = d.updated_at ?? 0;
  const eco = v.eco ?? v.labs,
    garden = v.garden ?? v.labs;
  let switched = false;
  if (
    (typeof eco === "boolean" && eco !== devicePrefs.eco) ||
    (typeof garden === "boolean" && garden !== devicePrefs.garden)
  ) {
    if (typeof eco === "boolean") devicePrefs.eco = eco;
    if (typeof garden === "boolean") devicePrefs.garden = garden;
    saveDevicePrefs();
    switched = true;
  }
  if (typeof v.theme === "string" && v.theme) setMode(v.theme);
  if (typeof v.themeId === "string" && v.themeId !== currentTheme().id)
    applyTheme(v.themeId);
  if (
    (v.density === "compact" || v.density === "roomy") &&
    v.density !== density()
  )
    setDensity(v.density);
  if (typeof v.sound === "boolean" && v.sound !== soundOn()) setSound(v.sound);
  applyTipsAndNames(v);
  return switched;
}
export function setTips(on: boolean): void {
  saveBoardPrefs({ tips: on });
}
export function setNamesAlways(on: boolean): void {
  saveBoardPrefs({ names: on });
}
/** Hard mode's history (checks/ui_prefs.hardMode): when a resident that goes hungry too long dies instead of moving on. */
export const hardModeHistory = (): HardModeEntry[] =>
  hardModeHistoryOf(boardPrefsValue());
/** The owner switched hard mode: it takes effect from the next board day, so the past and tonight stay as they were. The
    switch is applied to the history the db holds, so an entry another device stored is kept. The day is read from the
    clock now: clock.today follows only a render, so on a page that slept it can be a day already closed. */
export function setHardMode(on: boolean): void {
  const today = todayDate();
  saveBoardPrefs((stored) => ({
    hardMode: switchHardMode(stored?.hardMode, on, today),
  }));
}
/* updated_at only ever grows, across devices too, so every device applies the newest value even when clocks disagree */
let lastStamp = 0;
const nextStamp = (stored: unknown): number => {
  lastStamp = Math.max(
    Date.now(),
    lastStamp + 1,
    (typeof stored === "number" ? stored : 0) + 1,
  );
  return lastStamp;
};
/** Changes board prefs: `change` gives the keys to set, from the value the db holds (read just before the write) or, for
    the copy shown at once, this page's. If the db can't confirm that read, nothing is written, the prefs go back to the
    saved ones and a toast says so. */
export function saveBoardPrefs(
  change: BoardPrefs | ((stored: BoardPrefs | null) => BoardPrefs),
): void {
  if (!store.ready) {
    toast(
      "Your data isn't connected in this view, so that setting wasn't saved.",
    );
    return;
  }
  const keysOf =
    typeof change === "function" ? change : (): BoardPrefs => change;
  store
    .rewrite("checks", "ui_prefs", (doc) => {
      const stored = prefsValueOf(doc);
      return {
        ...doc,
        value: { ...stored, ...keysOf(stored) },
        updated_at: nextStamp(doc?.["updated_at"]),
      };
    })
    .catch((e: unknown) => {
      console.warn("[prefs]", e);
      boardPrefsSeen = 0;
      applyBoardPrefs();
      applyTipsAndNames(boardPrefsValue());
      scheduleRender();
      toast(
        "That setting didn't save because the board couldn't reach its data. Try again.",
      );
    });
}
/** Commit lock (checks/ui_prefs.commitLock): minutes after a task lands on today during which moving it off today
    undoes today's commitment. 0 = locked at once, Infinity ('end') = never locks. */
export function commitLockMinutes(): number {
  const v = boardPrefsValue()?.commitLock;
  return v === "end"
    ? Infinity
    : Number.isFinite(Number(v)) && Number(v) > 0
      ? Number(v)
      : 0;
}

/** How hard the assistant thinks: the page's model tiers (quick ≈ fastest model), named for people, not vendors. */
export type AssistantSpeed = "quick" | "default" | "complex";
export const ASSISTANT_SPEEDS: readonly (readonly [AssistantSpeed, string])[] =
  [
    ["quick", "Quick"],
    ["default", "Standard"],
    ["complex", "Deep"],
  ];
const isAssistantSpeed = (v: unknown): v is AssistantSpeed =>
  ASSISTANT_SPEEDS.some(([k]) => k === v);
/** The board's speed for a kind of job; quick jobs default to Quick, chat to Standard. */
export function assistantSpeed(job: "quick" | "chat"): AssistantSpeed {
  const v =
    boardPrefsValue()?.[job === "quick" ? "assistantQuick" : "assistantChat"];
  return isAssistantSpeed(v) ? v : job === "quick" ? "quick" : "default";
}
export const taskVoiceOn = (): boolean =>
  boardPrefsValue()?.taskVoice !== false;
/** The commit lock as Settings shows it: '0', '5', '180' … or 'end'. */
export function commitLockValue(): string {
  const m = commitLockMinutes();
  return m === Infinity ? "end" : String(m);
}

/** What a skipped break costs: the board's checks/break_rules.skipCost, else undefined (the game's RULES apply). */
export function breakSkipCost(): number | undefined {
  const rules = store.get("checks", "break_rules")?.value as
    { skipCost?: unknown } | null | undefined;
  const cost = rules && rules.skipCost != null ? Number(rules.skipCost) : NaN;
  return Number.isFinite(cost) ? Math.max(0, cost) : undefined;
}
