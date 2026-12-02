/* Board time (SPEC.md Board time): the board follows this device's time zone. When the device is in a zone the board
   isn't on, the board appends it to checks/profile.zones (from now) and says so, with a way back. "Switch back" removes
   that entry, and this device remembers it declined that zone (localStorage, never the db) until its zone changes again.
   checks/profile.tz keeps the current zone for readers that know only one (skills, the demo seed). A demo board stays on
   its seed's zone, so its viewers don't move it for each other. */
import { cityOfZone, deviceTimeZone, followDeviceZone, switchZoneBack, zoneAt, zoneHistoryOf, type ZoneEntry } from '../../dates/clock.ts';
import { escapeHtml } from './format.ts';
import { icon } from './icons.ts';
import { render } from './redraw.ts';
import { store } from './state.ts';

const DECLINED_KEY = 'lb-zone-declined';
function declinedZone(): string | null {
  try { return localStorage.getItem(DECLINED_KEY); } catch { return null; }
}
function rememberDeclined(zone: string | null): void {
  try { if (zone) localStorage.setItem(DECLINED_KEY, zone); else localStorage.removeItem(DECLINED_KEY); } catch { /* private window: it asks again next time */ }
}

/** the zone this page just moved the board to, while its notice is showing */
let notice: string | null = null;
/** the last history this page wrote, so a refused write isn't retried on every render */
let lastWrite = '';

const profileValue = (): Record<string, unknown> => {
  const value = store.get('checks', 'profile')?.value;
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
};
function writeZones(zones: ZoneEntry[]): Promise<unknown> {
  const value = { ...profileValue(), zones, tz: zones[zones.length - 1]?.tz ?? null };
  const body = { value, updated_at: Date.now() };
  return store.get('checks', 'profile') ? store.patch('checks', 'profile', body) : store.create('checks', body, undefined, 'profile');
}

/** Moves the board to this device's zone when it differs and wasn't declined here. Runs once the store is ready, on each render. */
export function followDevice(): void {
  if (store.state.status !== 'ready' || !store.ready || profileValue()['demo'] === true) return;
  const zones = zoneHistoryOf(profileValue()), device = deviceTimeZone(), now = Date.now();
  if (zoneAt(zones, now) === device && declinedZone()) rememberDeclined(null);
  const next = followDeviceZone(zones, device, now, declinedZone());
  const key = JSON.stringify(zones) + device;
  if (!next || key === lastWrite) return;
  lastWrite = key;
  /* a board's first zone is its starting zone: nothing changed, so nothing to say */
  if (zones.length) notice = device;
  writeZones(next).catch((e: unknown) => { console.warn('[board time]', e); });
}

/** "Switch back": drops the zone this page moved the board to; this device won't move it there again until its zone changes. */
export function switchBoardTimeBack(): void {
  const zones = zoneHistoryOf(profileValue());
  if (notice && zones[zones.length - 1]?.tz === notice) {
    rememberDeclined(notice);
    writeZones(switchZoneBack(zones)).catch((e: unknown) => { console.warn('[board time]', e); });
  }
  notice = null;
  render();
}
export function dismissBoardTimeNotice(): void {
  notice = null;
  render();
}

/** The notice after the board moved to this device's zone ('' otherwise). */
export function boardTimeNotice(): string {
  if (!notice) return '';
  return `<div class="tznote" role="status">${icon('clock', 18)}<span>Board time is now <b>${escapeHtml(cityOfZone(notice))}</b>. Switch back?</span><button class="btn sm" data-act="zone-back">Switch back</button><button class="tzx" data-act="zone-ok" aria-label="Keep ${escapeHtml(cityOfZone(notice))} time">${icon('x', 16)}</button></div>`;
}
