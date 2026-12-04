/* The board's day boundary: which calendar date and clock time an instant falls on. An instant is read in the zone the
   board was in at that instant (setZoneHistory, from checks/profile.zones), so past days keep the zone they were lived
   in; with no history, the browser's zone. */
import { padTwo, type DateString } from "./calendar-dates.ts";
import { zoneAt, type ZoneEntry } from "./zone-history.ts";

const FALLBACK_TIME_ZONE = "America/Los_Angeles";

interface ZoneFormatters {
  zone: string;
  date: Intl.DateTimeFormat;
  time: Intl.DateTimeFormat;
  hourMinute: Intl.DateTimeFormat;
}

const cache = new Map<string, ZoneFormatters | null>();
function formattersFor(zone: string): ZoneFormatters | null {
  if (cache.has(zone)) return cache.get(zone) ?? null;
  let made: ZoneFormatters | null = null;
  try {
    made = {
      zone,
      date: new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
      time: new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        hour: "numeric",
        minute: "2-digit",
      }),
      hourMinute: new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    };
  } catch {
    /* unknown zone name */
  }
  cache.set(zone, made);
  return made;
}

/** The zone this device reports. */
export const deviceTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

const deviceFormatters = (): ZoneFormatters =>
  formattersFor(deviceTimeZone()) ??
  (formattersFor(FALLBACK_TIME_ZONE) as ZoneFormatters);
let history: ZoneEntry[] = [];

/** Sets the board's zone history (checks/profile.zones). Entries with an unknown zone name are dropped; false when none is left. */
export function setZoneHistory(zones: readonly ZoneEntry[]): boolean {
  const known = zones.filter((entry) => formattersFor(entry.tz));
  history = known.slice().sort((a, b) => a.from - b.from);
  return known.length > 0 || !zones.length;
}

/** One zone for all time (a board with only checks/profile.tz). Returns false and keeps the old zone when the name is unknown. */
export function setTimeZone(zone: string): boolean {
  if (!formattersFor(zone)) return false;
  history = [{ tz: zone, from: 0 }];
  return true;
}

const formattersAt = (instant: number): ZoneFormatters => {
  const zone = zoneAt(history, instant);
  return (zone ? formattersFor(zone) : null) ?? deviceFormatters();
};

/** The board's zone now. */
export const timeZone = (): string => formattersAt(Date.now()).zone;

/** The board date of an instant (epoch ms), in the zone the board was in then. */
export const dateOfInstant = (epochMs: number): DateString =>
  formattersAt(epochMs).date.format(new Date(epochMs));

/** The board's today. `now` is epoch ms, default the current time. */
export const todayDate = (now: number = Date.now()): DateString =>
  dateOfInstant(now);

/** how long after a zone switch the zone before it still holds its days open for freezing */
const SWITCH_SETTLES_MS = 864e5;

/**
 * The first board day not over for good (frozen days close the days before it): today, or while the newest zone switch
 * is under a day old, the earlier of today and today in the zone before that switch. So switching back within a day
 * never finds a day closed that is still open in the zone it returns to, whichever page froze it.
 */
export function settledToday(now: number = Date.now()): DateString {
  const today = todayDate(now);
  const newest = history[history.length - 1];
  if (!newest || history.length < 2 || now - newest.from >= SWITCH_SETTLES_MS)
    return today;
  const before = zoneAt(history.slice(0, -1), now),
    formatters = before ? formattersFor(before) : null;
  const todayBefore = formatters
    ? formatters.date.format(new Date(now))
    : today;
  return todayBefore < today ? todayBefore : today;
}

/** '9 AM', '9:30 PM' for an ISO instant, in the board's zone at that instant. */
export const timeLabel = (isoInstant: string): string => {
  const instant = new Date(isoInstant);
  return formattersAt(instant.getTime())
    .time.format(instant)
    .replace(":00", "");
};

/** Minutes since the board's midnight (0-1439) for an ISO instant. */
export function minutesOfDay(isoInstant: string): number {
  const instant = new Date(isoInstant);
  const parts = formattersAt(instant.getTime()).hourMinute.formatToParts(
    instant,
  );
  const field = (type: "hour" | "minute"): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return (field("hour") % 24) * 60 + field("minute");
}

/** '45m', '1h', '1h 30m' */
export const durationLabel = (minutes: number): string =>
  minutes < 60
    ? `${String(minutes)}m`
    : `${String(Math.floor(minutes / 60))}h${minutes % 60 ? ` ${String(minutes % 60)}m` : ""}`;

/** '9 AM', '12:30 PM' for minutes since midnight (1440 reads as 12 AM). */
export function minuteLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour % 12 || 12)}${minute ? ":" + padTwo(minute) : ""} ${hour < 12 || hour === 24 ? "AM" : "PM"}`;
}
