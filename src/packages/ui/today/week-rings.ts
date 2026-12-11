/* Week of rings: each day's ring = tasks done ÷ the day's pace or committed, whichever is smaller (SPEC.md "Ring %"); a past day shows its frozen ring
   (shared/rings.ts), today fills live. Tapping a day opens its tasks below the rings. From tide.warnAt a ring that isn't
   full shows the dusk warning (SPEC.md Dusk warning). */
import { addDays, daysBetween, type DateString } from "../../dates/index.ts";
import { dateOfInstant } from "../../dates/clock.ts";
import type { DuskWarning } from "../../game/index.ts";
import {
  missedTaskStatus,
  ringOverflow,
  ringPercent,
  type RingDay,
} from "../../tasks/index.ts";
import type { BoardTask } from "../board-model.ts";
import { currentDusk, currentGame, residentNameOf } from "../game/game.ts";
import { ecosystemOn } from "../shared/prefs.ts";
import {
  clock,
  relativeDay,
  weekdayName,
  weekdayShortName,
} from "../shared/clock.ts";
import { escapeHtml } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { tipEarnPoints, tipLosePoints, tipRow } from "../shared/tips.ts";
import { ringTasksOpenByDefault } from "../shared/media.ts";
import { isFoldOpen, setFoldOpen } from "../shared/prefs.ts";
import { render } from "../shared/redraw.ts";
import { boardRingTally, doneDateOf } from "../shared/rings.ts";
import { fillVoiceString, progressMark } from "../../themes/index.ts";
import {
  celebrateRingClose,
  currentTheme,
  ringCloseStamps,
  ringStamp,
} from "../shared/theme.ts";
import { boardVoice } from "../shared/voice.ts";
import { sectionHeader } from "../shared/sections.ts";
import { model, viewState } from "../shared/state.ts";
import { taskRow, type TaskRowOptions } from "../shared/task-row.ts";
import { effectiveDateOf } from "../shared/tasks.ts";
import { weekdayOf } from "../../dates/index.ts";

/** today's done count at the last render: the ring sweeps only when it grows */
let lastDoneToday: number | null = null;
/** the day whose ring close left a stamp on the card (kept across redraws until the ring reopens or the day ends) */
let stampedDay: DateString | null = null;
/** a day with nothing on it */
const NO_RING: RingDay = { done: 0, committed: 0, target: 0, extra: 0 };
/* tasks a past day committed to (committed_days, else its current date for tasks never tracked) */
const committedOn = (t: BoardTask, d: DateString): boolean =>
  t.days.length ? t.days.includes(d) : effectiveDateOf(t) === d;
/* a missed task's status now: done late, moved to another date, or still sitting on a past date (overdue/slipped) */
function missedStatus(t: BoardTask, d: DateString): string {
  if (t.done)
    return `<span class="m">${icon("check", 15)}Done late · ${t.doneAt ? relativeDay(dateOfInstant(t.doneAt)) : ""}</span>`;
  const st = missedTaskStatus(
    { due_date: t.due, deadline_date: t.deadline, done: false },
    d,
    clock.today,
  );
  if (st.kind === "moved")
    return st.to
      ? `<span class="m hot">Moved ${icon("arrow", 13)} ${relativeDay(st.to)}</span>`
      : '<span class="m hot">Moved · no date</span>';
  if (st.kind === "done_late") return "";
  return `<span class="m bad">${st.movedTo ? `Moved ${icon("arrow", 13)} ${relativeDay(st.movedTo)} · ` : ""}${st.kind === "overdue" ? "Overdue" : "Slipped"}</span>`;
}
/* a past day's tasks: what got done that day, then what it committed to and missed */
function pastDayTasks(d: DateString): string {
  const doneOn = (t: BoardTask): boolean => doneDateOf(t) === d;
  const done = model.tasks
    .filter(doneOn)
    .sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0));
  const missed = model.tasks.filter((t) => {
    const dd = doneDateOf(t);
    return !doneOn(t) && committedOn(t, d) && !(dd && dd < d);
  });
  const list = (
    title: string,
    a: BoardTask[],
    opts: (t: BoardTask) => TaskRowOptions,
    empty: string,
  ): string =>
    `<section class="sec t1">${sectionHeader(title, "", 1, a.length)}<div class="card">${a.length ? `<ul class="list">${a.map((t) => taskRow(t, opts(t))).join("")}</ul>` : `<p class="empty">${empty}</p>`}</div></section>`;
  return (
    list("Done", done, () => ({}), "Nothing finished that day.") +
    list(
      "Missed",
      missed,
      (t) => ({ status: missedStatus(t, d) }),
      "Nothing missed.",
    )
  );
}
export const ringTasksOpen = (): boolean =>
  isFoldOpen("rtasks", ringTasksOpenByDefault());
