/* The owner's iPhone widgets (widgets/, set up by the widget-setup skill) show a snapshot that a scheduled task republishes.
   When today's tasks or this week's habit sessions change, poke that task through the Claude Code Remote connector,
   at most once every POKE_GAP_MS across this device's tabs. Its id is checks/profile.widget_trigger; without it,
   or without the connector in this view, nothing happens. */
import { liveCalendar } from "./calendar-feed.ts";
import { clock, habitWeekOf } from "./clock.ts";
import { model, profile, store } from "./state.ts";

const POKE_GAP_MS = 10 * 60_000;
/** a short wait so a tick and its undo, or a burst of ticks, is one run */
const BATCH_MS = 15_000;
const LAST_KEY = "lb-widget-poke";
/** set while a change waits for its poke, so a board closed before the poke pokes on its next load */
const PENDING_KEY = "lb-widget-pending";

let seen: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** What the widgets show: today's committed tasks and their state, this week's sessions per habit. */
function signature(): string {
  const tasks = model.tasks
    .filter((t) => t.days.includes(clock.today))
    .map((t) => `${t.id}:${t.done ? "x" : "o"}:${t.title}`)
    .sort();
  const week = habitWeekOf(clock.today);
  const sessions = model.habitSessions
    .filter((s) => s.date >= week)
    .map((s) => `${s.h}:${s.date}`)
    .sort();
  return JSON.stringify([clock.today, tasks, sessions]);
}

function read(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode: the gap and the pending mark hold for this tab only */
  }
}

async function poke(): Promise<void> {
  timer = null;
  const id = profile.widgetTrigger,
    mcp = liveCalendar.mcp;
  if (!id || !mcp) return;
  write(LAST_KEY, String(Date.now()));
  try {
    await mcp.callTool(
      "Claude Code Remote",
      "fire_trigger",
      { trigger_id: id },
      { cache: false },
    );
    write(PENDING_KEY, null);
  } catch (e) {
    console.warn("[lifeboard] widget refresh poke failed", e);
    schedule(); // try again after the gap; the pending mark stays for the next load
  }
}

function schedule(): void {
  if (timer) return;
  const wait = Math.max(BATCH_MS, read(LAST_KEY) + POKE_GAP_MS - Date.now());
  timer = setTimeout(() => void poke(), wait);
}

/** Called after each model rebuild. The first call records what the widgets would show, and pokes for a change
    an earlier visit saw but closed before poking. */
export function noteWidgetChanges(): void {
  // no trigger or no connector in this view: nothing could poke, so skip the signature work
  if (!store.ready || !profile.widgetTrigger || !liveCalendar.mcp) return;
  const sig = signature();
  if (seen === null) {
    seen = sig;
    if (read(PENDING_KEY)) schedule();
    return;
  }
  if (sig === seen) return;
  seen = sig;
  write(PENDING_KEY, "1");
  schedule();
}
