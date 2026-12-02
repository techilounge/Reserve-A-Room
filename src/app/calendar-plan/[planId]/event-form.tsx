"use client";

import { useActionState, useId, useRef, useState, useTransition, type ReactNode } from "react";

import { ArrowLeft, ArrowRight, CircleHelp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { confirmCopiedDates, duplicatePlannerDraft, removePlannerDraft, savePlannerDraft } from "./actions";

type Option = { id: string; name: string; active: boolean };
type Schedule = { kind: string; timezone: string; all_day: boolean; start_date: string | null; end_date: string | null; start_time: string | null; end_time: string | null;
  frequency: string | null; interval_count: number | null; weekdays: number[] | null; weekday: number | null;
  month_ordinals: number[] | null; month_ordinal: number | null; day_of_month: number | null; month_of_year: number | null };
export type DateEntry = { id: string; start_date: string; end_date: string; start_time: string | null; end_time: string | null };
export type PlannerEvent = { id: string; title: string; reference_code: string; description: string | null; public_description: string | null;
  category: string; scope: string; protection: string; visibility: string; location_type: string; offsite_location: string | null;
  virtual_url: string | null; estimated_attendance: number; food_drinks_planned: boolean; setup_minutes: number; cleanup_minutes: number;
  public_contact_name: string | null; public_contact_email: string | null; requester_notes: string | null; revision: number; draft_version: number;
  copied_from_submission_id:string | null; copied_date_review_required:boolean; copied_date_reviewed_version:number | null;
  schedule: Schedule; dates: DateEntry[]; rooms: string[]; ministries: string[]; resources: { id: string; quantity: number; notes: string | null }[] };
export type PlannerCatalog = { rooms: Option[]; ministries: Option[]; resources: Option[] };

const field = "mt-1 block min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ordinals = [[1, "First"], [2, "Second"], [3, "Third"], [4, "Fourth"], [-1, "Last"]] as const;


const steps = ["Event details", "Dates and times", "Requests and sharing"];
const optionalSection = "rounded-lg border bg-card px-3 py-2";
const summaryStyle = "min-h-8 cursor-pointer py-1 text-sm font-medium";

function FieldHelp({ label, children }: { label: string; children: ReactNode }) {
  return <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Help with ${label}`}>
        <CircleHelp aria-hidden className="size-4 text-muted-foreground" />
      </Button>
    </PopoverTrigger>
    <PopoverContent aria-label={`Help with ${label}`} align="start" className="max-w-[calc(100vw-2rem)]">{children}</PopoverContent>
  </Popover>;
}

function ResourceRequest({ resource, saved }: { resource: Option; saved?: PlannerEvent["resources"][number] }) {
  const [requested, setRequested] = useState(!!saved);
  return <div className="rounded-lg border p-3">
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name="resources" value={resource.id} checked={requested} onChange={e => setRequested(e.target.checked)} />
      {resource.name}{resource.active ? "" : " (unavailable. Uncheck to remove.)"}
    </label>
    <fieldset hidden={!requested} disabled={!requested} className="mt-3 gap-3 not-hidden:grid sm:grid-cols-[7rem_1fr]">
      <label className="block">Quantity <input className={field} name={`resource_quantity_${resource.id}`} type="number" min={1} max={100000} defaultValue={saved?.quantity ?? 1} required /></label>
      <label className="block">Resource notes <input className={field} name={`resource_notes_${resource.id}`} maxLength={1000} defaultValue={saved?.notes ?? ""} /></label>
    </fieldset>
  </div>;
}

export function EventForm({ plan, timezone, catalog, event }: { plan: string; timezone: string; catalog: PlannerCatalog; event?: PlannerEvent }) {
  const s = event?.schedule;
  const [step, setStep] = useState(0);
  const [location, setLocation] = useState(event?.location_type ?? "church");
  const [visibility, setVisibility] = useState(event?.visibility ?? "internal");
  const [kind, setKind] = useState(s?.kind ?? "one_time");
  const [allDay, setAllDay] = useState(s?.all_day ?? false);
  const [dates, setDates] = useState(() => (event?.dates ?? []).map(date => ({ ...date, key: date.id })));
  const [frequency, setFrequency] = useState(s?.frequency ?? "daily");
  const [interval, setInterval] = useState(String(s?.interval_count ?? 1));
  const adjustableInterval = ["daily", "weekly", "monthly_day", "monthly_nth_weekday"].includes(frequency);
  const [state, action, pending] = useActionState(savePlannerDraft, { error: "" });
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();
  const onsite = location === "church";
  const sharingPublicly = visibility === "public";
  const rooms = catalog.rooms.filter(room => room.active || event?.rooms.includes(room.id));
  const ministries = catalog.ministries.filter(ministry => ministry.active || event?.ministries.includes(ministry.id));
  const resources = catalog.resources.filter(resource => resource.active || event?.resources.some(r => r.id === resource.id));

  function showStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => document.getElementById(`${baseId}-step-${next}`)?.focus());
  }

  function validate(form: HTMLFormElement, currentStep?: number) {
    for (const element of Array.from(form.elements)) {
      if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) continue;
      const panel = element.closest<HTMLElement>("[data-event-step]");
      if (!panel || (currentStep !== undefined && Number(panel.dataset.eventStep) !== currentStep)) continue;
      if (!element.willValidate || element.validity.valid) continue;

      setStep(Number(panel.dataset.eventStep));
      requestAnimationFrame(() => {
        for (let parent = element.parentElement; parent && parent !== form; parent = parent.parentElement) {
          if (parent instanceof HTMLDetailsElement) parent.open = true;
        }
        element.focus();
        element.reportValidity();
      });
      return false;
    }
    return true;
  }

  function save(form: HTMLFormElement) {
    if (pending || !validate(form)) return;
    const values = new FormData(form);
    startTransition(() => action(values));
  }

  function continueToNextStep(form: HTMLFormElement) {
    if (validate(form, step)) showStep(step + 1);
  }

  return <div className="space-y-4">
    <form ref={formRef} action={action} noValidate onSubmit={submission => {
      submission.preventDefault();
      if (step === steps.length - 1) save(submission.currentTarget);
      else continueToNextStep(submission.currentTarget);
    }} className="space-y-5">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="event" value={event?.id ?? ""} />
      <input type="hidden" name="draft_version" value={event?.draft_version ?? ""} />
      <input type="hidden" name="timezone" value={timezone} />
      <ol aria-label="Event form progress" className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border p-1.5 text-center text-xs font-medium sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${step === index
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-muted-foreground"}`}>
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-current text-xs">{index + 1}</span>
          {label}
        </li>)}
      </ol>
      <section data-event-step={0} hidden={step !== 0} className="space-y-4">
        <h3 id={`${baseId}-step-0`} tabIndex={-1} className="font-semibold outline-none">What are you planning?</h3>
        <label className="block">Event title <input className={field} name="title" maxLength={200} defaultValue={event?.title} placeholder="e.g. Pathfinder camp" required /></label>
        <label className="block">Description <span className="text-sm text-muted-foreground">(optional)</span><textarea className={field} name="description" maxLength={5000} rows={3} defaultValue={event?.description ?? ""} /></label>
        <div>
          <div className="flex items-center gap-1"><label htmlFor={`${baseId}-location`}>Location</label><FieldHelp label="location">Choose Church if the event uses space at Stonehill. Choose Offsite for another venue, or Online for a virtual event.</FieldHelp></div>
          <select id={`${baseId}-location`} className={field} name="location_type" value={location} onChange={e => setLocation(e.target.value)}>
            <option value="church">Church</option><option value="offsite">Offsite</option><option value="virtual">Online</option><option value="tbd">To be determined</option>
          </select>
        </div>
        <fieldset hidden={location !== "offsite"} disabled={location !== "offsite"}>
          <label className="block">Offsite location <input className={field} name="offsite_location" maxLength={500} defaultValue={event?.offsite_location ?? ""} placeholder="Venue or address" /></label>
        </fieldset>
        <fieldset hidden={location !== "virtual"} disabled={location !== "virtual"}>
          <label className="block">Online meeting link <input className={field} name="virtual_url" type="url" maxLength={2000} defaultValue={event?.virtual_url ?? ""} /></label>
          <p className="mt-1 text-sm text-muted-foreground">The church office can see this link. Add public joining instructions separately if needed.</p>
        </fieldset>
        <details className={optionalSection} open={event?.category !== undefined && (event.category !== "other" || event.scope !== "ministry")}>
          <summary className={summaryStyle}>Category and audience (optional)</summary>
          <div className="grid gap-3 pb-2 pt-1 sm:grid-cols-2">
            <label className="block">Category <input className={field} name="category" defaultValue={event?.category ?? "other"} maxLength={100} required /></label>
            <label className="block">Audience <select className={field} name="scope" defaultValue={event?.scope ?? "ministry"}><option value="ministry">Ministry</option><option value="church_wide">Church-wide</option><option value="administrative">Administrative</option><option value="community">Community</option></select></label>
          </div>
        </details>
      </section>
      <section data-event-step={1} hidden={step !== 1} className="space-y-3">
        <div className="flex items-center gap-1">
          <h3 id={`${baseId}-step-1`} tabIndex={-1} className="font-semibold outline-none">When is it happening?</h3>
          <FieldHelp label="schedule">Choose Selected dates for events on separate dates. Choose Repeating schedule for a regular pattern, such as every Saturday. You can fill in the dates later if you save a draft.</FieldHelp>
        </div>
        <p className="text-sm text-muted-foreground">Enter times in the church’s time zone{timezone === "America/Chicago" ? " (Central Time)" : ""}.</p>
      <fieldset className="space-y-4">
        <label className="block">Schedule type <select className={field} name="kind" value={kind} onChange={e => setKind(e.target.value)}><option value="one_time">One day</option><option value="multi_day">Multiple consecutive days</option><option value="specific_dates">Selected dates</option><option value="recurring">Repeating schedule</option></select></label>
        <label className="block">Start date <input className={field} type="date" name="start_date" defaultValue={s?.start_date ?? ""} /></label>
        <label className="block" hidden={kind === "one_time"}>Schedule end date <input disabled={kind === "one_time"} className={field} type="date" name="end_date" defaultValue={s?.end_date ?? ""} /></label>
        <label className="flex gap-2"><input type="checkbox" name="all_day" checked={allDay} onChange={e => setAllDay(e.target.checked)} /> All-day event</label>
        <label className={!allDay && kind !== "specific_dates" ? "block" : "hidden"}>Start time <input className={field} type="time" name="start_time" disabled={allDay || kind === "specific_dates"} defaultValue={s?.start_time ?? ""} /></label>
        <label className={!allDay && kind !== "specific_dates" ? "block" : "hidden"}>End time <input className={field} type="time" name="end_time" disabled={allDay || kind === "specific_dates"} defaultValue={s?.end_time ?? ""} /></label>
        <fieldset hidden={kind !== "specific_dates"} disabled={kind !== "specific_dates"} className="space-y-3">
          <p>Each selected date can have its own start and end. Dates must fall within the schedule range above.</p>
          {dates.map((date, index) => <fieldset key={date.key} className="space-y-2 rounded border p-3">
            <legend>Selected date {index + 1}</legend>
            <input type="hidden" name="date_id" value={date.id} />
            <label className="block">Start date <input className={field} name="date_start" type="date" defaultValue={date.start_date} /></label>
            <label className="block">End date <input className={field} name="date_end" type="date" defaultValue={date.end_date} /></label>
            <label className={allDay ? "hidden" : "block"}>Start time <input className={field} name="date_start_time" type="time" defaultValue={date.start_time ?? ""} /></label>
            <label className={allDay ? "hidden" : "block"}>End time <input className={field} name="date_end_time" type="time" defaultValue={date.end_time ?? ""} /></label>
            <Button type="button" variant="outline" onClick={() => setDates(current => current.filter(item => item.key !== date.key))}>Remove selected date {index + 1}</Button>
          </fieldset>)}
          <Button type="button" variant="outline" onClick={() => setDates(current => [...current, { key: crypto.randomUUID(), id: "", start_date: "", end_date: "", start_time: null, end_time: null }])}>Add selected date</Button>
        </fieldset>
        <fieldset hidden={kind !== "recurring"} disabled={kind !== "recurring"} className="space-y-3"><label className="block">Frequency <select className={field} name="frequency" value={frequency} onChange={e => setFrequency(e.target.value)}>
          <option value="daily">Every number of days</option><option value="weekdays">Weekdays</option><option value="weekly">Weekly</option><option value="monthly_day">Monthly by date</option><option value="monthly_nth_weekday">Monthly by week and weekday</option><option value="yearly_date">Yearly by date</option><option value="yearly_nth_weekday">Yearly by week and weekday</option>
        </select></label>
        {adjustableInterval ? <label className="block">Repeat interval <input className={field} name="interval_count" type="number" min={1} max={365} value={interval} onChange={e => setInterval(e.target.value)} /></label>
          : <p className="text-sm text-muted-foreground">This schedule repeats {frequency === "weekdays" ? "every weekday" : "every year"}.</p>}
        {!adjustableInterval && s?.frequency === frequency && (s.interval_count ?? 1) !== 1 ? <p role="alert">When you save, the event will repeat {frequency === "weekdays" ? "every weekday" : "every year"}. Review the dates before submitting.</p> : null}
        <fieldset hidden={frequency !== "weekly"}><legend>Days for a weekly schedule</legend>{weekdays.map((day, i) => <label key={day} className="mr-3 inline-flex gap-1"><input type="checkbox" name="weekdays" value={i} defaultChecked={s?.weekdays?.includes(i)} />{day}</label>)}</fieldset>
        <label className={["monthly_nth_weekday", "yearly_nth_weekday"].includes(frequency) ? "block" : "hidden"}>Weekday <select className={field} name="weekday" defaultValue={s?.weekday ?? 0}>{weekdays.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label>
        <fieldset hidden={frequency !== "monthly_nth_weekday"}><legend>Weeks of month</legend>{ordinals.map(([i, label]) => <label key={i} className="mr-3 inline-flex gap-1"><input type="checkbox" name="month_ordinals" value={i} defaultChecked={s?.month_ordinals?.includes(i)} />{label}</label>)}</fieldset>
        <label className={frequency === "yearly_nth_weekday" ? "block" : "hidden"}>Week of month <select className={field} name="month_ordinal" defaultValue={s?.month_ordinal ?? 1}>{ordinals.map(([i, label]) => <option key={i} value={i}>{label}</option>)}</select></label>
        <label className={["monthly_day", "yearly_date"].includes(frequency) ? "block" : "hidden"}>Day of month <input className={field} name="day_of_month" disabled={!["monthly_day", "yearly_date"].includes(frequency)} type="number" min={1} max={31} defaultValue={s?.day_of_month ?? 1} /></label>
        <label className={["yearly_date", "yearly_nth_weekday"].includes(frequency) ? "block" : "hidden"}>Month <input className={field} name="month_of_year" disabled={!["yearly_date", "yearly_nth_weekday"].includes(frequency)} type="number" min={1} max={12} defaultValue={s?.month_of_year ?? 1} /></label>
        </fieldset>
      </fieldset>
      </section>
      <section data-event-step={2} hidden={step !== 2} className="space-y-4">
        <h3 id={`${baseId}-step-2`} tabIndex={-1} className="font-semibold outline-none">What does your event need?</h3>
        <fieldset hidden={!onsite} disabled={!onsite} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">Estimated attendance <input className={field} name="estimated_attendance" type="number" min={1} max={100000} defaultValue={event?.estimated_attendance ?? 1} required /></label>
            <label className="flex min-h-10 items-center gap-2 self-end"><input type="checkbox" name="food_drinks_planned" defaultChecked={event?.food_drinks_planned} /> Food or drinks planned</label>
          </div>
          {rooms.length ? <fieldset className="space-y-2">
            <legend className="font-medium">Requested rooms</legend>
            <p className="text-sm text-muted-foreground">The church office will confirm rooms after reviewing your plan.</p>
            <div className="grid gap-1 sm:grid-cols-2">{rooms.map(room => <label key={room.id} className="flex min-h-9 items-center gap-2 rounded-md border bg-card px-2 py-1 text-sm"><input type="checkbox" name="rooms" value={room.id} defaultChecked={event?.rooms.includes(room.id)} />{room.name}{room.active ? "" : " (unavailable. Uncheck to remove.)"}</label>)}</div>
          </fieldset> : null}
          <details className={optionalSection} open={!!(event?.setup_minutes || event?.cleanup_minutes || event?.protection === "exclusive")}>
            <summary className={summaryStyle}>Setup, cleanup and scheduling needs</summary>
            <div className="grid gap-3 py-2 sm:grid-cols-2">
              <label className="block">Setup minutes <input className={field} name="setup_minutes" type="number" min={0} max={1440} defaultValue={event?.setup_minutes ?? 0} /></label>
              <label className="block">Cleanup minutes <input className={field} name="cleanup_minutes" type="number" min={0} max={1440} defaultValue={event?.cleanup_minutes ?? 0} /></label>
              <div className="sm:col-span-2">
                <div className="flex items-center gap-1"><label htmlFor={`${baseId}-protection`}>Can other church events run at the same time?</label><FieldHelp label="scheduling needs">If your event needs the church to itself, the church office will review the request before confirming.</FieldHelp></div>
                <select id={`${baseId}-protection`} className={field} name="protection" defaultValue={event?.protection ?? "normal"}><option value="normal">Yes</option><option value="exclusive">Ask for the church to be reserved for this event</option></select>
              </div>
            </div>
          </details>
        </fieldset>
        {ministries.length ? <details className={optionalSection} open={!!event?.ministries.length}>
          <summary className={summaryStyle}>Co-sponsoring ministries</summary>
          <div className="grid gap-1 py-2 sm:grid-cols-2">
            {ministries.map(ministry => <label key={ministry.id} className="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" name="ministries" value={ministry.id} defaultChecked={event?.ministries.includes(ministry.id)} />{ministry.name}{ministry.active ? "" : " (unavailable. Uncheck to remove.)"}</label>)}
          </div>
        </details> : null}
        {resources.length ? <details className={optionalSection} open={!!event?.resources.length}>
          <summary className={summaryStyle}>Request church resources</summary>
          <div className="space-y-2 py-2">
            <p className="text-sm text-muted-foreground">Choose any equipment or other church resources you need for this event.</p>
            {resources.map(resource => <ResourceRequest key={resource.id} resource={resource} saved={event?.resources.find(r => r.id === resource.id)} />)}
          </div>
        </details> : null}
        <div>
          <div className="flex items-center gap-1"><label htmlFor={`${baseId}-visibility`}>Visibility</label><FieldHelp label="visibility">Choose Public if approved to ask the church office to list the event on the public Church Calendar. Internal keeps the event off the public calendar.</FieldHelp></div>
          <select id={`${baseId}-visibility`} className={field} name="visibility" value={visibility} onChange={e => setVisibility(e.target.value)}><option value="internal">Internal</option><option value="public">Public if approved</option></select>
        </div>
        <fieldset hidden={!sharingPublicly} disabled={!sharingPublicly} className="gap-3 rounded-lg border bg-card p-3 not-hidden:grid sm:grid-cols-2">
          <legend className="px-1 text-sm font-medium">Public calendar details</legend>
          <label className="block sm:col-span-2">Public description <textarea className={field} name="public_description" maxLength={5000} rows={3} defaultValue={event?.public_description ?? ""} /></label>
          <label className="block">Public contact name <input className={field} name="public_contact_name" maxLength={120} defaultValue={event?.public_contact_name ?? ""} /></label>
          <label className="block">Public contact email <input className={field} name="public_contact_email" type="email" defaultValue={event?.public_contact_email ?? ""} /></label>
        </fieldset>
        <label className="block">Private notes for the church office <span className="text-sm text-muted-foreground">(optional)</span><textarea className={field} name="requester_notes" maxLength={5000} rows={2} defaultValue={event?.requester_notes ?? ""} /></label>
      </section>
      {state.error ? <p role="alert" className="rounded-lg border border-danger-border bg-danger-soft p-3 text-sm text-danger-soft-foreground">{state.error}</p> : null}
      <div className="space-y-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {step > 0 ? <Button type="button" variant="outline" disabled={pending} onClick={() => showStep(step - 1)}><ArrowLeft aria-hidden /> Back</Button> : null}
            {step < steps.length - 1 ? <Button variant="ghost" type="button" disabled={pending} onClick={() => { if (formRef.current) save(formRef.current); }}>{pending ? "Saving…" : "Save draft"}</Button> : null}
          </div>
          {step < steps.length - 1
            ? <Button type="submit" disabled={pending}>Continue <ArrowRight aria-hidden /></Button>
            : <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save event"}</Button>}
        </div>
        <p className="text-sm text-muted-foreground">Saved events stay in your plan until you send it for review.</p>
      </div>
    </form>
    {event?.copied_date_review_required && event.copied_date_reviewed_version !== event.draft_version ? <form action={confirmCopiedDates} className="space-y-2 rounded border p-3">
      <p>Copied event: save the new dates, then review its schedule, rooms and resources before confirming.</p>
      <input type="hidden" name="plan" value={plan} /><input type="hidden" name="event" value={event.id} /><input type="hidden" name="draft_version" value={event.draft_version} />
      <label className="flex gap-2"><input type="checkbox" name="confirm" value="yes" required /> I reviewed these dates for this planning cycle.</label>
      <Button type="submit" variant="outline">Confirm dates reviewed</Button>
    </form> : null}
    {event ? <form action={duplicatePlannerDraft}><input type="hidden" name="plan" value={plan} /><input type="hidden" name="event" value={event.id} /><Button variant="outline" type="submit">Duplicate event</Button></form> : null}
    {event ? <ConfirmationDialog
      trigger={<Button variant="outline" type="button">{event.revision ? "Withdraw event" : "Delete draft"}</Button>}
      title={event.revision ? "Withdraw this event?" : "Delete this draft?"}
      description={event.revision ? "The event will be omitted from your next submission. Earlier submitted versions remain in the church's records." : "This removes the draft event from your plan."}
      confirmLabel={event.revision ? "Withdraw event" : "Delete draft"} destructive onConfirm={async () => {
        const values = new FormData(); values.set("plan", plan); values.set("event", event.id); values.set("draft_version", String(event.draft_version));
        await removePlannerDraft(values);
      }} /> : null}
  </div>;
}