/** Folds the ring card's task panel and brings the card back into view (the panel can run several screens long). */
export function collapseRingTasks(): void {
  setFoldOpen("rtasks", false);
  render();
  setTimeout(() => {
    const c = document.querySelector(".card.rings"),
      y = c?.getBoundingClientRect().top;
    if (y != null && y < 60) scrollTo(0, Math.max(0, scrollY + y - 60));
  }, 0);
}

/** A count tile above the panel: tapping one opens the panel at that list. */
export interface RingTile {
  key: string;
  count: number;
  label: string;
  /** tone class: bad, hot */
  tone?: string;
  /** the section to scroll to */
  target: string;
  /** shown at zero too */
  always?: boolean;
}
/** What ending today as it stands would cost, in plain words ('' when nothing). */
function duskConsequence(dusk: DuskWarning, eggWaiting: boolean): string {
  const more = `finish ${String(dusk.toFeed)} more to feed them`;
  if (dusk.leaves)
    return `${residentNameOf(dusk.leaves) ?? "Your newest resident"} ${dusk.dies ? "dies" : "moves on"} tonight: ${more}.`;
  if (dusk.sulk)
    return `${dusk.sulk === "goesOn" ? "They keep sulking" : "They sulk tomorrow"}: ${more}.`;
  if (dusk.hunger > 0)
    return `${more.charAt(0).toUpperCase()}${more.slice(1)}.`;
  return eggWaiting
    ? `Finish ${String(dusk.left)} more to hatch today's egg.`
    : "";
}
/** The dusk warning line: an amber chip "N left today", a pulsing red dot from tide.lastChanceAt, and the consequence. */
export function duskLine(): string {
  const dusk = currentDusk();
  if (!dusk) return "";
  const said = duskConsequence(
    dusk,
    ecosystemOn() && currentGame()?.eggs.today?.outcome === "waiting",
  );
  return `<p class="dusk ${dusk.level}" role="status"><span class="dusk-c num">${dusk.level === "red" ? '<i class="dusk-dot" aria-hidden="true"></i>' : ""}${String(dusk.left)} left today</span>${said ? `<span class="dusk-t">${escapeHtml(said)}</span>` : ""}</p>`;
}
const EGG_PATH =
  "M8 1.5c3 0 5.5 5 5.5 9.2 0 3.6-2.4 5.8-5.5 5.8s-5.5-2.2-5.5-5.8C2.5 6.5 5 1.5 8 1.5z";
const EGG_WORDS = {
  waiting: "egg waiting on a full ring",
  hatched: "egg hatched",
  lost: "egg lost",
} as const;
/** The day's egg under its ring (SPEC.md Daily egg): outline while it waits, filled once hatched, struck through when lost. */
function eggMark(
  egg: { rarity: string; outcome: "waiting" | "hatched" | "lost" } | undefined,
): { html: string; words: string } {
  if (!egg) return { html: '<span class="we none"></span>', words: "" };
  const words = `${egg.rarity === "common" ? "" : egg.rarity + " "}${EGG_WORDS[egg.outcome]}`;
  return {
    html: `<span class="we ${egg.outcome} r-${egg.rarity}" title="${words}"><svg viewBox="0 0 16 18" aria-hidden="true"><path d="${EGG_PATH}"/>${egg.outcome === "lost" ? '<path class="x" d="M4 14 12 4"/>' : ""}</svg></span>`,
    words,
  };
}
/** After the ring line: what went past the pace, and what is left in the river (SPEC.md Ring %). */
const riverLine = (over: number, river: number): string =>
  (over ? ` ${String(over)} more past your pace.` : "") +
  (river
    ? ` ${String(river)} more ${river === 1 ? "waits" : "wait"} in the river.`
    : "");

