import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { hasPermission, requireStaffPage } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { runPublicationPreview } from "./actions";

export const metadata: Metadata = { title: "Calendar publication preview" };

const labels = {
  queued: "Queued", leased: "In progress", previewed: "Previewed", superseded: "Superseded",
  failed: "Failed", uncertain: "Needs review",
} as const;
const reasons = {
  invalid_occurrence: "This occurrence could not be represented safely in the website calendar.",
  unsupported_provider: "There is no preview adapter for this calendar.",
  transient: "Temporary processing failure.",
  lease_expired: "The worker stopped responding before completing the preview.",
  ambiguous_create: "The website event could not be identified with certainty.",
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
    <PageHeader title="Calendar publication preview" description="Check whether approved public dates can be prepared for the church website. Dry runs record results here without publishing." />
    {!status.success ? <p role="status" className="rounded-xl border bg-card p-4">Calendar publication status is unavailable.</p> : <>
      {canRun ? <form action={runPublicationPreview}>
        <Button type="submit">Run preview batch</Button>
      </form> : null}
      {query.result === "complete" ? <p role="status">Preview batch finished. The queue below includes any remaining work.</p> : null}
      {query.result === "error" ? <p role="alert">The preview batch could not finish. Try again in a few minutes.</p> : null}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(labels).map(([key, label]) => <div key={key} className="rounded-xl border bg-card p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-xl font-semibold">{status.data.counts[key as keyof typeof labels] ?? 0}</dd>
        </div>)}
      </dl>
      <section aria-labelledby="recent-publication" className="space-y-3">
        <h2 id="recent-publication" className="text-lg font-semibold">Recent preview jobs</h2>
        {status.data.recent.length ? <ul className="divide-y rounded-xl border bg-card">
          {status.data.recent.map(job => <li key={job.id} className="flex flex-wrap items-baseline justify-between gap-2 p-4">
            <div>
              <p className="font-medium">{job.operation === "publish" ? "Publish occurrence" : "Withdraw occurrence"} · {labels[job.status]}</p>
              <p className="text-sm text-muted-foreground">Occurrence date <time dateTime={job.local_start_date}>{job.local_start_date}</time></p>
              {job.error_code ? <p className="text-sm text-muted-foreground">{reasons[job.error_code]}</p> : null}
            </div>
            <p className="text-sm text-muted-foreground">{job.attempts} {job.attempts === 1 ? "attempt" : "attempts"}</p>
          </li>)}
        </ul> : <p className="rounded-xl border bg-card p-4 text-muted-foreground">No approved public dates have been queued for preview yet.</p>}
      </section>
    </>}
  </div>;
}
