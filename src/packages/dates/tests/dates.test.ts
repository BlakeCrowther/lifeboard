import { afterEach, describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  longDate,
  relativeDate,
  weekStartOf,
} from "../index.ts";
import {
  cityOfZone,
  dateOfInstant,
  followDeviceZone,
  minutesOfDay,
  setTimeZone,
  setZoneHistory,
  settledToday,
  switchZoneBack,
  timeZone,
  todayDate,
  zoneAt,
  zoneHistoryOf,
} from "../clock.ts";

const originalProcessZone = process.env["TZ"];
const originalBoardZone = timeZone();
afterEach(() => {
  if (originalProcessZone === undefined) delete process.env["TZ"];
  else process.env["TZ"] = originalProcessZone;
  setTimeZone(originalBoardZone);
});

describe("date math is independent of the browser zone", () => {
  // Samoa skipped 2011-12-30 entirely. The old app.js helpers did local-Date math, so in that zone
  // the day after Dec 29 came out as Dec 31 and Dec 29 -> Dec 31 counted as 1 day.
  it("adds and counts days across a skipped local day", () => {
    process.env["TZ"] = "Pacific/Apia";
    expect(addDays("2011-12-29", 1)).toBe("2011-12-30");
    expect(daysBetween("2011-12-29", "2011-12-31")).toBe(2);
  });

  it("counts a daylight-saving day as one day", () => {
    process.env["TZ"] = "America/Los_Angeles";
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-11-01", "2026-10-31")).toBe(-1);
  });

  it("clamps month steps to the month end, including Feb 29", () => {
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-03-15", -3)).toBe("2025-12-15");
  });

  it("finds the week start for any start day", () => {
    // 2026-11-21 is a Saturday
    expect(weekStartOf("2026-11-21")).toBe("2026-11-16");
    expect(weekStartOf("2026-11-21", 0)).toBe("2026-11-15");
    expect(weekStartOf("2026-11-21", 6)).toBe("2026-11-21");
    expect(weekStartOf("2026-11-15")).toBe("2026-11-09");
  });

  it("labels dates", () => {
    expect(longDate("2026-11-21")).toBe("Saturday, November 21");
    expect(relativeDate("2026-11-22", "2026-11-21")).toBe("tomorrow");
    expect(relativeDate("2026-11-25", "2026-11-21")).toBe("Wednesday");
    expect(relativeDate("2027-01-04", "2026-11-21")).toBe("Jan 4, 2027");
  });
});

describe("the board day boundary", () => {
  it("turns over at midnight in the board zone", () => {
    setTimeZone("America/Los_Angeles");
    expect(todayDate(Date.parse("2026-11-21T07:59:59Z"))).toBe("2026-11-20");
    expect(todayDate(Date.parse("2026-11-21T08:00:00Z"))).toBe("2026-11-21");
  });

  it("follows the clock change on a daylight-saving day", () => {
    setTimeZone("America/Los_Angeles");
    // 2026-03-08: clocks jump 2 AM -> 3 AM PDT (UTC-7)
    expect(minutesOfDay("2026-03-08T10:30:00Z")).toBe(3 * 60 + 30);
    expect(dateOfInstant(Date.parse("2026-03-09T06:59:00Z"))).toBe(
      "2026-03-08",
    );
    expect(dateOfInstant(Date.parse("2026-03-09T07:00:00Z"))).toBe(
      "2026-03-09",
    );
  });

  it("uses the profile zone once set, and ignores an unknown one", () => {
    const instant = Date.parse("2026-11-21T20:00:00Z");
    expect(setTimeZone("America/Los_Angeles")).toBe(true);
    expect(dateOfInstant(instant)).toBe("2026-11-21");
    expect(setTimeZone("Asia/Tokyo")).toBe(true);
    expect(dateOfInstant(instant)).toBe("2026-11-22");
    expect(setTimeZone("Not/AZone")).toBe(false);
    expect(timeZone()).toBe("Asia/Tokyo");
  });
});

