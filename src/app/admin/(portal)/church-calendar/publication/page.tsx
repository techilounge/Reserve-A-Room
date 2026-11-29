import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { hasPermission, requireStaffPage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { runPublicationPreview } from "./actions";

export const metadata: Metadata = { title: "Website calendar check" };

const labels = {
  queued: "Waiting", leased: "Checking", previewed: "Ready", superseded: "Replaced",
  failed: "Couldn’t check", uncertain: "Needs review",
} as const;
const reasons = {
  invalid_occurrence: "This event date couldn’t be prepared for the website. Review the event details.",
  unsupported_provider: "This website calendar isn’t available for checks. Contact the site administrator.",
  transient: "We couldn’t finish the check. Try again in a few minutes.",
  lease_expired: "The check took too long. Please try again.",
  ambiguous_create: "We couldn’t match this date to an event on the website. Please check the website calendar.",
} as const;
const jobStatus = z.enum(Object.keys(labels) as (keyof typeof labels)[]);
const errorCode = z.enum(Object.keys(reasons) as (keyof typeof reasons)[]);

const statusSchema = z.object({
  mode: z.literal("dry_run"),
  counts: z.partialRecord(jobStatus, z.number().int().nonnegative()),
  recent: z.array(z.object({
    id: z.uuid(), operation: z.enum(["publish", "withdraw"]), status: jobStatus,
    attempts: z.number().int(), error_code: errorCode.nullable(), updated_at: z.string(),
    local_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })),
});

export default async function CalendarPublicationPage({ searchParams }: PageProps<"/admin/church-calendar/publication">) {
  await requireStaffPage("/admin/church-calendar/publication");
  const [query, canRun, db] = await Promise.all([searchParams, hasPermission("churchCalendar.manage"), createSupabaseServerClient()]);
  const { data } = await db.rpc("admin_calendar_sync_status");
  const status = statusSchema.safeParse(data);

  return <div className="max-w-5xl space-y-6">
    <Button asChild variant="outline" size="sm"><Link href="/admin/church-calendar">Back to Church Calendar</Link></Button>
    <PageHeader title="Website calendar check" description="See which approved event dates are ready for the church website. This page shows a preview only." />
    {!status.success ? <p role="status" className="rounded-xl border bg-card p-4">We couldn’t load the results. Please try again in a few minutes.</p> : <>
      {canRun ? <form action={runPublicationPreview}>
        <Button type="submit">Check event dates</Button>
      </form> : null}
      {query.result === "complete" ? <p role="status">Check finished. Review the results below.</p> : null}
      {query.result === "error" ? <p role="alert">We couldn’t finish the check. Try again in a few minutes.</p> : null}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(labels).map(([key, label]) => <div key={key} className="rounded-xl border bg-card p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-xl font-semibold">{status.data.counts[key as keyof typeof labels] ?? 0}</dd>
        </div>)}
      </dl>
      <section aria-labelledby="recent-publication" className="space-y-3">
        <h2 id="recent-publication" className="text-lg font-semibold">Recent checks</h2>
        {status.data.recent.length ? <ul className="divide-y rounded-xl border bg-card">
          {status.data.recent.map(job => <li key={job.id} className="flex flex-wrap items-baseline justify-between gap-2 p-4">
            <div>
              <p className="font-medium">{job.operation === "publish" ? "Add date to website" : "Remove date from website"} · {labels[job.status]}</p>
              <p className="text-sm text-muted-foreground">Event date <time dateTime={job.local_start_date}>{job.local_start_date}</time></p>
              {job.error_code ? <p className="text-sm text-muted-foreground">{reasons[job.error_code]}</p> : null}
            </div>
            <p className="text-sm text-muted-foreground">{job.attempts} {job.attempts === 1 ? "attempt" : "attempts"}</p>
          </li>)}
        </ul> : <p className="rounded-xl border bg-card p-4 text-muted-foreground">There are no event dates to review yet.</p>}
      </section>
    </>}
  </div>;
}
