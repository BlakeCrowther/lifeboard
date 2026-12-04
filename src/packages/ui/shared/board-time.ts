/* Board time (SPEC.md Board time): the board follows this device's time zone. When the device is in a zone the board
   isn't on, and wasn't in it the last time it looked (remembered on the device, localStorage, never the db), the board
   appends that zone to checks/profile.zones (from now) and says so, with a way back. "Switch back" removes that entry;
   this device then leaves the board alone until its own zone changes again, as it does after another device moves it.
   checks/profile.tz keeps the current zone for readers that know only one (skills, the demo seed). A demo board stays on
   its seed's zone, so its viewers don't move it for each other. */
import {
  cityOfZone,
  deviceTimeZone,
  followDeviceZone,
  switchZoneBack,
  zoneHistoryOf,
  type ZoneEntry,
} from "../../dates/clock.ts";
import { escapeHtml, objectOf } from "./format.ts";
import { icon } from "./icons.ts";
import { render } from "./redraw.ts";
import { store } from "./state.ts";

const SEEN_KEY = "lb-device-zone";
/** this device's zone the last time it looked at the board; kept in the page too, for when storage is blocked */
let seenHere: string | null = null;
function seenZone(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY) ?? seenHere;
  } catch {
    return seenHere;
  }
}
function rememberSeen(zone: string | null): void {
  seenHere = zone;
  try {
    if (zone) localStorage.setItem(SEEN_KEY, zone);
  } catch {
    /* private window: this page still remembers */
  }
}

/** the zone this page just moved the board to, while its notice is showing */
let notice: string | null = null;
/** the last history this page wrote, so a refused write isn't retried on every render */
let lastWrite = "";

const profileValue = (): Record<string, unknown> =>
  objectOf(store.get("checks", "profile")?.value) ?? {};
function writeZones(zones: ZoneEntry[]): Promise<unknown> {
  const value = {
    ...profileValue(),
    zones,
    tz: zones[zones.length - 1]?.tz ?? null,
  };
  const body = { value, updated_at: Date.now() };
  return store.get("checks", "profile")
    ? store.patch("checks", "profile", body)
    : store.create("checks", body, undefined, "profile");
}

/** Moves the board to this device's zone when this device moved to it (followDeviceZone). Runs once the store is ready, on
    each render; not from a saved copy of the profile, whose zones may be older than the db's. */
export function followDevice(): void {
  if (
    store.state.status !== "ready" ||
    !store.ready ||
    store.confirmedSince() == null ||
    profileValue()["demo"] === true
  )
    return;
  const zones = zoneHistoryOf(profileValue()),
    device = deviceTimeZone(),
    now = Date.now();
  const { zones: next, seen } = followDeviceZone(
    zones,
    device,
    now,
    seenZone(),
  );
  if (seen !== seenZone()) rememberSeen(seen);
  const key = JSON.stringify(zones) + device;
  if (!next || key === lastWrite) return;
  lastWrite = key;
  /* a board's first zone is its starting zone: nothing changed, so nothing to say */
  if (zones.length) notice = device;
  writeZones(next).catch((e: unknown) => {
    console.warn("[board time]", e);
  });
}

/** "Switch back": drops the zone this page moved the board to; this device won't move it there again until its zone changes. */
export function switchBoardTimeBack(): void {
  const zones = zoneHistoryOf(profileValue()),
    moved = notice;
  /* cleared before the write, whose store change freezes the closed days in the zone switched back to */
  notice = null;
  if (moved && zones[zones.length - 1]?.tz === moved) {
    writeZones(switchZoneBack(zones)).catch((e: unknown) => {
      console.warn("[board time]", e);
    });
  }
  render();
}
export function dismissBoardTimeNotice(): void {
  notice = null;
  render();
}

/**
 * True while this page's move is still undecided (its notice is showing). Freezing waits for it: a zone ahead of the
 * board's would close a day that "Switch back" reopens, and a frozen day is never rewritten.
 */
export const boardTimeUndecided = (): boolean => notice !== null;

/** The notice after the board moved to this device's zone ('' otherwise). */
export function boardTimeNotice(): string {
  if (!notice) return "";
  return `<div class="tznote" role="status">${icon("clock", 18)}<span>Board time is now <b>${escapeHtml(cityOfZone(notice))}</b>. Switch back?</span><button class="btn sm" data-act="zone-back">Switch back</button><button class="tzx" data-act="zone-ok" aria-label="Keep ${escapeHtml(cityOfZone(notice))} time">${icon("x", 16)}</button></div>`;
}
