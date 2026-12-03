import { describe, expect, it } from "vitest";

import { calendarCsvTemplate, IMPORT_LIMIT, parseCalendarCsv } from "./csv";

const header = "Event ID,Event title,Ministry,Start date,Location type,Start time,End time";

describe("Church Calendar CSV template", () => {
  it("marks its examples so they cannot accidentally be imported", () => {
    const template = calendarCsvTemplate(2027);
    expect(template).toMatch(/^\uFEFF/);
    expect(template).toContain("2027-07-17");
    expect(() => parseCalendarCsv(template)).toThrow(/add at least one event/i);
    expect(parseCalendarCsv(template + "visit-01,Visit,Youth,2027-07-18,Offsite")).toEqual([
      expect.objectContaining({ key: "visit-01", start_date: "2027-07-18" }),
    ]);
  });

  it("parses Excel dates, times, quoted commas, quotes and multiline cells", () => {
    expect(parseCalendarCsv(`${header}\r\nabc,"Choir, ""Friends""\r\nopening",Music,3/7/2027,Church,9:15 AM,1:30 PM\r\ndef,Concert,Music,2027-07-21,Church,9:00,12:05 AM`)).toEqual([
      {
        row: 2, key: "abc", title: 'Choir, "Friends"\nopening', ministry: "Music",
        start_date: "2027-03-07", location_type: "Church", start_time: "09:15", end_time: "13:30",
      },
      expect.objectContaining({ row: 4, start_time: "09:00", end_time: "00:05" }),
    ]);
  });

  it("explains missing columns, bad CSV and files above the event limit", () => {
    expect(() => parseCalendarCsv("Event title\nConcert")).toThrow(/Event ID/);
    expect(() => parseCalendarCsv(`${header}\nabc,"Choir`)).toThrow(/unclosed quotation/);
    expect(() => parseCalendarCsv(`${header}\n${"abc,Open,Music,2027-07-18,Church\n".repeat(IMPORT_LIMIT + 1)}`)).toThrow(/split this file/i);
  });
});
