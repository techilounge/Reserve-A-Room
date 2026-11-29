import "server-only";

import { render } from "@react-email/render";
import { Resend } from "resend";

import {
  buildSystemEmail,
  isSystemEmailEvent,
  type AdminFirstLoginEmailData,
  type CalendarPlannerEmailData,
  type CalendarEventNoticeEmailData,
  type CalendarPlanNoticeEmailData,
  type CalendarReminderEmailData,
  type RecurringRequestEmailData,
  type RecurringSeriesEmailData,
  type RecurringSeriesStaffEmailData,
} from "@/emails/system-templates";
import { getAppUrl, getPublicAppUrl } from "@/lib/app-url";
import { plannerInvitationUrl } from "@/lib/calendar-planning/invitation-link";
import { derivePlannerToken } from "@/lib/calendar-planning/token";
import { formatPhone } from "@/lib/format";
import {
  formatLongDate,
  formatTimeRange,
  normalizeTime,
  formatInstant,
  type LocalDate,
} from "@/lib/datetime";
import { getServerEnv, isProductionDeployment } from "@/lib/env/server";
import { recurrenceRuleFromStorage, recurrenceRuleLabel } from "@/lib/recurrence/preview";
import type { MonthlyOrdinal, Weekday } from "@/lib/recurrence/types";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

import { formatFrom } from "./address";
import { calendarNoticeIdempotencyKey, calendarNoticeRetrySafe } from "./calendar-notice-retry";

type Outcome = "sent" | "failed" | "skipped";
type Service = ReturnType<typeof createSupabaseServiceClient>;

type SystemEmailContext = {
  email_id: string;
  recipient: string;
  event_type: string;
  attempt_count: number;
  payload: { accepted_at?: string; calendar_notice?: { action: string; event_title?: string; ministry: string; cycle: string; revision: number; reason: string | null; created_at: string;
    occurrence_start?: string | null; occurrence_end?: string | null; occurrence_timezone?: string | null } };
  settings: {
    app_name: string;
    church_name: string;
    contact_email: string | null;
    contact_phone: string | null;
    email_sender_name: string | null;
    timezone: string;
  };
  series: {
    id: string;
    frequency: string;
    interval_count: number;
    weekdays: Weekday[];
    weekday: Weekday | null;
    month_ordinals: MonthlyOrdinal[];
    month_ordinal: MonthlyOrdinal | null;
    day_of_month: number | null;
    month_of_year: number | null;
    start_date: LocalDate;
    end_date: LocalDate | null;
    local_start_time: string;
    local_end_time: string;
    requester_first_name: string;
    requester_last_name: string;
    requester_email: string;
    requester_phone: string;
    purpose: string;
    estimated_attendance: number;
  } | null;
  ministry_name: string | null;
  recurring_request: {
    reference_code: string;
    preferred_start_date: LocalDate;
    local_start_time: string;
    local_end_time: string;
    recurrence_description: string;
    requester_first_name: string;
    purpose: string;
    estimated_attendance: number;
  } | null;
  room: { name: string; capacity: number } | null;
  user: {
    id: string;
    full_name: string;
    email: string;
    role: "admin" | "super_admin";
    invitation_accepted_at: string | null;
  } | null;
  occurrences: { occurrence_date: LocalDate }[];
};

export async function deliverQueuedSystemEmails(options: { entityId?: string; limit?: number } = {}) {
  const supabase = createSupabaseServiceClient();
  const { data: ids, error } = await supabase.rpc("claim_system_emails", {
    p_limit: options.limit ?? 20,
    p_entity_id: options.entityId,
  });
  if (error) throw error;

  const totals: Record<Outcome, number> = { sent: 0, failed: 0, skipped: 0 };
  for (const id of ids ?? []) totals[await deliverOne(supabase, id)] += 1;
  return totals;
}