export function weekRings(panelHtml: string, ringTiles: RingTile[]): string {
  const tally = boardRingTally(),
    theme = currentTheme(),
    days: DateString[] = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(clock.today, -i));
  const sel = days.includes(viewState.ringDay)
      ? viewState.ringDay
      : clock.today,
    open = ringTasksOpen();
  const lastFull = days
    .slice(0, 6)
    .reverse()
    .find((d) => (ringPercent(tally[d]) ?? 0) >= 1);
  const voice = boardVoice().strings;
  const t0 = tally[clock.today] ?? NO_RING,
    n0 = t0.done,
    left = t0.target - t0.done,
    over = ringOverflow(t0),
    river = Math.max(0, t0.committed - Math.max(t0.done, t0.target));
  const grew = lastDoneToday != null && n0 > lastDoneToday;
  lastDoneToday = n0;
  const msg = !t0.committed
    ? `Nothing due today. Anything you finish fills the ring.${lastFull ? ` Last full one: ${daysBetween(lastFull, clock.today) === 1 ? "yesterday" : weekdayName(weekdayOf(lastFull))}.` : ""}`
    : fillVoiceString(
        left <= 0 ? voice.ringClosed : voice.ringOpen,
        n0,
        t0.target,
      ) + riverLine(over, river);
  const closed = left <= 0 && t0.committed > 0;
  if (grew && closed) {
    stampedDay = ringCloseStamps() ? clock.today : null;
    setTimeout(celebrateRingClose, 0);
  }
  if (!closed) stampedDay = null;
  const stamp =
    closed && stampedDay === clock.today && ringCloseStamps()
      ? ringStamp(fillVoiceString(voice.stamp, n0, t0.target))
      : "";
  const eggs = ecosystemOn() ? (currentGame()?.eggs.recent ?? []) : [],
    showEggs = eggs.some((egg) => days.includes(egg.date));
  const cells = days
    .map((d) => {
      const egg = showEggs
        ? eggMark(eggs.find((entry) => entry.date === d))
        : { html: "", words: "" };
      const x = tally[d] ?? NO_RING,
        n = x.done,
        f = ringPercent(x) || 0,
        dayOver = ringOverflow(x),
        today = d === clock.today,
        full = f >= 1;
      const target = x.target ? String(x.target) : "";
      return `<li class="wr${today ? " now" : ""}${today && grew ? " grew" : ""}${full ? " full" : ""}${open && d === sel ? " sel" : ""}"><button class="wb" data-act="ring-day" data-val="${d}" aria-pressed="${String(open && d === sel)}" aria-label="${today ? "Today" : weekdayName(weekdayOf(d))}: ${String(n)} of ${target || "0"} done${full ? ", ring closed" : ""}${dayOver ? `, ${String(dayOver)} more past it` : ""}${egg.words ? ", " + egg.words : ""}. Show tasks"><span class="wl">${today ? "Today" : weekdayShortName(weekdayOf(d))}</span>
      <span class="wc"><svg viewBox="0 0 40 40" aria-hidden="true">${progressMark(theme.slots.progress, f, x.target, dayOver)}</svg></span><b class="wn num"><span>${String(n)}${x.target ? `<small>/${target}</small>` : ""}</span></b>${egg.html}</button></li>`;
    })
    .join("");
  const tiles = ringTiles
    .filter((x) => x.count || x.always)
    .map(
      (x) =>
        `<button class="rt-tile${x.tone ? " " + x.tone : ""}${x.count ? "" : " zero"}" data-act="ring-tile" data-val="${x.key}" data-id="${x.target}" aria-label="${String(x.count)} ${x.label}. Show them"><b class="num">${String(x.count)}</b><span>${x.label}</span></button>`,
    )
    .join("");
  const what =
    sel === clock.today
      ? "Today"
      : relativeDay(sel) === "yesterday"
        ? "Yesterday"
        : weekdayName(weekdayOf(sel));
  const toggle = `<div class="rt-tiles">${tiles}</div><button class="rt-b" data-act="ring-tasks" aria-expanded="${String(open)}" aria-controls="rtasks"><span class="rt-t">${open ? (sel === clock.today ? "Hide tasks" : `Hide ${what}'s tasks`) : "All tasks"}</span>${icon(open ? "up" : "chevD", 16)}${open ? '<kbd class="rt-k">Esc</kbd>' : ""}</button>`;
  const body = open
    ? `<div class="rt-body" id="rtasks">${sel === clock.today ? panelHtml : pastDayTasks(sel)}</div>`
    : "";
  return `<section class="sec z-now" aria-label="Tasks done of tasks committed, last seven days"><div class="card rings${open ? " open" : ""}"><ol class="wrow">${cells}</ol>${stamp}<p class="wmsg">${escapeHtml(msg)}</p>${duskLine()}${tipRow(tipEarnPoints(), tipLosePoints())}${toggle}${body}</div></section>`;
}
