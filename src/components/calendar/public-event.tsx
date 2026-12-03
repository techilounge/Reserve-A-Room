import { ChevronRight, Clock, MapPin } from "lucide-react";
import Link from "next/link";

import { addDaysToLocalDate, formatInstant, formatLongDate, localDateToUtcMidnight, timeZoneAbbreviation } from "@/lib/datetime";
import { publicEventPath, type PublicCalendarEvent } from "@/lib/public-calendar/types";

const shortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

function publicEventDate(event: PublicCalendarEvent): string {
  const startDate = formatLongDate(event.local_start_date);
  if (event.all_day) {
    const lastDate = addDaysToLocalDate(event.local_end_date, -1);
    return lastDate === event.local_start_date
      ? `${startDate} · All day`
      : `${startDate} – ${formatLongDate(lastDate)} · All day`;
  }

  const startTime = formatInstant(event.starts_at, event.timezone, "h:mm a");
  const endTime = formatInstant(event.ends_at, event.timezone, "h:mm a");
  const startZone = timeZoneAbbreviation(event.timezone, new Date(event.starts_at));
  const endZone = timeZoneAbbreviation(event.timezone, new Date(event.ends_at));
  const start = startZone === endZone ? startTime : `${startTime} ${startZone}`;
  const end = event.local_end_date === event.local_start_date
    ? endTime
    : `${formatLongDate(event.local_end_date)} · ${endTime}`;
  return `${startDate} · ${start} – ${end} ${endZone}`;
}

function EventDetails({ event, showLocationLabel = false }: { event: PublicCalendarEvent; showLocationLabel?: boolean }) {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p className="flex items-start gap-2">
        <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{publicEventDate(event)}</span>
      </p>
      {event.location ? (
        <p className="flex items-start gap-2">
          <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{showLocationLabel ? "Location: " : null}{event.location}</span>
        </p>
      ) : null}
    </div>
  );
}

export function PublicEventCard({ event, href = publicEventPath(event.uid) }: { event: PublicCalendarEvent; href?: string }) {
  const titleId = `event-${event.uid}`;
  const month = shortMonth.format(localDateToUtcMidnight(event.local_start_date));

  return (
    <li>
      <Link
        href={href}
        aria-labelledby={titleId}
        className="group flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-accent/35 sm:gap-4 sm:p-4"
      >
        <div aria-hidden className="flex w-13 shrink-0 flex-col items-center justify-center rounded-lg bg-accent py-2.5 text-accent-foreground sm:w-16">
          <span className="text-xs font-medium uppercase">{month}</span>
          <span className="font-heading text-2xl leading-none font-semibold">{Number(event.local_start_date.slice(-2))}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 id={titleId} className="text-lg leading-snug font-semibold wrap-anywhere">{event.title}</h3>
          <EventDetails event={event} />
        </div>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground group-hover:text-foreground" />
      </Link>
    </li>
  );
}

export function PublicEventContent({ event }: { event: PublicCalendarEvent }) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-muted/45 p-4"><EventDetails event={event} showLocationLabel /></div>
      {event.description ? (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">About this event</h2>
          <p className="wrap-anywhere whitespace-pre-wrap">{event.description}</p>
        </div>
      ) : null}
    </div>
  );
}