describe("board time: the zone history (checks/profile.zones)", () => {
  const flight = Date.parse("2026-11-20T18:00:00Z");
  const travelled = [
    { tz: "America/Los_Angeles", from: 0 },
    { tz: "America/New_York", from: flight },
  ];

  it("reads zones, else a lone tz as the starting zone", () => {
    expect(zoneHistoryOf({ tz: "Europe/Paris" })).toEqual([
      { tz: "Europe/Paris", from: 0 },
    ]);
    expect(
      zoneHistoryOf({
        tz: "Europe/Paris",
        zones: [
          { tz: "Asia/Tokyo", from: 5 },
          { tz: "UTC", from: 0 },
          { tz: 7 },
        ],
      }),
    ).toEqual([
      { tz: "UTC", from: 0 },
      { tz: "Asia/Tokyo", from: 5 },
    ]);
    expect(zoneHistoryOf(null)).toEqual([]);
  });

  it("finds the zone in effect at an instant", () => {
    expect(zoneAt(travelled, flight - 1)).toBe("America/Los_Angeles");
    expect(zoneAt(travelled, flight)).toBe("America/New_York");
    expect(zoneAt([], flight)).toBeNull();
  });

  it("keeps each past instant in the zone it was lived in", () => {
    setZoneHistory(travelled);
    // 11:30 PM in Los Angeles the night before the flight is 2:30 AM the next day in New York
    const lateNight = Date.parse("2026-11-20T07:30:00Z");
    expect(dateOfInstant(lateNight)).toBe("2026-11-19");
    expect(minutesOfDay(new Date(lateNight).toISOString())).toBe(23 * 60 + 30);
    // after the switch, 1:30 AM in New York is the next day (10:30 PM the day before in Los Angeles)
    const afterLanding = Date.parse("2026-11-21T06:30:00Z");
    expect(dateOfInstant(afterLanding)).toBe("2026-11-21");
    expect(timeZone()).toBe("America/New_York");
  });

  it("follows the device zone from now, unless the board is on it or this device was already in that zone", () => {
    expect(followDeviceZone([], "Asia/Tokyo", flight)).toEqual({
      zones: [{ tz: "Asia/Tokyo", from: 0 }],
      seen: "Asia/Tokyo",
    });
    expect(followDeviceZone(travelled, "America/New_York", flight + 1)).toEqual(
      { zones: null, seen: "America/New_York" },
    );
    expect(followDeviceZone(travelled, "Europe/Paris", flight + 1)).toEqual({
      zones: [...travelled, { tz: "Europe/Paris", from: flight + 1 }],
      seen: "Europe/Paris",
    });
    expect(
      followDeviceZone(travelled, "Europe/Paris", flight + 1, "Europe/Paris")
        .zones,
    ).toBeNull();
    expect(
      followDeviceZone(
        travelled,
        "Europe/Paris",
        flight + 1,
        "America/Los_Angeles",
      ).zones,
    ).not.toBeNull();
  });

  it("two devices open in different zones move the board once each, not back and forth", () => {
    let zones = [{ tz: "America/Los_Angeles", from: 0 }];
    const seen: Record<string, string | null> = {
      "America/Los_Angeles": null,
      UTC: null,
    };
    for (let visit = 0; visit < 10; visit++) {
      const device = visit % 2 ? "UTC" : "America/Los_Angeles";
      const step = followDeviceZone(
        zones,
        device,
        flight + visit,
        seen[device] ?? null,
      );
      seen[device] = step.seen;
      if (step.zones) zones = step.zones;
    }
    expect(zones.map((entry) => entry.tz)).toEqual([
      "America/Los_Angeles",
      "UTC",
    ]);
  });

  it("switching back drops the newest zone, so its days go back to the zone before it; the starting zone stays", () => {
    const back = switchZoneBack(travelled);
    expect(back).toEqual([{ tz: "America/Los_Angeles", from: 0 }]);
    setZoneHistory(back);
    expect(dateOfInstant(Date.parse("2026-11-21T06:30:00Z"))).toBe(
      "2026-11-20",
    );
    expect(switchZoneBack(back)).toEqual(back);
  });

  it("a day stays open for freezing while a zone switch under a day old could be switched back to a zone where it is still today", () => {
    /* 10 AM in Pago Pago (UTC-11) on Nov 20 is 11 AM in Kiritimati (UTC+14) on Nov 21 */
    const switched = Date.parse("2026-11-20T21:00:00Z");
    setZoneHistory([
      { tz: "Pacific/Pago_Pago", from: 0 },
      { tz: "Pacific/Kiritimati", from: switched },
    ]);
    expect(todayDate(switched + 36e5)).toBe("2026-11-21");
    expect(settledToday(switched + 36e5)).toBe("2026-11-20");
    expect(settledToday(switched + 864e5)).toBe(todayDate(switched + 864e5));
    /* flying west: the new zone's today is the earlier one */
    setZoneHistory([
      { tz: "Pacific/Kiritimati", from: 0 },
      { tz: "Pacific/Pago_Pago", from: switched },
    ]);
    expect(settledToday(switched + 36e5)).toBe("2026-11-20");
    setZoneHistory([{ tz: "Pacific/Kiritimati", from: 0 }]);
    expect(settledToday(switched + 36e5)).toBe("2026-11-21");
  });

  it("names a zone by its city", () => {
    expect(cityOfZone("America/New_York")).toBe("New York");
    expect(cityOfZone("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(cityOfZone("UTC")).toBe("UTC");
  });
});
