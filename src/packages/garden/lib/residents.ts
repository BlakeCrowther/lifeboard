/* Residents in Grow → Collection and the resident card (SPEC.md Residents): what each biome held, and one resident's card
   with its name (and the one before it), stats, mood and the owner's note. Everything but the name and note is derived. */
import type { GameState } from "../../game/derive.ts";
import type { Rarity, ResidentFate, ResidentStatus } from "../../game/index.ts";
import {
  RARITY_LABELS,
  capitalize,
  escapeHtml,
  formatShortDate,
} from "./labels.ts";
import { biomeById, modelName } from "./roster.ts";

const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? "" : "s"}`;
const rarityOf = (resident: ResidentFate): Rarity =>
  resident.rarity ?? resident.pending?.rarity ?? "common";
const speciesOf = (resident: ResidentFate): string =>
  resident.species ? modelName(resident.species) : "Hatchling";

/** Its name now (else its species), and the name it had before. */
function titleOf(resident: ResidentFate): {
  name: string;
  was: string | null;
  named: boolean;
} {
  return {
    name: resident.name ?? speciesOf(resident),
    was: resident.was,
    named: !!resident.name,
  };
}

const STATUS_TEXT: Readonly<
  Record<ResidentStatus, (resident: ResidentFate) => string>
> = {
  living: () => "Living here",
  movedOn: (resident) => `Moved on ${formatShortDate(resident.left)}`,
  died: (resident) => `Died ${formatShortDate(resident.left)}`,
  livedHere: () => "Lived here",
};
const statusText = (resident: ResidentFate): string =>
  STATUS_TEXT[resident.status](resident);
/* gone from the scene: greyed in the lists */
const isGone = (resident: ResidentFate): boolean =>
  resident.status === "movedOn" || resident.status === "died";

/* the memorial a resident that died leaves, per biome medium: an empty shell under water, a fallen feather in the air, small
   bones on land (the Ecosystem draws the same in 3D) */
const MEMORIAL_PATHS: Readonly<Record<string, { name: string; svg: string }>> =
  {
    water: {
      name: "an empty shell",
      svg: '<path d="M8 14 2.2 7.2C3.6 3.3 12.4 3.3 13.8 7.2Z" fill="currentColor" opacity=".35"/><path d="M8 14 2.2 7.2C3.6 3.3 12.4 3.3 13.8 7.2ZM8 14 5 4.6M8 14V3.9M8 14l3-9.4M8 14 3.2 5.6M8 14l4.8-8.4" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/><path d="M6.4 14h3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    },
    air: {
      name: "a fallen feather",
      svg: '<path d="M3.5 13.5C4 8 8 3.6 13.6 2.4 12.6 8.4 8.6 12.6 3.5 13.5Z" fill="currentColor" opacity=".35"/><path d="M3.5 13.5C4 8 8 3.6 13.6 2.4 12.6 8.4 8.6 12.6 3.5 13.5ZM2 15 12.4 3.6M6 10.2 4.6 8.4M8.4 7.6 7.4 5.6M7.6 11 9.6 11.6" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>',
    },
    land: {
      name: "small bones",
      svg: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><g fill="currentColor"><circle cx="3.2" cy="4.4" r="1.3"/><circle cx="4.4" cy="3.2" r="1.3"/><circle cx="12.8" cy="11.6" r="1.3"/><circle cx="11.6" cy="12.8" r="1.3"/><circle cx="12.8" cy="4.4" r="1.3"/><circle cx="11.6" cy="3.2" r="1.3"/><circle cx="3.2" cy="11.6" r="1.3"/><circle cx="4.4" cy="12.8" r="1.3"/></g>',
    },
  };
const memorialOf = (
  medium: string | undefined,
): { name: string; svg: string } =>
  MEMORIAL_PATHS[medium ?? "water"] ??
  MEMORIAL_PATHS["water"] ?? { name: "a memorial", svg: "" };
/** The memorial icon for a biome's medium, with its words for screen readers. */
const memorialIcon = (medium: string | undefined, size: number): string => {
  const memorial = memorialOf(medium);
  return `<svg class="rc-mem" viewBox="0 0 16 16" width="${String(size)}" height="${String(size)}" role="img" aria-label="Memorial: ${memorial.name}">${memorial.svg}</svg>`;
};

const rarityChip = (rarity: Rarity): string =>
  `<span class="chip${rarity === "common" ? "" : ` r-${rarity}`}">${RARITY_LABELS[rarity]}</span>`;

/** One biome's residents for the Collection, oldest first; moved-on and dead ones greyed, a dead one with its memorial icon.
    A hatch not stored yet can't be opened. */
export function residentListHTML(residents: readonly ResidentFate[]): string {
  if (!residents.length)
    return '<p class="dio-l">None yet. A full ring hatches the day\'s egg into one.</p>';
  const items = residents.map((resident) => {
    const title = titleOf(resident);
    const inner =
      `<span class="rc-n">${escapeHtml(title.name)}${title.was ? ` <span class="rc-was">(was ${escapeHtml(title.was)})</span>` : ""}</span>` +
      `<span class="rc-s">${title.named ? `${escapeHtml(speciesOf(resident))} ` : ""}${rarityChip(rarityOf(resident))}</span>` +
      `<span class="rc-d">Arrived ${formatShortDate(resident.arrived)} · ${plural(resident.daysWithYou, "day")} with you</span>` +
      `<span class="rc-x">${resident.status === "died" ? memorialIcon(biomeById(resident.biome).medium, 14) : ""}${resident.pending ? "Settling in" : escapeHtml(statusText(resident))}</span>`;
    const gone = isGone(resident) ? " gone" : "";
    return resident.pending
      ? `<li><div class="rc-t${gone}">${inner}</div></li>`
      : `<li><button type="button" class="rc-t${gone}" data-act="resident" data-id="${escapeHtml(resident.id)}" aria-label="${escapeHtml(`${title.name}${title.named ? `, ${speciesOf(resident)}` : ""}: ${statusText(resident)}. Open its card.`)}">${inner}</button></li>`;
  });
  return `<ul class="rc-list">${items.join("")}</ul>`;
}

/** Why a living resident looks the way it does: hunger first, then the other two moods (SPEC.md Residents, Lessons). */
function moodLines(game: GameState, resident: ResidentFate): string[] {
  const { hunger, mood, atRisk, fedAt } = game.residents;
  const lines = [
    mood === "fed"
      ? "Fed: no hungry days"
      : mood === "hungry"
        ? `Hungry: ${plural(hunger, "day")} without a fed ring`
        : `Sulking: ${String(hunger)} hungry days in a row`,
  ];
  if (atRisk.leaves === resident.id)
    lines.push(
      `${atRisk.dies ? "Dies" : "Moves on"} tonight unless today's ring reaches ${String(Math.round(fedAt * 100))}%`,
    );
  if (resident.juvenile)
    lines.push(
      `Juvenile: grows up after ${plural(resident.growsIn, "more fed day")}`,
    );
  if (game.breaks.sad) lines.push("Slower today: a break was skipped");
  if (game.lessons.hide)
    lines.push(
      `Hiding by its shelter: no lesson for ${plural(game.lessons.daysSince ?? 0, "day")}`,
    );
  return lines;
}

