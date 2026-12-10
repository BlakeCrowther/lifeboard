/* The dusk warning (SPEC.md Dusk warning): late in the day, today's ring isn't full yet. Amber from tide.warnAt, red
   from tide.lastChanceAt (the board's local hour), and what closing today as it stands would do to the residents. */
import { ringTarget, type RingCount } from "../../tasks/index.ts";
import { RULES } from "./rules.ts";

export interface DuskWarning {
  level: "amber" | "red";
  /** tasks still to finish today to close the ring */
  left: number;
  /** tasks still to finish today to feed the residents (ring at resident.fedAt); 0 when they are fed or there are none */
  toFeed: number;
  /** the hunger today leaves if it ends as it stands */
  hunger: number;
  /** the resident (id) that leaves tonight if today ends as it stands */
  leaves: string | null;
  /** that resident dies rather than moves on (hard mode) */
  dies: boolean;
  /** the residents sulk tomorrow if today ends as it stands: they start, or (already sulking) they go on; null when they don't */
  sulk: "starts" | "goesOn" | null;
}

/** Tasks still to finish today to feed the residents (ring at resident.fedAt); 0 when today already feeds them. */
export const tasksToFeed = (ring: RingCount, hungerTonight: number): number =>
  hungerTonight > 0
    ? Math.max(
        1,
        Math.ceil(RULES.resident.fedAt * ringTarget(ring) - ring.done),
      )
    : 0;

/** Whether ending today with this hunger has the residents sulk tomorrow: they start, or (already sulking) they go on.
    `hungerNow`: hungry days in a row before today; a day with nothing committed leaves it as it is. */
export const sulkTonight = (
  hungerNow: number,
  hungerTonight: number,
): DuskWarning["sulk"] =>
  hungerTonight < RULES.resident.sulkAt
    ? null
    : hungerNow >= RULES.resident.sulkAt
      ? "goesOn"
      : "starts";

/** Null before tide.warnAt, or when today has nothing committed or its ring is full. `atRisk` is residentFates' (residents.ts):
    its hunger is above 0 only while today's ring is under resident.fedAt, and then counts today as a hungry day. */
export function duskWarning(
  hour: number,
  ring: RingCount | null | undefined,
  atRisk: { hunger: number; leaves: string | null; dies?: boolean },
): DuskWarning | null {
  if (!ring || ring.committed <= 0 || ring.done >= ringTarget(ring))
    return null;
  const level =
    hour >= RULES.tide.lastChanceAt
      ? "red"
      : hour >= RULES.tide.warnAt
        ? "amber"
        : null;
  if (!level) return null;
  return {
    level,
    left: ringTarget(ring) - ring.done,
    toFeed: tasksToFeed(ring, atRisk.hunger),
    hunger: atRisk.hunger,
    leaves: atRisk.leaves,
    dies: !!atRisk.leaves && !!atRisk.dies,
    sulk: sulkTonight(atRisk.hunger - 1, atRisk.hunger),
  };
}
