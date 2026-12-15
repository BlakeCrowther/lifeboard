/* Today's Habits card: rings (one per habit, toward the weekly target) or, with the Garden on, one plot per habit.
   Habit pips (SPEC.md "Habit pips"): daily = one mark per day, weekly = one per session; the theme picks the shapes.
   Fill: 0..floor fills the bottom half, floor..target the top half. */
import type { HabitStats } from "../../habits/index.ts";
import { currentGame } from "../game/game.ts";
import { loadedGarden } from "../game/game-modules.ts";
import type { BoardHabit } from "../board-model.ts";
import {
  clock,
  firstDayOfHabitWeek,
  habitWeekOf,
  lastDayOfHabitWeek,
} from "../shared/clock.ts";
import { escapeHtml, plural } from "../shared/format.ts";
import { lastWeekCheck } from "../shared/habit-weeks.ts";
import { icon } from "../shared/icons.ts";
import { gardenOn, isFoldOpen } from "../shared/prefs.ts";
import { goLink, sectionHeader } from "../shared/sections.ts";
import { tipGarden, tipRow } from "../shared/tips.ts";
import { viewState } from "../shared/state.ts";
import {
  sessionMarkBonus,
  sessionMarkPath,
  sessionMarkSpan,
} from "../../themes/index.ts";
import { currentTheme } from "../shared/theme.ts";
import { daysBetween } from "../../dates/index.ts";

/** A habit on Today: its stats, target met, and floor at risk. */
export interface HabitTile {
  h: BoardHabit;
  st: HabitStats;
  met: boolean;
  low: boolean;
  /** the floor's final chance: the week's last day, or a daily habit's evening */
  last: boolean;
}

