import { describe, expect, it } from "vitest";

import { publicMonthWeeks } from "./month";
import type { PublicCalendarEvent } from "./types";

const timezone = "America/Chicago";
const camp: PublicCalendarEvent = {
  uid: "camp",
  title: "Test camp",
  description: null,
  location: "Offsite",
  starts_at: "2028-01-31T06:00:00Z",
  ends_at: "2028-02-03T06:00:00Z",
  local_start_date: "2028-01-31",
  local_end_date: "2028-02-03",
  timezone,
  all_day: true,
  sequence: 0,
  last_modified: "2028-01-01T00:00:00Z",
};

describe("public month calendar", () => {
  it("keeps a full Sunday-first grid for a leap month", () => {
    const { weeks, days } = publicMonthWeeks("2028-02-01", "2028-02-29", timezone, []);
    expect(weeks[0].map(day => day?.date ?? null)).toEqual([
      null, null, "2028-02-01", "2028-02-02", "2028-02-03", "2028-02-04", "2028-02-05",
    ]);
    expect(weeks.every(week => week.length === 7)).toBe(true);
    expect(days.size).toBe(29);
  });

  it("shows a multi-day event on each occupied date across a month boundary", () => {
    const { days } = publicMonthWeeks("2028-02-01", "2028-02-29", timezone, [camp]);
    expect(days.get("2028-02-01")?.events).toEqual([camp]);
    expect(days.get("2028-02-02")?.events).toEqual([camp]);
    expect(days.get("2028-02-03")?.events).toEqual([]);
    expect(days.has("2028-01-31")).toBe(false);
  });

  it("places a timed event in the calendar timezone and excludes its midnight end", () => {
    const event = {
      ...camp,
      all_day: false,
      timezone: "UTC",
      starts_at: "2028-02-04T04:00:00Z",
      ends_at: "2028-02-04T06:00:00Z",
      local_start_date: "2028-02-04",
      local_end_date: "2028-02-04",
    };
    const { days } = publicMonthWeeks("2028-02-01", "2028-02-29", timezone, [event]);
    expect(days.get("2028-02-03")?.events).toEqual([event]);
    expect(days.get("2028-02-04")?.events).toEqual([]);
  });
});
