/* Residents in Grow → Collection and the resident card (SPEC.md Residents): what each biome held, and one resident's card
   with its name (and the one before it), stats, mood and the owner's note. Everything but the name and note is derived. */
import type { GameState } from '../../game/derive.ts';
import type { Rarity, ResidentFate } from '../../game/index.ts';
import { RARITY_LABELS, capitalize, escapeHtml, formatShortDate } from './labels.ts';
import { biomeById, modelName } from './roster.ts';

const plural = (count: number, word: string): string => `${String(count)} ${word}${count === 1 ? '' : 's'}`;
const rarityOf = (resident: ResidentFate): Rarity => resident.rarity ?? resident.pending?.rarity ?? 'common';
const speciesOf = (resident: ResidentFate): string => (resident.species ? modelName(resident.species) : 'Hatchling');

/** Its name now (else its species), and the name it had before. */
function titleOf(resident: ResidentFate): { name: string; was: string | null; named: boolean } {
  return { name: resident.name ?? speciesOf(resident), was: resident.was, named: !!resident.name };
}

/* statuses this board knows; one it doesn't (from a newer board) shows as its own word */
const STATUS_TEXT: Readonly<Partial<Record<string, (resident: ResidentFate) => string>>> = {
  living: () => 'Living here',
  movedOn: (resident) => `Moved on ${formatShortDate(resident.left)}`,
  livedHere: () => 'Lived here',
};
const statusText = (resident: ResidentFate): string => STATUS_TEXT[resident.status]?.(resident) ?? capitalize(resident.status.replace(/([A-Z])/g, ' $1').toLowerCase());

const rarityChip = (rarity: Rarity): string => `<span class="chip${rarity === 'common' ? '' : ` r-${rarity}`}">${RARITY_LABELS[rarity]}</span>`;

/** One biome's residents for the Collection, oldest first; moved-on ones greyed. A hatch not stored yet can't be opened. */
export function residentListHTML(residents: readonly ResidentFate[]): string {
  if (!residents.length) return '<p class="dio-l">None yet. A full ring hatches the day\'s egg into one.</p>';
  const items = residents.map((resident) => {
    const title = titleOf(resident);
    const inner = `<span class="rc-n">${escapeHtml(title.name)}${title.was ? ` <span class="rc-was">(was ${escapeHtml(title.was)})</span>` : ''}</span>`
      + `<span class="rc-s">${title.named ? `${escapeHtml(speciesOf(resident))} ` : ''}${rarityChip(rarityOf(resident))}</span>`
      + `<span class="rc-d">Arrived ${formatShortDate(resident.arrived)} · ${plural(resident.daysWithYou, 'day')} with you</span>`
      + `<span class="rc-x">${resident.pending ? 'Settling in' : escapeHtml(statusText(resident))}</span>`;
    const gone = resident.status === 'movedOn' ? ' gone' : '';
    return resident.pending
      ? `<li><div class="rc-t${gone}">${inner}</div></li>`
      : `<li><button type="button" class="rc-t${gone}" data-act="resident" data-id="${escapeHtml(resident.id)}" aria-label="${escapeHtml(`${title.name}${title.named ? `, ${speciesOf(resident)}` : ''}: ${statusText(resident)}. Open its card.`)}">${inner}</button></li>`;
  });
  return `<ul class="rc-list">${items.join('')}</ul>`;
}

/** Why a living resident looks the way it does: hunger first, then the other two moods (SPEC.md Residents, Lessons). */
function moodLines(game: GameState, resident: ResidentFate): string[] {
  const { hunger, mood, atRisk, fedAt } = game.residents;
  const lines = [
    mood === 'fed' ? 'Fed: no hungry days' : mood === 'hungry' ? `Hungry: ${plural(hunger, 'day')} without a fed ring` : `Sulking: ${String(hunger)} hungry days in a row`,
  ];
  if (atRisk.leaves === resident.id) lines.push(`Moves on tonight unless today's ring reaches ${String(Math.round(fedAt * 100))}%`);
  if (resident.juvenile) lines.push(`Juvenile: grows up after ${plural(resident.growsIn, 'more fed day')}`);
  if (game.breaks.sad) lines.push('Slower today: a break was skipped');
  if (game.lessons.hide) lines.push(`Hiding by its shelter: no lesson for ${plural(game.lessons.daysSince ?? 0, 'day')}`);
  return lines;
}

const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/** The resident card: a dialog with its name (editable; saving keeps the old name in its history), stats, mood and note. */
export function residentCardHTML(game: GameState, id: string, note: string | null | undefined, animate = false): string {
  const resident = game.residents.list.find((entry) => entry.id === id && !entry.pending);
  if (!resident) return '';
  const title = titleOf(resident);
  const species = speciesOf(resident);
  const living = resident.status === 'living';
  const stats: [string, string][] = [
    ['Arrived', formatShortDate(resident.arrived)],
    ['Days with you', String(resident.daysWithYou)],
    ['Sulked', resident.sulks ? plural(resident.sulks, 'time') : 'Never'],
  ];
  const mood = living ? moodLines(game, resident) : [];
  return `<div class="kmodal rcard${animate ? ' in' : ''}" role="dialog" aria-modal="true" aria-labelledby="rc-h"><button class="km-bg" data-act="resident-close" aria-label="Close" tabindex="-1"></button>
      <article class="km-card"><button class="km-x" data-act="resident-close" aria-label="Close">${CLOSE_ICON}</button>
      <div class="dio-info"><p class="dio-k">Resident · ${escapeHtml(biomeById(resident.biome).name)}</p>
      <h2 class="dio-h" id="rc-h">${escapeHtml(title.name)}${title.was ? ` <span class="rc-was">(was ${escapeHtml(title.was)})</span>` : ''}</h2>
      <p class="gal-c">${title.named ? `<span class="chip">${escapeHtml(species)}</span>` : ''}${rarityChip(rarityOf(resident))}<span class="chip${resident.status === 'movedOn' ? ' gwarn' : living ? ' gok' : ''}">${escapeHtml(statusText(resident))}</span></p>
      <dl class="dio-st">${stats.map(([term, value]) => `<div><dt>${term}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
      ${mood.length ? `<p class="dio-l"><b>Mood</b></p><ul class="rc-mood">${mood.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` : ''}
      <form class="rc-f" data-form="resident" data-id="${escapeHtml(resident.id)}"><label class="fld"><span>Name</span><input name="name" maxlength="40" value="${escapeHtml(title.named ? title.name : '')}" placeholder="${escapeHtml(species)}" autocomplete="off" enterkeyhint="done"></label>
      <label class="fld"><span>Note</span><textarea name="note" rows="2" maxlength="600" placeholder="Add a note…">${escapeHtml(note ?? '')}</textarea></label>
      <div class="rc-fb"><button class="btn primary" type="submit">Save</button><button class="btn ghost" type="button" data-act="resident-close">Cancel</button></div></form></div></article></div>`;
}
