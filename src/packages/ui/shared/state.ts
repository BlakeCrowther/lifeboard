/* The page's state: the store (the artifact db), the board model and profile rebuilt from it, and what the person is
   looking at (viewState). Model and profile are replaced in place by refreshBoard, so importers always see the latest. */
import { createStore } from "../../db/index.ts";
import type { RecurrenceRule } from "../../db/schema.ts";
import { daysBetween, type DateString } from "../../dates/index.ts";
import {
  DEFAULT_PROFILE,
  emptyBoardModel,
  type BoardModel,
  type Profile,
} from "../board-model.ts";
import { useDb } from "./artifact-runtime.ts";
import { clock } from "./clock.ts";

export const store = createStore({ connect: useDb });

export const model: BoardModel = emptyBoardModel();
export const profile: Profile = { ...DEFAULT_PROFILE };
/** Counts model rebuilds, so derived values (the game state) know when to recompute. */
export const modelRevision = { count: 0 };

export type SheetKind =
  "task" | "item" | "goal" | "habit" | "log" | "chat" | "settings" | "split";
export interface ChatMessage {
  role: "user" | "assistant";
  /** what is sent to Claude (the first one carries the task context) */
  content: string;
  /** what the log shows instead of content, when set */
  shown?: string | undefined;
}
/** A proposed step in Break into steps. */
export interface StepDraft {
  title: string;
  due: DateString;
  /** time box in minutes; null = none */
  minutes: number | null;
}

/** New task: the fields Fill in proposes. */
export interface TaskFill {
  title: string;
  notes: string;
  group: string;
  due: string;
  deadline: string;
  /** the owner's picks under the fields, kept across a redraw */
  icon?: string | undefined;
  project?: string | undefined;
  rule?: RecurrenceRule | null | undefined;
}

/** The open add/edit sheet. Which fields apply depends on kind. */
export interface Sheet {
  kind: SheetKind;
  /** the task, habit or wish list item being edited */
  id?: string | undefined;
  /** text carried over when switching kinds */
  name?: string | undefined;
  /** item: the list key */
  list?: string | undefined;
  /** new task: starting group and do date */
  defaults?: { group?: string; due?: DateString } | undefined;
  /** new task: the do date it opened with, used when the quick text has none */
  baseDue?: string | undefined;
  /** new task: full-form fields the person changed by hand; quick text no longer overwrites them */
  touched?: { title?: boolean; due?: boolean; rec?: boolean } | undefined;
  /** new task: a time of day the quick text named (minutes), kept for notes */
  time?: number | null | undefined;
  /** chat: the task asked about, the messages, and progress */
  taskId?: string | undefined;
  messages?: ChatMessage[] | undefined;
  busy?: boolean | undefined;
  error?: string | undefined;
  /** new task: words the owner gave back to the title from a chip's ×, never read as a date, time or repeat */
  kept?: string[] | undefined;
  /** new task: the fields Claude filled in (or the owner's edits of them), shown for review before Add */
  fill?: TaskFill | undefined;
  /** new task: Claude filled the fields (its title already in the board's voice), so Add doesn't reword the title */
  titleByClaude?: boolean | undefined;
  /** split and new task: the proposed steps */
  steps?: StepDraft[] | undefined;
  /** split: Claude is missing from the page, so the ask can be saved for the daily routine */
  offline?: boolean | undefined;
}

export type Tab = "today" | "plan" | "lists" | "life" | "grow";
/** What the person is looking at and has open; not saved anywhere. */
export const viewState = {
  tab: "today" as Tab,
  lifeArea: "health",
  growView: "habits",
  listKey: "groceries",
  /** the expanded task or wish list row */
  expandedId: null as string | null,
  /** a past day picked on the rings, whose tasks the Now column shows; null is today, so a page left open past
      midnight moves on with the day */
  ringDay: null as DateString | null,
  /** the suggestion whose Adjust box is open, and the one Claude is rewriting */
  adjustingId: null as string | null,
  adjustBusyId: null as string | null,
  /** "show more" toggles by key */
  expanded: {} as Record<string, boolean>,
  /** the description typed into Settings' "Make your own theme" */
  themeBrief: "",
  /** the Settings page shown, and the words typed in Settings' search */
  settingsPage: "display",
  settingsQuery: "",
  showTomorrow: false,
  wishFilter: "all",
  petFilter: "all",
  showCallScript: false,
  calendarDay: clock.today,
  calendarMonth: clock.today.slice(0, 7) + "-01",
  /** goal quarter being edited: '<goal id>:<quarter>' */
  editingQuarter: null as string | null,
  editingKeepsake: null as string | null,
  inspectedKeepsake: null as string | null,
  /** the habit whose plant is open in a closer look (Today's garden) */
  viewingHabit: null as string | null,
  animateHabitView: false,
  /** the inspect modal animates in only on the render that opens it */
  animateInspect: false,
  /** the resident whose card is open (residents id), and whether it animates in on this render */
  residentCard: null as string | null,
  animateResidentCard: false,
  collectionView: "dioramas",
  recordsView: "habits",
  breakTimer: { minutes: 2, endsAt: null as number | null, message: "" },
  quoteIndex: ((daysBetween("2026-01-01", clock.today) % 7) + 7) % 7,
  sheet: null as Sheet | null,
  duetBusy: false,
  /** the habit just logged or unlogged, so its garden tile animates once: d = +1/-1, week = its new count */
  habitPulse: null as {
    id: string;
    d: number;
    week: number;
    used?: boolean;
  } | null,
};
