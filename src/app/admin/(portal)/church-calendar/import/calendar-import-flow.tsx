"use client";

import { ArrowRight, Download, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IMPORT_LIMIT } from "@/lib/calendar-import/csv";
import { CALENDAR_IMPORT_PATH, type ImportOptions, type ImportPreview, type ImportState, type ImportSummary } from "@/lib/calendar-import/types";
import { formatLongDate, formatShortDate, formatTime, isLocalDate, isLocalTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";

import { handleCalendarImport } from "./actions";

const initial: ImportState = { stage: "upload" };
const panel = "space-y-4 rounded-xl border bg-card p-4 sm:p-6";
const select = "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";
const reviewLabels = { create: "Create", update: "Update", skip: "Duplicate", invalid: "Needs correction", conflict: "Room conflict" };
const resultLabels = { created: "Created", updated: "Updated", skipped: "Skipped", failed: "Failed" };
const locationLabels = { church: "At the church", offsite: "Offsite", virtual: "Online", tbd: "To be decided" };

function stageDescription(stage: ImportState["stage"]) {
  return stage === "upload" ? "1. Choose a file" : stage === "review" ? "2. Review and confirm" : "3. Import results";
}

function Counts({ values }: { values: [string, number][] }) {
  return <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{values.map(([label, value]) =>
    <div key={label} className="rounded-lg border bg-card p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  )}</dl>;
}

function Rows<T extends { row: number }>({ rows, needsAttention, render }: {
  rows: T[];
  needsAttention: (row: T) => boolean;
  render: (row: T) => ReactNode;
}) {
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [page, setPage] = useState(0);
  const filtered = issuesOnly ? rows.filter(needsAttention) : rows;
  const pageSize = 20;
  const first = page * pageSize;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter rows">
        {[false, true].map(filter => <Button key={String(filter)} type="button" variant={filter === issuesOnly ? "default" : "outline"}
          aria-pressed={filter === issuesOnly} size="sm" onClick={() => { setIssuesOnly(filter); setPage(0); }}>
          {filter ? "Rows to check" : "All rows"}
        </Button>)}
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {filtered.length ? `Rows ${first + 1}–${Math.min(first + pageSize, filtered.length)} of ${filtered.length}` : "No rows to check"}
      </p>
    </div>
    <ul aria-label="Spreadsheet rows" className="divide-y rounded-xl border bg-card">
      {filtered.slice(first, first + pageSize).map(row => <li key={row.row} className="p-4">{render(row)}</li>)}
    </ul>
    {filtered.length > pageSize ? <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous rows</Button>
      <Button type="button" variant="outline" size="sm" disabled={first + pageSize >= filtered.length} onClick={() => setPage(page + 1)}>Next rows</Button>
    </div> : null}
  </div>;
}

function Status({ label, tone }: { label: string; tone: "ready" | "warning" | "error" | "neutral" }) {
  return <span className={cn("w-fit rounded-full border px-2 py-0.5 text-xs font-semibold", {
    ready: "border-success-border bg-success-soft text-success-soft-foreground",
    warning: "border-warning-border bg-warning-soft text-warning-soft-foreground",
    error: "border-destructive/40 bg-destructive/10 text-destructive",
    neutral: "border-neutral-border bg-neutral-soft text-neutral-soft-foreground",
  }[tone])}>{label}</span>;
}

function ReviewRow({ row }: { row: ImportPreview["rows"][number] }) {
  const event = row.data;
  const warning = row.message.startsWith("Schedule overlap.");
  const time = (value: string | null | undefined) => {
    const clock = value?.slice(0, 5) ?? "";
    return isLocalTime(clock) ? formatTime(clock) : "";
  };
  const date = event.start_date && isLocalDate(event.start_date) ? formatShortDate(event.start_date) : "";
  const end = event.end_date && event.end_date !== event.start_date && isLocalDate(event.end_date) ? formatShortDate(event.end_date) : "";
  return <div className="space-y-1.5">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="text-sm font-medium text-muted-foreground">Row {row.row}</p>
      <h3 className="min-w-0 font-semibold wrap-anywhere">{event.title || "Untitled event"}</h3>
      <Status label={reviewLabels[row.decision]} tone={row.decision === "invalid" ? "error" : row.decision === "conflict" || warning ? "warning" : row.decision === "skip" ? "neutral" : "ready"} />
    </div>
    {event.ministry && <p className="text-sm text-muted-foreground">
      {[
        event.ministry,
        [date, end].filter(Boolean).join(" – "),
        event.all_day ? "All day" : [time(event.start_time), time(event.end_time)].filter(Boolean).join(" – "),
        event.visibility === "public" ? "Public after approval" : "Internal",
      ].filter(Boolean).join(" · ")}
    </p>}
    <p className="text-sm">{row.message}</p>
    {event.key && <details className="text-sm">
      <summary className="w-fit cursor-pointer font-medium underline underline-offset-2">Event details</summary>
      <dl className="mt-2 space-y-1 rounded-lg bg-muted/50 p-3 wrap-anywhere">
        <div><dt className="inline font-semibold">Event ID </dt><dd className="inline">{event.key}</dd></div>
        <div><dt className="inline font-semibold">Location </dt><dd className="inline">{event.location || (event.location_type ? locationLabels[event.location_type] : "")}</dd></div>
        {event.rooms?.length ? <div><dt className="inline font-semibold">Rooms </dt><dd className="inline">{event.rooms.join(", ")}</dd></div> : null}
        {event.rooms?.length ? <div><dt className="inline font-semibold">Estimated attendance </dt><dd className="inline">{event.attendance}</dd></div> : null}
        {event.description && <div><dt className="font-semibold">Staff description</dt><dd className="whitespace-pre-wrap">{event.description}</dd></div>}
        {event.public_description && <div><dt className="font-semibold">Public description</dt><dd className="whitespace-pre-wrap">{event.public_description}</dd></div>}
      </dl>
    </details>}
  </div>;
}

function ResultRow({ row }: { row: ImportSummary["rows"][number] }) {
  return <div className="space-y-1.5">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="text-sm font-medium text-muted-foreground">Row {row.row}</p>
      <h3 className="min-w-0 font-semibold wrap-anywhere">{row.title || "Untitled event"}</h3>
      <Status label={resultLabels[row.status]} tone={row.status === "failed" ? "error" : row.status === "skipped" ? "neutral" : "ready"} />
    </div>
    <p className="text-sm">{row.message}</p>
    {row.submission_id && <Link className="inline-block text-sm font-medium underline" href={`/admin/calendar-submissions/occurrences/${row.submission_id}`}>View submitted dates</Link>}
  </div>;
}

export function CalendarImportFlow({ options, canSetUp }: { options: ImportOptions; canSetUp: boolean }) {
  const [state, setState] = useState<ImportState>(initial);
  const [pending, startTransition] = useTransition();
  const action = (form: FormData) => startTransition(async () => setState(await handleCalendarImport(form)));
  const [cycleId, setCycleId] = useState(options.cycles[0]?.id ?? "");
  const cycle = options.cycles.find(item => item.id === cycleId);
  const [year, setYear] = useState(cycle?.end_date.slice(0, 4) ?? "");
  const stage = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.stage !== "upload" || state.error) stage.current?.focus();
  }, [state]);

  return <div className="space-y-4">
    <h2 ref={stage} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">{stageDescription(state.stage)}</h2>
    {state.stage === "upload" && !cycle && <div className={panel}>
      <p>Open a planning cycle before importing events. You can also import into a cycle under review.</p>
      {canSetUp && <Button asChild variant="outline"><Link href="/admin/church-calendar/setup">Calendar Setup</Link></Button>}
    </div>}
    {state.stage === "upload" && cycle && <>
      {state.error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">{state.error}</p>}
      <form action={action} className={panel}>
        <input type="hidden" name="intent" value="preview" />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <label className="grid gap-1 text-sm font-medium">Planning cycle
            <select name="cycle" className={select} value={cycleId} onChange={event => {
              const selected = options.cycles.find(item => item.id === event.target.value);
              if (selected) { setCycleId(selected.id); setYear(selected.end_date.slice(0, 4)); }
            }}>
              {options.cycles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Planning year
            <select name="year" className={select} value={year} onChange={event => setYear(event.target.value)}>
              {Array.from({ length: Number(cycle.end_date.slice(0, 4)) - Number(cycle.start_date.slice(0, 4)) + 1 }, (_, index) => Number(cycle.start_date.slice(0, 4)) + index)
                .map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <p className="text-sm text-muted-foreground">
          Events must fall within {isLocalDate(cycle.start_date) && formatLongDate(cycle.start_date)} to {isLocalDate(cycle.end_date) && formatLongDate(cycle.end_date)} and within {year}.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline"><a href={`${CALENDAR_IMPORT_PATH}/template?year=${year}`}><Download aria-hidden /> Download CSV template</a></Button>
          <p className="text-sm text-muted-foreground">Opens in Excel and includes two sample events.</p>
        </div>
        <details className="rounded-lg border bg-muted/35 p-3">
          <summary className="w-fit cursor-pointer font-medium">How to fill out the template</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            <li>Enter one event per row. Use an Event ID you can keep, such as outreach-01. Keep the ID and ministry when revising the event.</li>
            <li>Use the ministry and room names below. Enter event times in the church’s local time. Leave times blank for all-day events.</li>
            <li>Save as CSV UTF-8 in Excel. Upload up to {IMPORT_LIMIT} events per file. Rows marked # Example are ignored.</li>
          </ol>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div><h3 className="font-semibold">Ministries</h3><p>{options.ministries.join(", ") || "No active ministries"}</p></div>
            <div><h3 className="font-semibold">Rooms</h3><p>{options.rooms.join(", ") || "No rooms available for requests"}</p></div>
          </div>
        </details>
        <div className="grid max-w-md gap-1">
          <label htmlFor="calendar-import-file" className="text-sm font-medium">Completed CSV file</label>
          <Input id="calendar-import-file" type="file" name="file" accept=".csv,text/csv" required aria-describedby="import-file-hint" />
          <p id="import-file-hint" className="text-sm text-muted-foreground">Up to 650 KB. Review comes before import.</p>
        </div>
        <Button type="submit" disabled={pending}><Upload aria-hidden /> {pending ? "Checking file…" : "Preview import"}</Button>
      </form>
    </>}
    {state.stage === "review" && (() => {
      const { preview } = state;
      const create = preview.rows.filter(row => row.decision === "create").length;
      const update = preview.rows.filter(row => row.decision === "update").length;
      const duplicates = preview.rows.filter(row => row.decision === "skip").length;
      const errors = preview.rows.length - create - update - duplicates;
      return <>
        <p className="text-sm text-muted-foreground">{preview.cycle} · {preview.year}. Times are shown in the church’s local time. Check dates, locations and any warnings before continuing.</p>
        <Counts values={[["New", create], ["Updates", update], ["Duplicates", duplicates], ["Blocked", errors]]} />
        <Rows rows={preview.rows} needsAttention={row => !["create", "update"].includes(row.decision) || row.message.startsWith("Schedule overlap.")} render={row => <ReviewRow row={row} />} />
        <form action={action} className={panel}>
          <input type="hidden" name="intent" value="confirm" />
          <input type="hidden" name="batch" value={preview.id} />
          <p className="text-sm">{create + update ? "Ready rows will appear as proposals on the staff calendar. Staff approval confirms any room requests and publishes events marked Public. Duplicates and blocked rows will be left out. This preview is available for 30 minutes." : "There are no rows ready to import. Correct the file and upload it again."}</p>
          <div className="flex flex-wrap gap-2">
            {create + update > 0 && <Button type="submit" disabled={pending}>{pending ? "Importing…" : `Import ${create + update} ${create + update === 1 ? "event" : "events"}`} <ArrowRight aria-hidden /></Button>}
            <Button asChild variant="outline"><a href={CALENDAR_IMPORT_PATH}>Choose another file</a></Button>
          </div>
        </form>
      </>;
    })()}
    {state.stage === "complete" && <>
      <p role="status" className="rounded-lg border bg-card p-3 font-medium">
        {state.summary.created + state.summary.updated > 0 ? "Import complete." : "No events were saved."} {state.summary.cycle} · {state.summary.year}
      </p>
      <Counts values={[["Created", state.summary.created], ["Updated", state.summary.updated], ["Skipped", state.summary.skipped], ["Failed", state.summary.failed]]} />
      <Rows rows={state.summary.rows} needsAttention={row => row.status === "skipped" || row.status === "failed"} render={row => <ResultRow row={row} />} />
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href={`/admin/church-calendar?view=year&date=${state.summary.year}-01-01`}>View {state.summary.year} calendar</Link></Button>
        <Button asChild variant="outline"><Link href="/admin/calendar-submissions">Review calendar plans</Link></Button>
        <Button asChild variant="outline"><a href={CALENDAR_IMPORT_PATH}><FileSpreadsheet aria-hidden /> Import another file</a></Button>
      </div>
    </>}
  </div>;
}
