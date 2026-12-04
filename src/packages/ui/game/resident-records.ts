/* Stored residents, one per source (oneResidentPerSource): two pages open at a hatch (a phone and the break overlay's screens)
   can each record it, and the oldest record (smallest ULID) counts, carrying any name or note the other copies were given.
   Every reader of `residents` goes through here, so all of them agree. */
import type { StoredDoc } from "../../db/index.ts";
import { oneResidentPerSource } from "../../game/index.ts";
import { store } from "../shared/state.ts";

export const residentRecords = (): StoredDoc<"residents">[] =>
  oneResidentPerSource(store.all("residents"));
/** The newest name in a record's names; null while it has none. */
export const latestName = (
  names: StoredDoc<"residents">["names"],
): string | null => names?.[names.length - 1]?.name ?? null;
/** The record that counts for this id, or undefined (none, or a copy that doesn't count). */
export const residentRecord = (
  id: string,
): StoredDoc<"residents"> | undefined =>
  residentRecords().find((doc) => doc.id === id);