const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/** The resident card: a dialog with its name (editable; saving keeps the old name in its history), stats, mood and note. */
export function residentCardHTML(
  game: GameState,
  id: string,
  note: string | null | undefined,
  animate = false,
): string {
  const resident = game.residents.list.find(
    (entry) => entry.id === id && !entry.pending,
  );
  if (!resident) return "";
  const title = titleOf(resident);
  const species = speciesOf(resident);
  const biome = biomeById(resident.biome);
  const living = resident.status === "living";
  const stats: [string, string][] = [
    ["Arrived", formatShortDate(resident.arrived)],
    ["Days with you", String(resident.daysWithYou)],
    ["Sulked", resident.sulks ? plural(resident.sulks, "time") : "Never"],
  ];
  const mood = living ? moodLines(game, resident) : [];
  const memorial =
    resident.status === "died"
      ? `<p class="dio-l rc-memline">${memorialIcon(biome.medium, 18)}<span>It went hungry too long and died. ${escapeHtml(capitalize(memorialOf(biome.medium).name))} marks the spot in the ${escapeHtml(biome.name)}.</span></p>`
      : "";
  return `<div class="kmodal rcard${animate ? " in" : ""}" role="dialog" aria-modal="true" aria-labelledby="rc-h"><button class="km-bg" data-act="resident-close" aria-label="Close" tabindex="-1"></button>
      <article class="km-card"><button class="km-x" data-act="resident-close" aria-label="Close">${CLOSE_ICON}</button>
      <div class="dio-info"><p class="dio-k">Resident · ${escapeHtml(biome.name)}</p>
      <h2 class="dio-h" id="rc-h">${escapeHtml(title.name)}${title.was ? ` <span class="rc-was">(was ${escapeHtml(title.was)})</span>` : ""}</h2>
      <p class="gal-c">${title.named ? `<span class="chip">${escapeHtml(species)}</span>` : ""}${rarityChip(rarityOf(resident))}<span class="chip${isGone(resident) ? " gwarn" : living ? " gok" : ""}">${escapeHtml(statusText(resident))}</span></p>
      <dl class="dio-st">${stats.map(([term, value]) => `<div><dt>${term}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>${memorial}
      ${mood.length ? `<p class="dio-l"><b>Mood</b></p><ul class="rc-mood">${mood.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>` : ""}
      <form class="rc-f" data-form="resident" data-id="${escapeHtml(resident.id)}"><label class="fld"><span>Name</span><input name="name" maxlength="40" value="${escapeHtml(title.named ? title.name : "")}" placeholder="${escapeHtml(species)}" autocomplete="off" enterkeyhint="done"></label>
      <label class="fld"><span>Note</span><textarea name="note" rows="2" maxlength="600" placeholder="Add a note…">${escapeHtml(note ?? "")}</textarea></label>
      <div class="rc-fb"><button class="btn primary" type="submit">Save</button><button class="btn ghost" type="button" data-act="resident-close">Cancel</button></div></form></div></article></div>`;
}