let pipCount = 0;
function pipFill(n: number, floor: number, target: number): number {
  const f = Math.max(1, floor),
    t = Math.max(f, target);
  if (n <= 0) return 0;
  if (n < f) return (0.5 * n) / f;
  return t <= f ? 1 : Math.min(1, 0.5 + (0.5 * (n - f)) / (t - f));
}
const pipSvg = (inner: string, cls = "", viewBox = "1 1 18 23"): string =>
  `<svg class="pip${cls}" viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;
function dailyPip(
  n: number,
  floor: number,
  target: number,
  { future = false, today = false }: { future?: boolean; today?: boolean } = {},
): string {
  const daily = currentTheme().slots.daily,
    mark = sessionMarkPath(daily),
    [top, bottom] = sessionMarkSpan(daily),
    mid = (top + bottom) / 2;
  const fr = future ? 0 : pipFill(n, floor, target),
    id = "pd" + String(++pipCount),
    y = (bottom - (bottom - top) * fr).toFixed(2);
  const miss = !future && !today && n < floor,
    above = !future && n > target;
  let s = above
    ? '<g class="rb" fill="none" stroke-width="2"><path d="M-4 16a14 14 0 0 1 28 0" class="r1"/><path d="M-2 16a12 12 0 0 1 24 0" class="r2"/><path d="M0 16a10 10 0 0 1 20 0" class="r3"/></g>'
    : "";
  s += `<path d="${mark}" class="${future ? "dz" : "de"}"/>`;
  if (fr > 0)
    s += `<clipPath id="${id}"><rect x="0" y="${y}" width="20" height="24"/></clipPath><path d="${mark}" class="df" clip-path="url(#${id})"/>`;
  if (!future && fr < 1)
    s += `<clipPath id="${id}f"><path d="${mark}" transform="translate(10 ${String(mid)}) scale(.84) translate(-10 ${String(-mid)})"/></clipPath><line x1="0" y1="${String(mid)}" x2="20" y2="${String(mid)}" class="dl" clip-path="url(#${id}f)"/>`;
  if (!future)
    s += `<path d="${mark}" class="${miss ? "dm" : fr >= 0.5 ? "dok" : "do"}"/>`;
  return pipSvg(s, today ? " today" : "");
}
function weeklyPip(
  on: boolean,
  { floorSlot = false, extra = false, hot = false } = {},
): string {
  const weekly = currentTheme().slots.weekly,
    mark = sessionMarkPath(weekly);
  let s = `<path d="${mark}" class="${extra ? "hx" : on ? "hf" : "he"}"/>`;
  if (floorSlot) s += `<path d="${mark}" class="hs${on ? " on" : ""}"/>`;
  if (extra) s += sessionMarkBonus(weekly);
  return pipSvg(s, hot ? " hot" : "", "2 2 16 20");
}
export function habitPips(h: BoardHabit, st: HabitStats, hot = -1): string {
  if (h.daily)
    return (
      '<span class="pips dly">' +
      st.days
        .map(
          (x) =>
            `<span class="pd${x.today ? " td" : ""}">${dailyPip(x.n, h.floor, h.target, x)}<small>${"SMTWTFS"[new Date(x.d + "T12:00").getDay()] ?? ""}</small></span>`,
        )
        .join("") +
      "</span>"
    );
  const n = Math.max(h.target, st.week);
  let p = "";
  for (let i = 0; i < n; i++)
    p += weeklyPip(i < st.week, {
      floorSlot: i < h.floor,
      extra: i >= h.target,
      hot: i === hot,
    });
  return `<span class="pips wk" style="--n:${String(n)}">${p}</span>`;
}
/** Streak badge: solid = safe this week, outlined = still needs the floor, red = at risk. */
export function flameBadge(st: HabitStats, low: boolean): string {
  if (!st.streak) return "";
  return `<span class="flb num${st.pending ? (low ? " risk" : " pend") : ""}" title="${String(st.streak)}-week streak${st.pending ? ", not safe yet this week" : ""}">${icon("flame", 11)}${String(st.streak)}</span>`;
}
function lastWeekLine(): string {
  const wc =
    daysBetween(habitWeekOf(clock.today), clock.today) <= 1
      ? lastWeekCheck()
      : null;
  return wc && wc.rows.length
    ? `Last week: ${String(wc.kept)} of ${String(wc.rows.length)} streaks kept${wc.reset ? `, ${String(wc.reset)} reset` : ""}. `
    : "";
}

/** What needs attention first: a last chance today, then a streak at risk, then a target still to hit; done habits sink,
    and a plant that is waiting, in bloom or withered has nothing to do until the week turns. Stable inside each rank. */
const attention = (
  t: HabitTile,
  resting: (key: string) => boolean = () => false,
): number => (resting(t.h.key) ? 4 : t.met ? 3 : t.last ? 0 : t.low ? 1 : 2);
const byAttention = (
  hs: HabitTile[],
  resting?: (key: string) => boolean,
): HabitTile[] =>
  hs
    .map((t, i) => ({ t, i, r: attention(t, resting) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.t);

/** Habit rings: one per habit, filling toward the weekly target. The dot on each ring is the floor that keeps the streak alive. */
export function habitRings(
  hs: HabitTile[],
  done: number,
  total: number,
  daysLeft: number,
): string {
  if (!hs.length) return "";
  const allTarget = hs.every((x) => x.met),
    allFloor = hs.every((x) => x.st.week >= x.h.floor);
  const lowN = hs.filter((x) => x.low).length;
  const msg = allTarget
    ? "Perfect week. Every habit hit its target."
    : allFloor
      ? "Every streak is safe this week. The rest is bonus."
      : lowN
        ? `${plural(lowN, "streak")} need${lowN === 1 ? "s" : ""} a session in the next ${plural(daysLeft, "day")}.`
        : "Tap a habit to log a session.";
  const tiles = byAttention(hs)
    .map(({ h, st, met, low }) => {
      const p = habitPips(h, st),
        count = h.daily ? st.today : st.week;
      const label = `Log a ${h.name} session today. ${String(count)} of ${String(h.target)} ${h.daily ? "today" : "this week"}${met ? ", target hit" : count >= h.floor ? ", streak safe" : low ? ", streak at risk" : ""}. ${st.streak ? `${String(st.streak)}-week streak.` : "No streak yet."}`;
      return `<li class="pt${met ? " met" : ""}${low ? " low" : ""}"><button class="ptb" data-act="log" data-id="${h.id}" aria-label="${escapeHtml(label)}"><span class="ptt"><span class="ptn">${escapeHtml(h.name.split(" ")[0])}</span>${flameBadge(st, low)}</span><span class="ptp" aria-hidden="true">${p}</span></button>
      <button class="hminus" data-act="unlog" data-id="${h.id}" aria-label="Remove a ${escapeHtml(h.name)} session from ${h.daily ? "today" : "this week"}"${count ? "" : " disabled"}>${icon("minus", 13)}</button></li>`;
    })
    .join("");
  const f = total ? Math.min(done / total, 1) : 0,
    C = 238.8;
  return `<section class="sec z-now habitsec">${sectionHeader("Habits", goLink("All", "grow/habits"), 2, `${String(done)}/${String(total)}`)}
    <div class="card hsc"><div class="hscore${f >= 1 ? " full" : ""}" role="img" aria-label="Week score ${String(Math.round(f * 100))} percent, ${String(done)} of ${String(total)} sessions"><svg viewBox="0 0 88 88" aria-hidden="true"><circle class="ht" cx="44" cy="44" r="38"/><circle class="ha" cx="44" cy="44" r="38" stroke-dasharray="${String(C)}" stroke-dashoffset="${(C - C * f).toFixed(1)}" transform="rotate(-90 44 44)"/></svg><b class="num">${String(Math.round(f * 100))}%<small>this week</small></b></div>
    <ul class="pgrid">${tiles}</ul></div><p class="wmsg">${escapeHtml(lastWeekLine() + msg)}</p></section>`;
}

/** Garden: the habits card as a garden. One plot per habit; tap the plant (or +) to log, − to undo.
    '' until the game state is ready (Today falls back to the rings card). */
export function gardenHabits(
  hs: HabitTile[],
  done: number,
  total: number,
  daysLeft: number,
): string {
  const garden = loadedGarden();
  if (!gardenOn() || !hs.length || !garden) return "";
  const g = currentGame();
  if (!g) return "";
  const plotByKey = new Map(g.plots.map((p) => [p.key, p])),
    pulse = viewState.habitPulse;
  const label = (name: string): string =>
    (garden.LOOK_LABELS[name] ?? "").toLowerCase();
  const firstDay = firstDayOfHabitWeek(),
    lastDay = lastDayOfHabitWeek();
  const statusOf = (
    { met, last }: HabitTile,
    pl: NonNullable<ReturnType<typeof plotByKey.get>>,
  ): string => {
    const vis = garden.plotLook(pl),
      nextRarity =
        pl.showing === "bloom" && pl.upcoming ? pl.upcoming.rarity : "common";
    return pl.waiting
      ? `Seed · goes in ${firstDay}`
      : pl.showing === "withered"
        ? `Withered · new seed ${firstDay}`
        : pl.showing === "bloom"
          ? `In bloom · pressed ${firstDay}${nextRarity !== "common" ? ` · ${nextRarity} seed next` : ""}`
          : last && pl.alive
            ? pl.daily
              ? `${String(pl.need)} more before bed`
              : `${String(pl.need)} more today`
            : pl.daily
              ? pl.need > 0
                ? `${String(pl.need)} more today${pl.stage ? " or it withers" : " to sprout"}`
                : pl.grows
                  ? `Grows to ${label(pl.next ?? "")} ${firstDay}`
                  : `Today done · every day to ${lastDay}`
              : vis === "wilt"
                ? `Thirsty · ${String(pl.need)} more by ${lastDay}`
                : pl.grows
                  ? pl.stage >= 4
                    ? met
                      ? "In full bloom"
                      : "Blooming"
                    : `Grows to ${label(pl.next ?? "")} ${firstDay}`
                  : pl.stage === 0
                    ? `${plural(pl.need, "session")} to sprout`
                    : `${String(pl.need)} more to grow`;
  };
  const tile = (t: HabitTile): string => {
    const { h, st, met, low, last } = t;
    let anim = "";
    if (pulse && !pulse.used && pulse.id === h.id && pulse.week === st.week) {
      pulse.used = true;
      anim = pulse.d > 0 ? " add" : " sub";
    }
    const pl = plotByKey.get(h.key);
    if (!pl) return "";
    const vis = garden.plotLook(pl);
    const hot = anim && pulse ? (pulse.d > 0 ? st.week - 1 : st.week) : -1,
      p = habitPips(h, st, hot);
    const status = statusOf(t, pl);
    const cls = !pl.alive || vis === "wilt" ? " warn" : pl.grows ? " good" : "";
    const count = h.daily ? st.today : st.week;
    const aria = `Open ${h.name}. ${String(count)} of ${String(h.target)} ${h.daily ? "today" : "this week"}. Plant: ${label(vis)}. ${status}.`;
    const risk =
      pl.alive && !pl.showing && !pl.waiting
        ? last
          ? " last"
          : low
            ? " low"
            : ""
        : "";
    return `<li class="gt${met ? " met" : ""}${risk}${anim}"><button class="gtp" data-act="habit-view" data-id="${h.id}" aria-label="${escapeHtml(aria)}">${garden.plotSVG(pl, 84)}</button>
      <div class="gtm"><span class="ptt"><span class="ptn">${escapeHtml(h.name)}</span>${flameBadge(st, low)}</span><span class="ptp" aria-hidden="true">${p}</span><span class="gts${cls}">${escapeHtml(status)}</span></div>
      <div class="gstep"><button class="gs-m" data-act="unlog" data-id="${h.id}" aria-label="Remove a ${escapeHtml(h.name)} session from ${h.daily ? "today" : "this week"}"${count ? "" : " disabled"}>${icon("minus", 15)}</button><span class="gs-n num" aria-hidden="true">${String(count)}<small>/${String(h.target)}${h.daily ? " today" : ""}</small></span><button class="gs-p" data-act="log" data-id="${h.id}" aria-label="Log a ${escapeHtml(h.name)} session today">${icon("plus", 17)}</button></div></li>`;
  };
  const sorted = byAttention(hs, (key) => {
    const pl = plotByKey.get(key);
    return !!pl && (pl.waiting || !!pl.showing);
  });
  const daily = sorted.filter((x) => x.h.daily),
    weekly = sorted.filter((x) => !x.h.daily);
  const group = (xs: HabitTile[], title: string, groupIcon: string): string =>
    xs.length
      ? `${daily.length && weekly.length ? `<p class="gtg">${groupIcon}<span>${title}</span></p>` : ""}<ul class="gtiles">${xs.map(tile).join("")}</ul>`
      : "";
  const tiles =
    group(
      daily,
      "Daily",
      '<svg viewBox="1 1 18 23" aria-hidden="true"><path d="' +
        sessionMarkPath(currentTheme().slots.daily) +
        '" fill="var(--daily)"/></svg>',
    ) +
    group(
      weekly,
      "Weekly",
      '<svg viewBox="2 2 16 20" aria-hidden="true"><path d="' +
        sessionMarkPath(currentTheme().slots.weekly) +
        '" fill="var(--weekly)"/></svg>',
    );
  const lowN = hs.filter((x) => x.low).length;
  const msg = g.season.opens
    ? "Sessions this week still count for streaks."
    : hs.every((x) => x.met)
      ? "Perfect week. Every plant is drinking its fill."
      : hs.every((x) => x.st.week >= x.h.floor)
        ? `Every plant grows on ${firstDay}. The rest is bonus.`
        : lowN
          ? `${plural(lowN, "plant")} need${lowN === 1 ? "s" : ""} water in the next ${plural(daysLeft, "day")}.`
          : `Tap + to log a session, or a plant for a closer look. Meet the floor and it grows a stage on ${firstDay}.`;
  const season = g.season.opens
    ? `Garden opens Mon ${garden.formatShortDate(g.season.opens)}`
    : g.season.label;
  const viewing = hs.find((x) => x.h.id === viewState.viewingHabit),
    viewingPlot = viewing && plotByKey.get(viewing.h.key);
  const modal =
    viewing && viewingPlot
      ? habitModal(
          viewing,
          garden.plotSVG(viewingPlot, 132),
          label(garden.plotLook(viewingPlot)),
          statusOf(viewing, viewingPlot),
        )
      : "";
  /* a row that scrolls sideways, sorted by what needs attention; Show all wraps every tile into view */
  const all = isFoldOpen("habits:all", false),
    showAll =
      hs.length > 3
        ? `<button class="link hall" data-act="habits-all" aria-expanded="${String(all)}">${all ? "Show less" : `Show all ${String(hs.length)}`}</button>`
        : "";
  return `${modal}<section class="sec z-now habitsec${all ? " all" : ""}">${sectionHeader("Habits", showAll + goLink("History", "grow/habits"), 2, `${String(done)}/${String(total)}`)}
    <div class="card gcard"><p class="gwh"><span>${escapeHtml(season)}</span>${g.season.opens ? "" : `<span class="muted">ends ${garden.formatShortDate(g.season.ends)}</span>`}</p>${tiles}</div><p class="wmsg">${escapeHtml(lastWeekLine() + msg)}</p>${tipRow(tipGarden())}</section>`;
}

/** A closer look at one habit's plant: the plant large, the week so far, and log, undo and edit. Tapping a plant opens it. */
function habitModal(
  { h, st, low }: HabitTile,
  art: string,
  look: string,
  status: string,
): string {
  const count = h.daily ? st.today : st.week,
    per = h.daily ? "today" : "this week";
  const stats: [string, string][] = [
    [h.daily ? "Today" : "This week", `${String(count)} / ${String(h.target)}`],
    ["Floor", `${String(h.floor)} a ${h.daily ? "day" : "week"}`],
    ["Streak", st.streak ? plural(st.streak, "week") : "none yet"],
  ];
  const animate = viewState.animateHabitView;
  return `<div class="kmodal${animate ? " in" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHtml(h.name)}"><button class="km-bg" data-act="habit-view" data-id="" aria-label="Close" tabindex="-1"></button>
      <article class="km-card hv"><button class="km-x" data-act="habit-view" data-id="" aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      <div class="km-art">${art}</div><div class="dio-info"><p class="dio-k">${escapeHtml(h.daily ? "Daily habit" : "Weekly habit")}${look ? ` · ${escapeHtml(look)}` : ""}</p><p class="dio-h">${escapeHtml(h.name)} ${flameBadge(st, low)}</p><p class="gal-s">${escapeHtml(status)}</p>
      <div class="hv-pips" aria-hidden="true">${habitPips(h, st)}</div>
      <dl class="dio-st">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${escapeHtml(v)}</dd></div>`).join("")}</dl>
      ${h.notes ? `<p class="dio-l">${escapeHtml(h.notes)}</p>` : ""}
      <div class="row-btns" style="margin-top:12px"><button class="btn primary" data-act="log" data-id="${h.id}">${icon("plus", 18)}Log a session</button><button class="btn" data-act="unlog" data-id="${h.id}" aria-label="Remove a ${escapeHtml(h.name)} session from ${per}"${count ? "" : " disabled"}>${icon("minus", 18)}Remove one</button><button class="btn ghost" data-act="edit-habit" data-id="${h.id}">${icon("edit", 18)}Edit</button></div></div></article></div>`;
}
