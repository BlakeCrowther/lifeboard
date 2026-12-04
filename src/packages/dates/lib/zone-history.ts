/* Board time (checks/profile.zones): the time zones a board has lived in, oldest first. Each entry holds from the instant
   it took effect until the next one, so a past instant keeps the zone it was lived in. The board follows the device's
   zone: a device that moved to another zone appends it (from now), and switching back removes that entry again. */

export interface ZoneEntry {
  /** IANA zone name */
  tz: string;
  /** epoch ms when this zone took effect; the starting zone has 0 (it holds from the beginning) */
  from: number;
}

const isZoneEntry = (entry: unknown): entry is ZoneEntry =>
  !!entry &&
  typeof entry === "object" &&
  typeof (entry as ZoneEntry).tz === "string" &&
  !!(entry as ZoneEntry).tz.trim() &&
  Number.isFinite((entry as ZoneEntry).from);

/** The zone history in a checks/profile value: `zones`, else a lone `tz` as the starting zone, else none. */
export function zoneHistoryOf(profileValue: unknown): ZoneEntry[] {
  const value =
    profileValue && typeof profileValue === "object"
      ? (profileValue as { zones?: unknown; tz?: unknown })
      : {};
  const zones = Array.isArray(value.zones)
    ? value.zones
        .filter(isZoneEntry)
        .map((entry) => ({ tz: entry.tz.trim(), from: entry.from }))
    : [];
  if (zones.length) return zones.sort((a, b) => a.from - b.from);
  const tz = typeof value.tz === "string" ? value.tz.trim() : "";
  return tz ? [{ tz, from: 0 }] : [];
}

/** The zone in effect at an instant (epoch ms); an instant before the first entry takes the starting zone. Null with no history. */
export function zoneAt(
  zones: readonly ZoneEntry[],
  instant: number,
): string | null {
  let zone = zones[0]?.tz ?? null;
  for (const entry of zones) if (entry.from <= instant) zone = entry.tz;
  return zone;
}

/**
 * Board time on this device's visit: `zones` is the history once the board follows this device's zone, or null when it
 * stays as it is; `seen` is the device zone to remember for its next visit. The board moves only when the device's zone
 * differs from the board's and from the zone this device was in when it last looked (`seen`, null on a first visit), so a
 * device moves the board once per change of its own zone: two devices in different zones don't move it back and forth,
 * and a device that switched back ("Switch back") leaves it. With no history the device's zone becomes the starting zone.
 */
export function followDeviceZone(
  zones: readonly ZoneEntry[],
  deviceZone: string,
  now: number,
  seen: string | null = null,
): { zones: ZoneEntry[] | null; seen: string | null } {
  if (!deviceZone) return { zones: null, seen };
  if (!zones.length)
    return { zones: [{ tz: deviceZone, from: 0 }], seen: deviceZone };
  if (zoneAt(zones, now) === deviceZone || deviceZone === seen)
    return { zones: null, seen: deviceZone };
  return { zones: [...zones, { tz: deviceZone, from: now }], seen: deviceZone };
}

/** "Switch back": the history without its newest entry. The starting zone always stays. */
export const switchZoneBack = (zones: readonly ZoneEntry[]): ZoneEntry[] =>
  zones.length > 1 ? zones.slice(0, -1) : [...zones];

/** 'America/New_York' -> 'New York', 'America/Argentina/Buenos_Aires' -> 'Buenos Aires', 'UTC' -> 'UTC'. */
export const cityOfZone = (tz: string): string =>
  (tz.split("/").pop() ?? tz).replace(/_/g, " ");
