import { CalendarPlus, ChevronDown, CircleCheck, ClipboardList } from "lucide-react";
import Link from "next/link";

import { Textarea } from "@/components/ui/textarea";
import { ActionToast } from "@/components/ui/action-toast";
import { formatMediumDate, formatTimeRange, type LocalDate, type LocalTime } from "@/lib/datetime";

import { submitPlannerPlan } from "./actions";
import { EventForm, type PlannerCatalog, type PlannerEvent } from "./event-form";
import { PlannerSubmitButton } from "./planner-submit-button";

export type PlannerPortal = PlannerCatalog & {
  status: string;
  revision: number;
  changes_requested_reason: string | null;
  events: PlannerEvent[];
};

function isReady(event: PlannerEvent) {
  if (event.copied_date_review_required && event.copied_date_reviewed_version !== event.draft_version) return false;
  const s = event.schedule;
  if (!s?.start_date || !s.end_date) return false;
  if (s.kind === "specific_dates" && (!event.dates.length || event.dates.some(date => !date.start_date || !date.end_date || (!s.all_day && (!date.start_time || !date.end_time))))) return false;
  if (s.kind !== "specific_dates" && !s.all_day && (!s.start_time || !s.end_time)) return false;
  if (s.kind !== "recurring") return true;
  if (!s.interval_count) return false;
  if (s.frequency === "weekly") return !!s.weekdays?.length;
  if (s.frequency === "monthly_day") return !!s.day_of_month;
  if (s.frequency === "monthly_nth_weekday") return s.weekday !== null && !!s.month_ordinals?.length;
  if (s.frequency === "yearly_date") return !!s.day_of_month && !!s.month_of_year;
  if (s.frequency === "yearly_nth_weekday") return s.weekday !== null && s.month_ordinal !== null && !!s.month_of_year;
  return s.frequency === "daily" || s.frequency === "weekdays";
}

export function PlannerWorkspace({ plan, timezone, portal, conflictEvents, submitted, eventSaved }: {
  plan: string; timezone: string; portal: PlannerPortal; conflictEvents: Set<string> | null; submitted: boolean; eventSaved?: string;
}) {
  const editable = portal.status !== "submitted";
  const eventCount = portal.events.length;
  const ready = portal.events.filter(isReady).length;

  return <div className="space-y-4">
    {eventSaved ? <ActionToast key={eventSaved} message="Event saved to your plan." param="eventSaved" /> : null}
    {submitted && !editable ? <div role="status" className="flex items-start gap-2 rounded-xl border border-success-border bg-success-soft p-4 text-success-soft-foreground">
      <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden /> Your plan was submitted to the church office.
    </div> : null}
    {portal.changes_requested_reason ? <div className="space-y-1 rounded-xl border border-warning-border bg-warning-soft p-4 text-warning-soft-foreground">
      <p className="font-semibold">Changes requested by the church office</p>
      <p className="whitespace-pre-wrap break-words text-sm">{portal.changes_requested_reason}</p>
    </div> : null}
    {portal.revision && conflictEvents === null ? <p role="alert" className="rounded-xl border border-warning-border bg-warning-soft p-4 text-sm text-warning-soft-foreground">Review information is temporarily unavailable. Contact the church office if you need help.</p> : null}
    <section className="rounded-2xl border bg-card p-5 sm:p-7" aria-labelledby="planner-events">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="planner-events" className="text-xl font-semibold sm:text-2xl">Your events</h2>
        {eventCount ? <span className="rounded-full bg-muted px-3 py-1 text-sm font-medium">{ready} of {eventCount} ready</span> : null}
      </div>
      {eventCount ? <ul className="mt-4 space-y-2">{portal.events.map(event => {
        const schedule = event.schedule;
        const date = schedule.start_date;
        const time = schedule.all_day ? "All day" : schedule.kind === "specific_dates" ? "Times vary"
          : schedule.start_time && schedule.end_time ? formatTimeRange(schedule.start_time as LocalTime, schedule.end_time as LocalTime) : null;
        return <li key={event.id}>
          <details className="group rounded-xl border">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-2 rounded-xl px-3 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4">
              <span className="min-w-0 break-words">
                <span className="font-medium">{event.title} · {event.reference_code}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {isReady(event) ? "Ready" : "Needs attention"}{event.copied_date_review_required && event.copied_date_reviewed_version !== event.draft_version ? " · Date needs confirmation" : ""} · {date ? <time dateTime={date}>{formatMediumDate(date as LocalDate)}</time> : "Date needed"}{time ? ` · ${time}` : ""}
                </span>
              </span>
              <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
            </summary>
            <div className="space-y-3 border-t px-3 py-4 sm:px-4">
              {conflictEvents?.has(event.id) ? <p>Some dates or requests need church office review. Contact the office for help.</p> : null}
              <p className="text-sm">Requested rooms: {event.rooms.map(id => portal.rooms.find(room => room.id === id)?.name ?? "Unavailable room").join(", ") || "None"}</p>
              <Link className="inline-block text-sm font-medium underline underline-offset-4" href={`/calendar-plan/${plan}/occurrences/${event.id}`}>View dates and requests</Link>
              {editable ? <EventForm key={event.draft_version} plan={plan} timezone={timezone} catalog={portal} event={event} /> : null}
            </div>
          </details>
        </li>;
      })}</ul> : <p className="mt-2 text-muted-foreground">{editable ? "Add the events your ministry wants to include in this plan." : "Your plan was submitted without any events."}</p>}
      {editable ? <details key={eventCount} className="group mt-4 rounded-xl border border-input bg-background">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-2 font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <CalendarPlus className="size-5 text-gold-text" aria-hidden /> Add an event
          <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t p-3 sm:p-4"><EventForm plan={plan} timezone={timezone} catalog={portal} /></div>
      </details> : null}
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-5 sm:p-7" aria-labelledby="planner-submission">
      <h2 id="planner-submission" className="flex items-center gap-2 text-xl font-semibold">
        <ClipboardList className="size-5 shrink-0 text-gold-text" aria-hidden /> {editable ? "Send your plan for review" : "Your plan is with the church office"}
      </h2>
      <p className="text-sm text-muted-foreground">{editable
        ? "Submit when your events are ready. The church office reviews your plan before confirming rooms and resources."
        : "The church office will review your plan and let you know if changes are needed."}</p>
      {editable ? <form action={submitPlannerPlan} className="space-y-4">
        <input type="hidden" name="plan" value={plan} />
        <label className="block space-y-1.5 text-sm font-medium">Message to the church office <span className="font-normal text-muted-foreground">(optional)</span><Textarea name="message" maxLength={2000} /></label>
        {!eventCount ? <label className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm"><input type="checkbox" name="confirmEmpty" value="yes" required className="mt-0.5 size-4 shrink-0 accent-primary" /> Confirm this plan has no events.</label> : null}
        <PlannerSubmitButton label="Submit plan" pendingLabel="Submitting your plan…" />
      </form> : null}
    </section>
  </div>;
}
