import Link from "next/link";

import { formatLongDate, formatTime, toLocalParts } from "@/lib/datetime";
import { publicMonthWeeks } from "@/lib/public-calendar/month";
import { publicCalendarHref, publicEventPath, type PublicCalendarEvent } from "@/lib/public-calendar/types";
import { cn } from "@/lib/utils";

import { PublicEventCard } from "./public-event";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const eventsShownPerDay = 2;

function monthEventHref(event: PublicCalendarEvent, date: string) {
  return `${publicEventPath(event.uid)}?view=month&date=${date}`;
}

export function PublicCalendarMonth({ from, to, selected, today, timezone, title, events }: {
  from: string;
  to: string;
  selected: string;
  today: string;
  timezone: string;
  title: string;
  events: PublicCalendarEvent[];
}) {
  const { weeks, days } = publicMonthWeeks(from, to, timezone, events);
  const selectedEvents = days.get(selected)?.events ?? [];

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">{title} month view</caption>
          <thead className="bg-muted/55 text-sm font-medium text-muted-foreground">
            <tr>{weekdays.map(day => (
              <th key={day} scope="col" className="px-1 py-2.5">
                <span className="sr-only">{day}</span>
                <span aria-hidden>{day.slice(0, 3)}</span>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {weeks.map(week => (
              <tr key={week.find(day => day)?.date}>
                {week.map((day, column) => {
                  if (!day) return <td key={column} className="border-t border-r last:border-r-0 bg-muted/35" />;

                  const count = day.events.length;
                  const dayHref = `${publicCalendarHref(day.date, "month")}#calendar-day`;
                  const isSelected = day.date === selected;
                  const isToday = day.date === today;
                  const remainder = count - eventsShownPerDay;
                  return (
                    <td key={column} className={cn(
                      "border-t border-r p-0 align-top last:border-r-0 sm:p-1.5",
                      isSelected && "bg-accent/40",
                    )}>
                      <Link
                        href={dayHref}
                        prefetch={false}
                        aria-current={isSelected ? "date" : undefined}
                        aria-label={`${formatLongDate(day.date)}${isToday ? ", today" : ""}, ${count} ${count === 1 ? "event" : "events"}`}
                        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8 sm:w-fit sm:px-1"
                      >
                        <time dateTime={day.date} className={cn(
                          "grid size-6 place-items-center rounded-full tabular-nums",
                          isToday && "bg-primary text-primary-foreground",
                          isSelected && !isToday && "ring-1 ring-inset ring-primary/60",
                        )}>
                          {Number(day.date.slice(-2))}
                        </time>
                        {count > 0 && <span aria-hidden className="size-1.5 rounded-full bg-primary sm:hidden" />}
                      </Link>
                      <div className="hidden min-h-17 space-y-1 pb-1 sm:block">
                        {day.events.slice(0, eventsShownPerDay).map((event) => {
                          const start = event.all_day ? null : toLocalParts(event.starts_at, timezone);
                          return (
                            <Link key={event.uid} href={monthEventHref(event, day.date)} prefetch={false} title={event.title}
                              className="block truncate rounded-md bg-accent px-1.5 py-1 text-xs font-medium text-accent-foreground hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring">
                              {start?.date === day.date ? <span className="mr-1.5">{formatTime(start.time)}</span> : null}
                              {event.title}
                            </Link>
                          );
                        })}
                        {remainder > 0 ? (
                          <Link href={dayHref} prefetch={false} className="block rounded px-1.5 py-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                            {remainder} more
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section id="calendar-day" aria-labelledby="calendar-day-heading" tabIndex={-1} className="scroll-mt-24 space-y-3 pt-1">
        <h3 id="calendar-day-heading" className="text-base font-semibold">{formatLongDate(selected)}</h3>
        {selectedEvents.length ? (
          <ul className="space-y-3">
            {selectedEvents.map(event => <PublicEventCard key={event.uid} event={event} href={monthEventHref(event, selected)} />)}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{events.length ? "No public events on this day." : "No public events this month."}</p>
        )}
      </section>
    </div>
  );
}
