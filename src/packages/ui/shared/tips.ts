/* Explanatory tips: a "how does this work" button with a short note under it. One board-wide switch
   (checks/ui_prefs.tips, default on); off renders nothing. Every number in a note comes from RULES, so tips follow
   the game. Notes are a few short lines, one fact each. Open notes are remembered in viewState.expanded so a re-render
   keeps them open. */
import { RULES } from "../../game/index.ts";
import { escapeHtml } from "./format.ts";
import { icon } from "./icons.ts";
import { breakSkipCost, ecosystemOn, tipsOn } from "./prefs.ts";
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

/** The info button and its note (HTML), as one string each so a view can put the button in a row and the note below it. Both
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
    note: `<div class="tip-n" id="${key(id)}"${open ? "" : " hidden"}>${note}</div>`,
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
/** The break line, left out when skipping costs nothing. */
const skipLine = (cost: number): string[] =>
  cost > 0
    ? [`Skipping a break costs ${String(cost)} Growth, but never a phase.`]
    : [];
/** A note as short lines, one fact each. */
const lines = (...l: string[]): string =>
  `<ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul>`;

/* Points tips talk about Growth and the Ecosystem, so they show only while it is on. */
const none = { button: "", note: "" };

export const tipEarnPoints = (): { button: string; note: string } =>
  !ecosystemOn()
    ? none
    : tip(
        "points",
        "What earns points",
        lines(
          `Your ring closes at your pace: about how many tasks you finish on a usual day (${String(RULES.ring.paceMin)} to ${String(RULES.ring.paceMax)}, from the last ${String(RULES.ring.paceDays)} days). Commit fewer and it closes at that.`,
          `A closed ring earns ${String(RULES.tide.perPct + RULES.tide.fullBonus)} Growth. A part ring earns its share of ${String(RULES.tide.perPct)}.`,
          `Each task past a closed ring adds ${String(RULES.ring.overflowPts)}, up to ${String(RULES.ring.overflowCap)} a day.`,
          `Anything on today below the pace line is bonus. It never counts against you.`,
          `Each day only ${String(RULES.ring.quickWins)} task added and done that same day, and ${String(RULES.ring.perParent)} steps of one task, count toward the ring. The rest count once it’s full.`,
        ),
      );

export const tipLosePoints = (): { button: string; note: string } =>
  !ecosystemOn()
    ? none
    : tip(
        "losses",
        "What loses points",
        lines(
          `A day that ends under ${pct(RULES.tide.lossBelow)} of its ring takes ${String(RULES.tide.lossPts)} Growth back.`,
          `Tasks left open ${String(RULES.tide.blightAfter)}+ days bring blight. Blight at ${pct(RULES.tide.blightDrainAt)} or more drains Growth every day.`,
          `Low rings and blight take at most ${String(RULES.tide.lossCap)} a day, never below the biome’s start, though that can cost a phase.`,
          ...skipLine(breakSkipCost() ?? RULES.breaks.skipCost),
          `Overdue tasks cloud the scene. Each push to a later day still adds about a third as much. Clearing tasks clears it, and the blight.`,
          `When your rings average under ${pct(RULES.bleach.below)} over ${String(RULES.bleach.days)} days, the scene bleaches. Rings averaging ${pct(RULES.bleach.recoverAt)} for ${String(RULES.bleach.recoverDays)} days bring the colour back.`,
        ),
      );

export const tipGarden = (): { button: string; note: string } =>
  tip(
    "garden",
    "How plants grow",
    lines(
      `Each habit has a floor (the least you’ll do) and a target (your goal), per week, or per day for a daily habit.`,
      `Reach the floor and the plant grows a stage. ${String(RULES.garden.stages.length - 1)} floor weeks and it blooms.`,
      `Miss the floor and the plant dies and the streak breaks. For a daily habit, one day under is enough. A seed that hasn’t sprouted just waits.`,
      `Each week adds to a rarer next seed: ${String(RULES.garden.points.floor)} for the floor, ${String(RULES.garden.points.target)} for the target, ${String(RULES.garden.points.above)} above it.`,
    ),
  );

export const tipEcosystem = (): { button: string; note: string } =>
  tip(
    "ecosystem",
    "What changes the Ecosystem",
    lines(
      `Growth from your rings moves the scene through ${String(RULES.tide.phases)} phases, then on to the next biome.`,
      `Each day you commit tasks lays an egg, unless the scene is bleached. Close the ring and it hatches; end the day short and it’s lost.`,
      `Full rings in a row raise the chance of a rare egg, up to ${pct(RULES.egg.rareMax)}. Finishing a task that waited ${String(RULES.egg.agedRare)}+ days adds ${pct(RULES.egg.agedBonus)} to the next one; one that waited ${String(RULES.egg.agedExotic)}+ days makes it exotic (at most ${String(RULES.egg.exoticPerBiome)} per biome).`,
      `A closed ring feeds every resident. After ${String(RULES.resident.sulkAt)} hungry days in a row they sulk; from day ${String(RULES.resident.leaveAt)} the newest leaves, one a day (with Hard mode on, it dies).`,
      `A hatchling stays small until it’s been fed ${String(RULES.egg.growDays)} days. A biome holds ${String(RULES.resident.cap)}; a hatch past that leaves a trinket.`,
      `From ${hourLabel(RULES.tide.warnAt)} the ring card says what’s left today; from ${hourLabel(RULES.tide.lastChanceAt)} a red dot marks the last chance.`,
      `Lessons are food too: once you’ve started them, ${String(RULES.lessons.hideAfter)} days without one and creatures hide.`,
      `Tap a resident to name it or add a note.`,
    ),
  );
