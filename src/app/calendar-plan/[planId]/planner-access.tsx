import { CalendarDays, CircleCheck, CircleHelp, Clock3, ExternalLink, FileText, Mail, RefreshCw } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { loadCatalog } from "@/lib/data/catalog";
import { formatInstant, formatMediumDate, type LocalDate } from "@/lib/datetime";
import { LEGAL_DOCUMENT_VERSIONS } from "@/lib/legal";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

import { acceptPlannerPolicies } from "./actions";
import { PlannerSubmitButton } from "./planner-submit-button";

export async function PlannerSupport({ inline = false }: { inline?: boolean }) {
  const catalog = await loadCatalog();
  const email = catalog.ok ? catalog.catalog.settings.contactEmail?.trim() : null;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground", !inline && "justify-center px-2 py-5")}>
      <CircleHelp className="size-4" aria-hidden />
      {inline ? null : <span>Need help?</span>}
      <a className="font-medium text-foreground underline underline-offset-4" href={email ? `mailto:${email}` : site.churchWebsite}>
        Contact the church office
      </a>
    </div>
  );
}

export function PlanningDates({ start, end, deadline, timezone }: {
  start: LocalDate; end: LocalDate; deadline: string; timezone: string;
}) {
  return (
    <aside aria-labelledby="planning-dates" className="h-fit rounded-2xl border bg-card p-5 sm:p-6">
      <h2 id="planning-dates" className="text-lg font-semibold">Important dates</h2>
      <dl className="mt-4 space-y-4 text-sm">
        <div className="relative border-b pb-4 pl-7">
          <Clock3 className="absolute top-0.5 left-0 size-4 text-gold-text" aria-hidden />
          <dt className="font-semibold">Plan due</dt>
          <dd className="mt-1 text-muted-foreground">
            <time dateTime={deadline}>{formatInstant(deadline, timezone, "MMM d, yyyy 'at' h:mm a")} {timezone === "America/Chicago" ? "Central Time" : formatInstant(deadline, timezone, "zzz")}</time>
          </dd>
        </div>
        <div className="relative pl-7">
          <CalendarDays className="absolute top-0.5 left-0 size-4 text-gold-text" aria-hidden />
          <dt className="font-semibold">Dates you can plan events for</dt>
          <dd className="mt-1 text-muted-foreground"><time dateTime={start}>{formatMediumDate(start)}</time> – <time dateTime={end}>{formatMediumDate(end)}</time></dd>
        </div>
      </dl>
    </aside>
  );
}

export function PlanningAvailability({ path, unavailable }: { path: string; unavailable: boolean }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-7" aria-labelledby="planning-availability">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success-soft-foreground">
        <CircleCheck className="size-4" aria-hidden /> Invitation confirmed
      </span>
      <h2 id="planning-availability" className="text-xl font-semibold sm:text-2xl">
        {unavailable ? "We couldn’t load your planning form" : "The planning form isn’t available yet"}
      </h2>
      <p className="max-w-prose text-muted-foreground">
        {unavailable
          ? "Your invitation still works. Check again in a few minutes. If the problem continues, contact the church office."
          : "You’re signed in. The church office needs to make the form available before you can add events. You can return using the same invitation email."}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
        <form action={path} method="get">
          <Button type="submit" size="lg" variant="outline" className="w-full sm:w-auto"><RefreshCw aria-hidden /> Check again</Button>
        </form>
        <PlannerSupport inline />
      </div>
    </section>
  );
}

export function PlanningAgreement({ plan }: { plan: string }) {
  return (
    <section className="rounded-2xl border bg-card p-5 sm:p-7" aria-labelledby="planning-agreement">
      <h2 id="planning-agreement" className="text-xl font-semibold sm:text-2xl">Before you start planning</h2>
      <p className="mt-2 text-muted-foreground">Read and accept these two documents to start adding events for your ministry.</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {[{ href: "/privacy", title: "Privacy Policy" }, { href: "/terms", title: "Terms of Service" }].map(({ href, title }) => (
          <Link key={href} href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <FileText className="size-4 shrink-0" aria-hidden /> {title} <ExternalLink className="ml-auto size-3.5 shrink-0" aria-hidden />
            <span className="sr-only"> (opens in a new tab)</span>
          </Link>
        ))}
      </div>
      <form action={acceptPlannerPolicies} className="mt-5 space-y-4">
        <input type="hidden" name="plan" value={plan} />
        <input type="hidden" name="privacyVersion" value={LEGAL_DOCUMENT_VERSIONS.privacy} />
        <input type="hidden" name="termsVersion" value={LEGAL_DOCUMENT_VERSIONS.terms} />
        <label className="flex min-h-11 items-start gap-3 rounded-lg bg-muted p-3 text-sm">
          <input type="checkbox" name="accept" value="yes" required className="mt-0.5 size-4 shrink-0 accent-primary" />
          I agree to the Privacy Policy and Terms of Service.
        </label>
        <PlannerSubmitButton label="Agree and start planning" pendingLabel="Getting your plan ready…" />
      </form>
    </section>
  );
}

export function InvitationReturnHint() {
  return <p className="flex items-start gap-2 text-sm text-muted-foreground">
    <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
    Use the latest invitation email to return to your plan.
  </p>;
}
