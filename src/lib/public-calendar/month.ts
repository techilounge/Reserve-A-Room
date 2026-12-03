import { addDaysToLocalDate, localDateToUtcMidnight, toLocalParts, type LocalDate } from "@/lib/datetime";

import type { PublicCalendarEvent } from "./types";

export type PublicMonthDay = { date: LocalDate; events: PublicCalendarEvent[] };

/** Build Sunday-first weeks for the displayed month. Adjacent-month cells are blank. */
export function publicMonthWeeks(from: LocalDate, to: LocalDate, timezone: string, events: PublicCalendarEvent[]) {
  const days = new Map<LocalDate, PublicMonthDay>();
  for (let date = from; date <= to; date = addDaysToLocalDate(date, 1)) {
    days.set(date, { date, events: [] });
  }

  for (const event of events) {
    const start = event.all_day ? event.local_start_date : toLocalParts(event.starts_at, timezone).date;
    // End times are exclusive. A timed event that ends at midnight stays off the next day.
    const end = event.all_day
      ? addDaysToLocalDate(event.local_end_date, -1)
      : toLocalParts(new Date(Date.parse(event.ends_at) - 1), timezone).date;

    for (let date = start < from ? from : start; date <= to && date <= end; date = addDaysToLocalDate(date, 1)) {
      days.get(date)?.events.push(event);
    }
  }

  const cells: (PublicMonthDay | null)[] = [
    ...Array.from({ length: localDateToUtcMidnight(from).getUTCDay() }, () => null),
    ...days.values(),
  ];
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    const week = cells.slice(index, index + 7);
    weeks.push([...week, ...Array.from({ length: 7 - week.length }, () => null)]);
  }

  return { weeks, days };
}
