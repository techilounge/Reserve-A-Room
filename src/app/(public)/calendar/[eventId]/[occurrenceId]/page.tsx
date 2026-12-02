import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PublicEventContent } from "@/components/calendar/public-event";
import { Button } from "@/components/ui/button";
import { readPublicCalendarEvent } from "@/lib/public-calendar/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Church Calendar Event" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PublicCalendarEvent({ params }: PageProps<"/calendar/[eventId]/[occurrenceId]">) {
  const { eventId, occurrenceId } = await params;
  if (!uuid.test(eventId) || !uuid.test(occurrenceId)) notFound();
  const event = await readPublicCalendarEvent(eventId, occurrenceId);
  if (!event) notFound();

  return (
    <div className="page-container py-8 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-5">
        <Button asChild variant="ghost" className="-ml-3 px-3">
          <Link href={`/calendar?date=${event.local_start_date}`}><ArrowLeft aria-hidden /> Back to Church Calendar</Link>
        </Button>
        <article className="space-y-5 rounded-xl border bg-card p-5 sm:p-8">
          <h1 className="text-2xl font-bold wrap-anywhere sm:text-3xl">{event.title}</h1>
          <PublicEventContent event={event} />
        </article>
      </div>
    </div>
  );
}