async function deliverOne(supabase: Service, id: string): Promise<Outcome> {
  let outcome: { status: Outcome; providerId?: string; error?: string };
  let context: SystemEmailContext | null = null;
  try {
    const { data, error } = await supabase.rpc("system_email_context", { p_email_id: id });
    if (error) throw error;
    context = data as SystemEmailContext | null;
    outcome = await send(supabase, id, context);
  } catch (error) {
    if (context?.event_type === "calendar_planner_invited") {
      // Provider/rendering errors may contain the private invitation URL.
      console.error("[system-email] calendar invitation delivery failed", id);
      outcome = { status: "failed", error: "Unexpected error while sending. Check server configuration." };
    } else {
      console.error("[system-email] delivery failed", id, error);
      outcome = { status: "failed", error: error instanceof Error ? error.message : "Unexpected error while sending." };
    }
  }

  const { error } = await supabase.rpc("complete_system_email", {
    p_id: id,
    p_status: outcome.status,
    p_provider_message_id: outcome.providerId,
    p_error: outcome.error,
  });
  if (error) console.error("[system-email] could not record result", id, error);
  return outcome.status;
}

async function send(supabase: Service, id: string, ctx: SystemEmailContext | null): Promise<{ status: Outcome; providerId?: string; error?: string }> {
  if (!ctx) return { status: "failed", error: "The email context no longer exists." };
  if (!isSystemEmailEvent(ctx.event_type)) return { status: "failed", error: `Unknown system email type: ${ctx.event_type}` };

  const appUrl = getAppUrl().origin;
  const brand = {
    appUrl,
    logoUrl: new URL("/branding/stonehill-logo-dark.png", getPublicAppUrl()).href,
    appName: ctx.settings.app_name,
    churchName: ctx.settings.church_name,
    contactEmail: ctx.settings.contact_email,
    contactPhone: ctx.settings.contact_phone,
  };
  let emailData:
    | RecurringSeriesEmailData
    | RecurringSeriesStaffEmailData
    | RecurringRequestEmailData
    | AdminFirstLoginEmailData
    | CalendarPlannerEmailData
    | CalendarEventNoticeEmailData
    | CalendarPlanNoticeEmailData
    | CalendarReminderEmailData;
  if (ctx.event_type === "calendar_planner_invited") {
    const { data: invitation, error: invitationError } = await supabase.rpc("calendar_invitation_context", { p_email_id: id });
    if (invitationError) throw invitationError;
    if (!invitation) return { status: "skipped", error: "This invitation is no longer active." };
    const details = invitation as {
      grant_id: string; plan_reference: string; version: number; seed: string; contact_name: string;
      ministry_name: string; cycle_name: string; opens_at: string; deadline: string; created_at: string;
    };
    // Resend deduplicates for a limited time. Never retry an uncertain old
    // delivery beyond that window; the administrator can issue a fresh link.
    if (ctx.attempt_count > 1 && Date.now() - new Date(details.created_at).getTime() >= 23 * 60 * 60 * 1000) {
      return { status: "failed", error: "Delivery is too old to retry safely. Replace and resend the invitation." };
    }
    const token = derivePlannerToken(details.grant_id, details.version, details.seed);
    emailData = { ...brand, contactName: details.contact_name, ministryName: details.ministry_name,
      cycleName: details.cycle_name, opensAt: formatInstant(details.opens_at, ctx.settings.timezone),
      deadline: formatInstant(details.deadline, ctx.settings.timezone),
      invitationUrl: plannerInvitationUrl(appUrl, details.plan_reference, details.grant_id, token) };
  } else if (ctx.event_type === "calendar_plan_reminder") {
    const {data,error}=await supabase.rpc("calendar_reminder_context", {p_email_id:id});
    if (error) throw error;
    if (!data) return {status:"skipped",error:"This planning reminder is no longer current."};
    const reminder=data as {contact_name:string;ministry:string;cycle:string;deadline:string;kind:string;created_at:string};
    if (!calendarNoticeRetrySafe(reminder.created_at,ctx.attempt_count)) return {status:"failed",error:"Delivery is too old to retry safely."};
    emailData={...brand,contactName:reminder.contact_name,ministry:reminder.ministry,cycle:reminder.cycle,
      deadline:formatInstant(reminder.deadline,ctx.settings.timezone),overdue:reminder.kind === "overdue"};
  } else if (ctx.event_type === "calendar_event_approved" || ctx.event_type === "calendar_event_replaced" || ctx.event_type === "calendar_event_cancelled" || ctx.event_type === "calendar_event_occurrence_cancelled") {
    const notice = ctx.payload.calendar_notice;
    if (!notice || !notice.event_title || !notice.ministry || !notice.cycle || !Number.isInteger(notice.revision)
      || !Number.isFinite(Date.parse(notice.created_at)) || ctx.event_type !== `calendar_event_${notice.action}`) {
      return { status: "failed", error: "The calendar notification context is invalid." };
    }
    if (ctx.event_type === "calendar_event_occurrence_cancelled" && (!notice.occurrence_start || !notice.occurrence_end || !notice.occurrence_timezone)) {
      return { status: "failed", error: "The cancelled date is unavailable." };
    }
    if (!calendarNoticeRetrySafe(notice.created_at,ctx.attempt_count)) {
      return { status: "failed", error: "Delivery is too old to retry safely. Contact the church office." };
    }
    emailData = { ...brand,eventTitle:notice.event_title,ministry:notice.ministry,cycle:notice.cycle,
      revision:notice.revision,reason:notice.reason,
      ...(notice.occurrence_start && notice.occurrence_end && notice.occurrence_timezone ? {
        occurrenceRange:`${formatInstant(notice.occurrence_start,notice.occurrence_timezone)} – ${formatInstant(notice.occurrence_end,notice.occurrence_timezone)} (${notice.occurrence_timezone})`,
      } : {}) };
  } else if (ctx.event_type === "calendar_plan_submitted" || ctx.event_type === "calendar_plan_changes_requested") {
    const notice = ctx.payload.calendar_notice;
    if (!notice || !notice.ministry || !notice.cycle || !Number.isInteger(notice.revision)
      || !Number.isFinite(Date.parse(notice.created_at)) || ctx.event_type !== `calendar_plan_${notice.action}`) {
      return { status: "failed", error: "The calendar plan notification context is invalid." };
    }
    if (!calendarNoticeRetrySafe(notice.created_at,ctx.attempt_count)) {
      return { status: "failed", error: "Delivery is too old to retry safely. Contact the church office." };
    }
    emailData = { ...brand,ministry:notice.ministry,cycle:notice.cycle,revision:notice.revision,reason:notice.reason };
  } else if (ctx.event_type === "admin_first_login") {
    if (!ctx.user) return { status: "failed", error: "The administrator email context no longer exists." };
    emailData = {
      ...brand,
      fullName: ctx.user.full_name,
      email: ctx.user.email,
      role: ctx.user.role === "super_admin" ? "Super Admin" : "Admin",
      acceptedAt: formatInstant(
        ctx.user.invitation_accepted_at ?? ctx.payload.accepted_at ?? new Date(),
        ctx.settings.timezone,
      ),
      usersUrl: `${appUrl}/admin/users`,
    };
  } else if (ctx.event_type === "recurring_request_received") {
    if (!ctx.recurring_request || !ctx.room) {
      return { status: "failed", error: "The recurring request email context no longer exists." };
    }
    emailData = {
      ...brand,
      requesterFirstName: ctx.recurring_request.requester_first_name,
      referenceCode: ctx.recurring_request.reference_code,
      roomName: ctx.room.name,
      preferredStartDate: formatLongDate(ctx.recurring_request.preferred_start_date),
      preferredTime: formatTimeRange(
        normalizeTime(ctx.recurring_request.local_start_time),
        normalizeTime(ctx.recurring_request.local_end_time),
      ),
      recurrenceDescription: ctx.recurring_request.recurrence_description,
      purpose: ctx.recurring_request.purpose,
      estimatedAttendance: ctx.recurring_request.estimated_attendance,
    };
  } else if (ctx.event_type === "recurring_series_staff_created") {
    if (!ctx.series || !ctx.room) return { status: "failed", error: "The recurring series email context no longer exists." };
    const rule = recurrenceRuleFromStorage(ctx.series);
    const shown = ctx.occurrences.slice(0, 12).map((occurrence) => formatLongDate(occurrence.occurrence_date));
    if (ctx.occurrences.length > shown.length) shown.push(`…and ${ctx.occurrences.length - shown.length} more`);
    emailData = {
      ...brand,
      roomName: ctx.room.name,
      requesterName: `${ctx.series.requester_first_name} ${ctx.series.requester_last_name}`.trim(),
      requesterEmail: ctx.series.requester_email,
      requesterPhone: formatPhone(ctx.series.requester_phone),
      ministry: ctx.ministry_name,
      purpose: ctx.series.purpose,
      estimatedAttendance: ctx.series.estimated_attendance,
      schedule: `${rule ? recurrenceRuleLabel(rule) : "Recurring schedule"}, ${formatTimeRange(normalizeTime(ctx.series.local_start_time), normalizeTime(ctx.series.local_end_time))}`,
      starts: formatLongDate(ctx.series.start_date),
      ends: ctx.series.end_date ? formatLongDate(ctx.series.end_date) : "After one year or 50 instances",
      occurrenceCount: ctx.occurrences.length,
      occurrenceSummary: shown.join("\n"),
      capacityWarning:
        ctx.series.estimated_attendance > ctx.room.capacity
          ? `Expected attendance (${ctx.series.estimated_attendance}) is more than ${ctx.room.name}'s capacity of ${ctx.room.capacity}.`
          : null,
      seriesUrl: `${appUrl}/admin/reservation-series/${ctx.series.id}`,
    };
  } else {
    if (!ctx.series || !ctx.room) return { status: "failed", error: "The recurring series email context no longer exists." };
    const rule = recurrenceRuleFromStorage(ctx.series);
    const shown = ctx.occurrences.slice(0, 12).map((occurrence) => formatLongDate(occurrence.occurrence_date));
    if (ctx.occurrences.length > shown.length) shown.push(`…and ${ctx.occurrences.length - shown.length} more`);
    emailData = {
      ...brand,
      requesterFirstName: ctx.series.requester_first_name,
      roomName: ctx.room.name,
      schedule: `${rule ? recurrenceRuleLabel(rule) : "Recurring schedule"}, ${formatTimeRange(normalizeTime(ctx.series.local_start_time), normalizeTime(ctx.series.local_end_time))}`,
      starts: formatLongDate(ctx.series.start_date),
      ends: ctx.series.end_date ? formatLongDate(ctx.series.end_date) : "After one year or 50 instances",
      occurrenceCount: ctx.occurrences.length,
      occurrenceSummary: shown.join("\n"),
    };
  }
  const built = buildSystemEmail(ctx.event_type, emailData);
  const [html, text] = await Promise.all([render(built.element), render(built.element, { plainText: true })]);

  const env = getServerEnv();
  const from = env.RESEND_FROM_EMAIL ? formatFrom(ctx.settings.email_sender_name, env.RESEND_FROM_EMAIL) : null;
  if (!env.RESEND_API_KEY || !from) {
    const problem = "Email delivery is not configured (RESEND_API_KEY and RESEND_FROM_EMAIL).";
    if (isProductionDeployment()) return { status: "failed", error: problem };
    if (ctx.event_type === "calendar_planner_invited") {
      console.info(`[system-email] skipped (${problem}); invitation link withheld from logs.`);
    } else {
      console.info(`[system-email] skipped (${problem})\n  to: ${ctx.recipient}\n  subject: ${built.subject}\n${text}`);
    }
    return { status: "skipped" };
  }

  const { data: sent, error: sendError } = await new Resend(env.RESEND_API_KEY).emails.send(
    {
      from,
      to: [ctx.recipient],
      subject: built.subject,
      html,
      text,
      replyTo: env.RESEND_REPLY_TO ?? ctx.settings.contact_email ?? undefined,
    },
    { idempotencyKey: ctx.event_type === "calendar_planner_invited" ? `calendar-invitation-${id}` :
      (ctx.event_type.startsWith("calendar_event_") || ctx.event_type.startsWith("calendar_plan_")) ? calendarNoticeIdempotencyKey(id) : `system-email-log-${id}-${ctx.attempt_count}` },
  );
  if (sendError || !sent) return { status: "failed", error: ctx.event_type === "calendar_planner_invited"
    ? "The invitation could not be delivered. Check the email provider and replace the invitation if needed."
    : sendError?.message ?? "Resend returned no message id." };
  return { status: "sent", providerId: sent.id };
}
