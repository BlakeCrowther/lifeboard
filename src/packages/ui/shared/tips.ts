/* Explanatory tips: a "how does this work" button with a short note under it. One board-wide switch
   (checks/ui_prefs.tips, default on); off renders nothing. Every number in a note comes from RULES, so tips follow
   the game. Open notes are remembered in viewState.expanded so a re-render keeps them open. */
import { RULES } from "../../game/index.ts";
import { escapeHtml } from "./format.ts";
import { icon } from "./icons.ts";
import { ecosystemOn, tipsOn } from "./prefs.ts";
import { viewState } from "./state.ts";

const key = (id: string): string => "tip-" + id;

/** Flips a tip's note without a re-render: state, button and note together. */
export function toggleTip(id: string): void {
  const open = !viewState.expanded[key(id)];
  viewState.expanded[key(id)] = open;
  document
    .querySelector(`[data-act="tip"][data-id="${id}"]`)
    ?.setAttribute("aria-expanded", String(open));
  const note = document.getElementById(key(id));
  if (note) note.hidden = !open;
}

/** The info button and its note, as one string each so a view can put the button in a row and the note below it. Both
    are '' when tips are off. */
export function tip(
  id: string,
  label: string,
  note: string,
): { button: string; note: string } {
  if (!tipsOn()) return { button: "", note: "" };
  const open = !!viewState.expanded[key(id)];
  return {
    button: `<button type="button" class="tip-b" data-act="tip" data-id="${id}" aria-expanded="${String(open)}" aria-controls="${key(id)}">${icon("info", 16)}<span>${escapeHtml(label)}</span></button>`,
    note: `<p class="tip-n" id="${key(id)}"${open ? "" : " hidden"}>${note}</p>`,
  };
}

/** A row of tip buttons with their notes underneath ('' when tips are off). */
export function tipRow(...tips: { button: string; note: string }[]): string {
  const shown = tips.filter((t) => t.button);
  return shown.length
    ? `<div class="tip-row">${shown.map((t) => t.button).join("")}</div>${shown.map((t) => t.note).join("")}`
    : "";
}

const pct = (f: number): string => String(Math.round(f * 100)) + "%";
const hourLabel = (h: number): string =>
  String(h % 12 || 12) + (h < 12 ? " am" : " pm");

/* Points tips talk about Growth and the Ecosystem, so they show only while it is on. */
const none = { button: "", note: "" };

export const tipEarnPoints = (): { button: string; note: string } =>
  !ecosystemOn()
    ? none
    : tip(
        "points",
        "What earns points",
        `Each day’s ring closes at your pace: the number of tasks you usually finish (your median over the last ${String(RULES.ring.paceDays)} days, ${String(RULES.ring.paceMin)} to ${String(RULES.ring.paceMax)}), or everything committed when that is fewer. Anything else on today is the river: it never counts against you. A closed ring earns ${String(RULES.tide.perPct + RULES.tide.fullBonus)} Growth (${String(RULES.tide.perPct)} for the ring, ${String(RULES.tide.fullBonus)} bonus for closing it); a part ring earns its share of ${String(RULES.tide.perPct)}. Each task past a closed ring adds ${String(RULES.ring.overflowPts)} more, up to ${String(RULES.ring.overflowCap)} a day. Only ${String(RULES.ring.quickWins)} task added and finished the same day, and ${String(RULES.ring.perParent)} steps of one task, count toward the ring each day; the rest only count past it. Growth moves the Ecosystem along.`,
      );

export const tipLosePoints = (): { button: string; note: string } =>
  !ecosystemOn()
    ? none
    : tip(
        "losses",
        "What loses points",
        `Skipping a break costs ${String(RULES.breaks.skipCost)} Ecosystem growth (never below the current phase). A task you commit to a day and don’t finish leaves that day’s ring short, so it earns less, and a day that ends under ${pct(RULES.tide.lossBelow)} takes ${String(RULES.tide.lossPts)} Growth back. Overdue tasks cloud the water or air (${String(RULES.tide.cloudyAt)} is fully murky), and pushing one to a later day doesn’t clear it: each push still counts about a third. Open tasks ${String(RULES.tide.blightAfter)}+ days old bring blight, and blight of ${pct(RULES.tide.blightDrainAt)} or more drains Growth every day. One day can take at most ${String(RULES.tide.lossCap)}, never below the biome’s start, but it can cost a phase. Rings averaging under ${pct(RULES.bleach.below)} for ${String(RULES.bleach.days)} days bleach the scene. Murk, blight and bleaching fade as you clear tasks.`,
      );

export const tipGarden = (): { button: string; note: string } =>
  tip(
    "garden",
    "How plants grow",
    `Each habit has a floor (the least you must do) and a target (your goal), per week, or per day for daily habits. A plant grows one stage each week you reach the floor, and dies the first week you don’t; for a daily habit, one day under the floor kills it. A seed that hasn’t sprouted just waits. It takes ${String(RULES.garden.stages.length - 1)} floor weeks to bloom. A floor week scores ${String(RULES.garden.points.floor)} point toward a rarer next seed, a target week ${String(RULES.garden.points.target)}, above target ${String(RULES.garden.points.above)}. A missed floor also breaks the habit’s streak.`,
  );

export const tipEcosystem = (): { button: string; note: string } =>
  tip(
    "ecosystem",
    "What changes the Ecosystem",
    `Rings earn Growth, part rings too, and those carry the scene through ${String(RULES.tide.phases)} phases per biome; the last phase starts the next biome. Each day with tasks committed lays an egg (none while the scene is bleached): fill the ring and it hatches into a resident, end the day short and it is lost. Full rings in a row make the next egg more likely rare (up to ${pct(RULES.egg.rareMax)}), and so does finishing a task that waited ${String(RULES.egg.agedRare)}+ days; one that waited ${String(RULES.egg.agedExotic)}+ days makes it exotic. A hatchling is small until it has been fed ${String(RULES.egg.growDays)} days. Residents eat from your ring: a closed ring feeds them all, a day that ends short leaves them hungry, after ${String(RULES.resident.sulkAt)} hungry days in a row they sulk, and from the ${String(RULES.resident.leaveAt)}th the newest one moves on for good, one a day (with Hard mode on in the display menu, it dies and leaves a memorial). A biome holds ${String(RULES.resident.cap)}; a hatch past that leaves a trinket. From ${hourLabel(RULES.tide.warnAt)} the ring card counts the tasks left today and what an unfinished ring costs; from ${hourLabel(RULES.tide.lastChanceAt)} a red dot marks the last chance. Overdue and pushed tasks cloud the water or air; old ones bring blight and drain Growth. Lessons feed the creatures. Tap a resident to open its card: name it, see how it is doing, add a note.`,
  );
