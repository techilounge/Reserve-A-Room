import { CalendarDays, CalendarX2, ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CalendarSubscription } from "@/components/calendar/calendar-subscription";
import { PublicEventCard } from "@/components/calendar/public-event";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { getAppUrl } from "@/lib/app-url";
import { addDaysToLocalDate, addMonthsToLocalDate, isLocalDate, localDateToUtcMidnight, todayInZone } from "@/lib/datetime";
import { arePublicCalendarSubscriptionsEnabled } from "@/lib/env/server";
import { readPublicCalendar, readPublicTimezone } from "@/lib/public-calendar/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Church Calendar",
  description: "Browse public events at Stonehill Seventh-day Adventist Church.",
};

const PAGE_SIZE = 100;
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function calendarHref(date: string, offset = 0) {
  return `/calendar?date=${date}${offset > 0 ? `&offset=${offset}` : ""}`;
}

function CalendarUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <div role="alert">
      <EmptyState
        icon={CircleAlert}
        title="The calendar couldn’t be loaded"
        action={<Button variant="outline" asChild><a href={retryHref}>Try again</a></Button>}
      >
        Please try again in a moment.
      </EmptyState>
    </div>
  );
}

export default async function PublicCalendar({ searchParams }: PageProps<"/calendar">) {
  const query = await searchParams;
  const timezone = await readPublicTimezone().catch(() => null);
  const header = (
    <PageHeader
      title="Church Calendar"
      description="Browse public events at Stonehill Seventh-day Adventist Church."
      actions={
        <>
          <Button asChild variant="outline" size="lg">
            <Link href="/help/get-event-on-church-calendar">Calendar help</Link>
          </Button>
          {arePublicCalendarSubscriptionsEnabled() ? <CalendarSubscription
            feedUrl={new URL("/api/calendar/public.ics", getAppUrl()).href}
            isPreview={process.env.VERCEL_ENV === "preview"}
          /> : null}
        </>
      }
    />
  );

  if (!timezone) {
    return (
      <div className="page-container space-y-6 py-8 sm:py-12">
        {header}
        <CalendarUnavailable retryHref="/calendar" />
      </div>
    );
  }

  const today = todayInZone(timezone);
  const selected = typeof query.date === "string" && isLocalDate(query.date) ? query.date : today;
  const from = `${selected.slice(0, 7)}-01`;
  const nextMonth = addMonthsToLocalDate(from, 1);
  const to = addDaysToLocalDate(nextMonth, -1);
  const offset = typeof query.offset === "string" && /^\d+$/.test(query.offset) && Number(query.offset) <= 100000
    ? Number(query.offset)
    : 0;
  const result = await readPublicCalendar(from, to, PAGE_SIZE, offset).catch(() => null);
  const monthTitle = monthFormat.format(localDateToUtcMidnight(from));

  return (
    <div className="page-container space-y-6 py-8 sm:space-y-8 sm:py-12">
      {header}

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 sm:p-4">
          <h2 className="flex items-center gap-2 pl-1 text-xl font-semibold sm:text-2xl">
            <CalendarDays aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            {monthTitle}
          </h2>
          <nav aria-label="Calendar months" className="flex items-center gap-2">
            <Button asChild variant="ghost">
              <Link href={calendarHref(today)}>Today</Link>
            </Button>
            <Button asChild variant="outline" size="icon-lg">
              <Link href={calendarHref(addMonthsToLocalDate(from, -1))} aria-label="Previous month">
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon-lg">
              <Link href={calendarHref(nextMonth)} aria-label="Next month">
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          </nav>
        </div>

        {result === null ? (
          <CalendarUnavailable retryHref={calendarHref(from, offset)} />
        ) : result.events.length ? (
          <ul aria-label={`Events in ${monthTitle}`} className="space-y-3">
            {result.events.map((event) => <PublicEventCard key={event.uid} event={event} />)}
          </ul>
        ) : (
          <EmptyState
            icon={CalendarX2}
            title={offset > 0 ? "No more events on this page" : "No public events this month"}
            action={
              <Button variant="outline" asChild>
                {offset > 0 ? (
                  <Link href={calendarHref(from)}>Back to first page</Link>
                ) : (
                  <Link href={calendarHref(nextMonth)}>Browse next month <ChevronRight aria-hidden /></Link>
                )}
              </Button>
            }
          />
        )}

        {result && (offset > 0 || result.has_more) ? (
          <nav aria-label="Calendar event pages" className="flex flex-wrap gap-2">
            {offset > 0 ? (
              <Button variant="outline" asChild>
                <Link href={calendarHref(from, Math.max(0, offset - PAGE_SIZE))}>Previous events</Link>
              </Button>
            ) : null}
            {result.has_more ? (
              <Button variant="outline" asChild>
                <Link href={calendarHref(from, offset + PAGE_SIZE)}>More events</Link>
              </Button>
            ) : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
