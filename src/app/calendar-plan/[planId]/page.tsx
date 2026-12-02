import { AlertCircle, BookOpen, CalendarDays, LogOut, MailOpen } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { BrandLockup } from "@/components/brand/brand";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { PLANNER_BEARER_PATTERN } from "@/lib/calendar-planning/invitation-link";
import { hashPlannerBearer } from "@/lib/calendar-planning/token";
import type { LocalDate } from "@/lib/datetime";
import { LEGAL_DOCUMENT_VERSIONS } from "@/lib/legal";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { cn } from "@/lib/utils";

import { signOutPlanner } from "./actions";
import { PlannerInvitationForm } from "./invitation-form";
import { InvitationReturnHint, PlannerSupport, PlanningAgreement, PlanningAvailability, PlanningDates } from "./planner-access";
import { type PlannerPortal, PlannerWorkspace } from "./planner-workspace";

export const metadata: Metadata = { title: "Church Calendar Planning", robots: { index: false, follow: false } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = {
  contact_name: string; ministry_name: string; cycle_name: string; start_date: LocalDate;
  end_date: LocalDate; deadline: string; instructions: string | null; timezone: string;
};
type Policy = { enabled: boolean; accepted: boolean; privacy_version: string | null; terms_version: string | null };

const planErrors: Record<string, string> = {
  consent: "We couldn’t save your agreement. Review the documents and try again.",
  submit: "We couldn’t submit your plan. Try again or contact the church office.",
  save: "We couldn’t save that change. Try again or contact the church office.",
  notready: "Complete the dates, times, and repeat details for each event before submitting your plan.",
  copyreview: "Open each copied event, save its new dates, then confirm that you reviewed them before submitting.",
  unavailableSelection: "A selected room, resource, or ministry is unavailable. Edit the event and remove that selection before submitting.",
  stale: "This event changed or is no longer editable. Review the latest version before trying again.",
  dst: "A selected local time does not exist because the clocks move forward. Change that time before submitting.",
  occurrenceLimit: "An event cannot have more than 1,200 dates. Shorten its schedule before submitting.",
  noOccurrences: "A repeating schedule has no dates in its selected range. Review the repeat settings.",
  override: "To change the quantity for one date, first request that resource on the main event form. You can also remove the change for that date.",
  signout: "We couldn’t sign you out. Please try again.",
  invalid: "That invitation couldn’t be opened. You’re still signed in to the ministry plan shown below.",
  unavailable: "We couldn’t check that invitation. You’re still signed in to the ministry plan shown below.",
};

export default async function PlannerInvitationPage({ params, searchParams }: {
  params: Promise<{ planId: string }>;
  searchParams: Promise<{ grant?: string; token?: string; error?: string; signedOut?: string; submitted?: string; eventSaved?: string }>;
}) {
  const [{ planId }, search] = await Promise.all([params, searchParams]);
  const planPath = `/calendar-plan/${planId}`;
  const validPlan = UUID.test(planId);
  const invitationGrant = validPlan && typeof search.grant === "string" && UUID.test(search.grant) ? search.grant : null;
  const legacyToken = typeof search.token === "string" && PLANNER_BEARER_PATTERN.test(search.token) ? search.token : undefined;
  const session = (await cookies()).get("calendar_planner")?.value;
  const hasSession = validPlan && session && PLANNER_BEARER_PATTERN.test(session);
  let context: Context | null = null;
  let policyAccepted: boolean | null = null;
  let portal: PlannerPortal | null = null;
  let conflictEvents: Set<string> | null = null;
  let loadFailed = false;

  if (hasSession && !invitationGrant && !search.token) {
    const supabase = createSupabaseServiceClient();
    const args = { p_plan_id: planId, p_session_hash: hashPlannerBearer(session) };
    const sessionResult = await supabase.rpc("calendar_planner_session_context", args);
    context = sessionResult.data as Context | null;
    loadFailed = !!sessionResult.error;
    if (context) {
      const policyResult = await supabase.rpc("calendar_planner_policy_status", args);
      loadFailed = !!policyResult.error;
      const status = policyResult.data as Policy | null;
      if (status?.enabled && status.privacy_version === LEGAL_DOCUMENT_VERSIONS.privacy && status.terms_version === LEGAL_DOCUMENT_VERSIONS.terms) {
        policyAccepted = status.accepted;
        if (policyAccepted) {
          const portalResult = await supabase.rpc("calendar_planner_portal", args);
          portal = portalResult.data as PlannerPortal | null;
          loadFailed = !portal;
          if (portal?.revision) {
            const { data } = await supabase.rpc("calendar_planner_conflicts", args);
            if (data) conflictEvents = new Set(data.map(conflict => conflict.event_id));
          }
        }
      }
    }
  }

  const error = typeof search.error === "string" && Object.hasOwn(planErrors, search.error) ? planErrors[search.error] : null;
  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
          <BrandLockup subtitle="Stonehill SDA Church" />
          <div className="flex flex-wrap items-center gap-1">
            {context ? <Button asChild size="sm" variant="ghost">
              <Link href={`${planPath}/help`}><BookOpen aria-hidden /> Planner Help Center</Link>
            </Button> : null}
            {!invitationGrant && hasSession ? <form action={signOutPlanner}>
              <input type="hidden" name="plan" value={planId} />
              <Button type="submit" size="sm" variant="ghost"><LogOut aria-hidden /> Sign out</Button>
            </form> : null}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className={cn("mx-auto min-w-0 px-4 pt-7 pb-4 sm:px-6", context ? "max-w-6xl sm:pt-10" : "max-w-xl sm:pt-16")}>
        {context ? <>
          <section className="rounded-2xl border border-border bg-hero px-5 py-6 text-hero-foreground sm:px-8 sm:py-8">
            <p className="mb-2 flex items-center gap-2 text-sm font-medium"><CalendarDays className="size-4 shrink-0 text-highlight" aria-hidden /> Church Calendar Planning</p>
            <h1 className="break-words text-3xl font-semibold sm:text-4xl">{context.cycle_name}</h1>
            <p className="mt-3 break-words">Welcome, {context.contact_name}. You’re planning for <strong>{context.ministry_name}</strong>.</p>
          </section>
          {error ? <p role="alert" className="mt-4 rounded-xl border border-danger-border bg-danger-soft p-4 text-sm text-danger-soft-foreground">{error}</p> : null}
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0">
              {portal ? <PlannerWorkspace plan={planId} portal={portal} timezone={context.timezone} conflictEvents={conflictEvents} submitted={search.submitted === "1"} eventSaved={typeof search.eventSaved === "string" ? search.eventSaved : undefined} />
                : policyAccepted === false ? <PlanningAgreement plan={planId} />
                : <PlanningAvailability path={planPath} unavailable={loadFailed} />}
            </div>
            <div className="min-w-0 space-y-4">
              <PlanningDates start={context.start_date} end={context.end_date} deadline={context.deadline} timezone={context.timezone} />
              {context.instructions ? <section aria-labelledby="planning-instructions" className="rounded-2xl border bg-card p-5 sm:p-6">
                <h2 id="planning-instructions" className="text-lg font-semibold">Instructions from the church office</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{context.instructions}</p>
              </section> : null}
            </div>
          </div>
        </> : (
          <section className="space-y-5 rounded-2xl border border-t-4 border-t-highlight bg-card p-5 shadow-sm sm:p-8" aria-labelledby="invitation-heading">
            <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              {invitationGrant || search.signedOut ? <MailOpen aria-hidden /> : <AlertCircle aria-hidden />}
            </div>
            {invitationGrant ? <>
              <h1 id="invitation-heading" className="text-2xl font-semibold sm:text-3xl">Open your planning invitation</h1>
              <p className="text-muted-foreground">Use this private invitation to sign in to your ministry’s Church Calendar plan.</p>
              <PlannerInvitationForm plan={planId} grant={invitationGrant} legacyToken={legacyToken} />
            </> : search.signedOut ? <>
              <h1 id="invitation-heading" className="text-2xl font-semibold sm:text-3xl">You are signed out</h1>
              <InvitationReturnHint />
              <Button asChild size="lg" variant="outline"><Link href="/calendar">View the Church Calendar</Link></Button>
            </> : <>
              <h1 id="invitation-heading" className="text-2xl font-semibold sm:text-3xl">Planning access unavailable</h1>
              <p className="text-muted-foreground">{search.error === "unavailable" || loadFailed
                ? "We couldn’t check your planning access right now. Wait a few minutes, then reopen the link from your email."
                : "Planning may not be open yet, or your invitation may have expired or been replaced."}</p>
              <InvitationReturnHint />
              {search.error === "unavailable" || loadFailed ? null : <p className="text-sm text-muted-foreground">If you’re using the latest link, ask the church office to check whether planning is open.</p>}
            </>}
          </section>
        )}
        {!context || portal || policyAccepted === false ? <PlannerSupport /> : null}
      </main>
    </>
  );
}
