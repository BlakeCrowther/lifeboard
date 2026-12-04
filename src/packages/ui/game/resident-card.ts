/* The resident card (SPEC.md Residents): opened by tapping a resident in the Ecosystem or its entry in Grow → Collection.
   Saving a new name appends it to residents.names (the old one stays in the history); the note is residents.note. */
import type { StoredDoc } from "../../db/index.ts";
import type { GameState } from "../../game/derive.ts";
import { render } from "../shared/redraw.ts";
import { store, viewState } from "../shared/state.ts";
import { runWrite } from "../shared/writes.ts";
import { loadedEcosystem, loadedGarden } from "./game-modules.ts";
import { latestName, residentRecord } from "./resident-records.ts";

/* where focus goes back to when the card closes */
let opener: HTMLElement | null = null;

const card = (): HTMLElement | null => document.querySelector(".rcard");

export function openResidentCard(id: string): void {
  if (!residentRecord(id)) return;
  opener =
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
      ? document.activeElement
      : null;
  viewState.residentCard = id;
  viewState.animateResidentCard = true;
  render();
  viewState.animateResidentCard = false;
  card()?.querySelector<HTMLElement>(".km-x")?.focus({ preventScroll: true });
}

export function closeResidentCard(): void {
  const id = viewState.residentCard;
  if (!id) return;
  viewState.residentCard = null;
  render();
  /* the opener, else this resident's entry in the Collection, else its name label in the scene */
  const back =
    (opener?.isConnected ? opener : null) ??
    document.querySelector<HTMLElement>(
      `[data-act="resident"][data-id="${CSS.escape(id)}"]`,
    ) ??
    document.querySelector<HTMLElement>(
      `.hab-tag[data-resident="${CSS.escape(id)}"]`,
    );
  opener = null;
  back?.focus({ preventScroll: true });
}

/** The open card's HTML, or '' with none open. */
export function residentCardView(game: GameState | null): string {
  const id = viewState.residentCard,
    garden = loadedGarden();
  if (!id || !game || !garden) return "";
  return garden.residentCardHTML(
    game,
    id,
    residentRecord(id)?.note,
    viewState.animateResidentCard,
  );
}

/** Saves the card. A new non-empty name is appended to the history (an empty one keeps the current name); an empty note clears it.
    The name goes on top of the record as the db holds it, so a name given on another device stays in the history. */
export function saveResident(id: string, name: string, note: string): void {
  const doc = residentRecord(id);
  if (!doc) {
    closeResidentCard();
    return;
  }
  const renamed = !!name && name !== latestName(doc.names);
  const nextNote = note || null;
  const noteChanged = nextNote !== (doc.note ?? null);
  closeResidentCard();
  if (!renamed && !noteChanged) return;
  const at = Date.now();
  void runWrite(
    (rec) =>
      store.rewrite(
        "residents",
        id,
        (current) => {
          const record = (current ?? {}) as Partial<StoredDoc<"residents">>;
          const names = record.names ?? [];
          return {
            ...record,
            ...(renamed && latestName(names) !== name
              ? { names: [...names, { name, at }] }
              : {}),
            ...(noteChanged ? { note: nextNote } : {}),
          };
        },
        rec,
      ),
    renamed ? `Named ${name}` : "Note saved",
  );
  if (renamed) loadedEcosystem()?.flashName(id);
}

/** Keys while the card is open: Escape closes it (only it: the scene's full screen and the Collection stay), Tab stays inside. True when handled. */
export function residentCardKey(e: KeyboardEvent): boolean {
  const open = card();
  if (!viewState.residentCard || !open) return false;
  if (e.key === "Escape") {
    e.stopImmediatePropagation();
    closeResidentCard();
    return true;
  }
  if (e.key !== "Tab") return false;
  const focusable = [
    ...open.querySelectorAll<HTMLElement>(
      'button:not([tabindex="-1"]), input, textarea',
    ),
  ].filter((el) => el.offsetParent !== null);
  const first = focusable[0],
    last = focusable[focusable.length - 1];
  if (!first || !last) return false;
  const inside = open.contains(document.activeElement);
  if (e.shiftKey && (document.activeElement === first || !inside)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
    e.preventDefault();
    first.focus();
  }
  return true;
}
