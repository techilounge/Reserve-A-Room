"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { assertPermission } from "@/lib/auth/guards";
import { calendarLocalToInstant } from "@/lib/calendar-planning/datetime";
import { newPlannerGrant, newPlannerToken } from "@/lib/calendar-planning/token";
import { deliverQueuedSystemEmails } from "@/lib/email/system-outbox";
import { getServerEnv } from "@/lib/env/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const BASE = "/admin/church-calendar/setup";
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function finish(form: FormData, message: string, error = false, result?: { cycle?: string; plan?: string; tone?: "notice" | "warning" }): never {
  const cycle = result?.cycle ?? str(form, "returnCycle");
  const plan = result?.plan ?? str(form, "returnPlan");
  const section = str(form, "returnTab");
  const query = new URLSearchParams();
  if (section === "resources" || (section === "create" && error)) query.set("tab", section);
  if (uuid.test(cycle)) query.set("cycle", cycle);
  if (uuid.test(plan)) query.set("plan", plan);
  query.set(error ? "error" : result?.tone ?? "message", message);
  query.set("noticeId", crypto.randomUUID());
  revalidatePath(BASE);
  redirect(`${BASE}?${query}`);
}

export async function saveCycle(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const id = str(form, "id");
  const supabase = await createSupabaseServerClient();
  const settings = await supabase.rpc("get_admin_settings");
  if (settings.error || !settings.data?.timezone) finish(form, "The application timezone is unavailable. Try again.", true);
  const timezone = settings.data.timezone;
  if (str(form, "timezone") !== timezone) finish(form, "The application timezone changed. Refresh the page and check the times before saving.", true);
  const opens = calendarLocalToInstant(str(form, "opens"), timezone);
  const deadline = calendarLocalToInstant(str(form, "deadline"), timezone);
  if ((id && !uuid.test(id)) || !opens || !deadline) finish(form, "Enter valid dates and times in the church time zone.", true);
  const { data, error } = await supabase.rpc("save_calendar_cycle", {
    p_id: (id || null) as unknown as string, p_name: str(form, "name"), p_start_date: str(form, "start"),
    p_end_date: str(form, "end"), p_opens_at: opens, p_deadline: deadline, p_instructions: str(form, "instructions"),
    p_expected_timezone: timezone,
  });
  if (error?.message === "Application timezone changed; reload before saving.") {
    finish(form, "The application timezone changed. Refresh the page and check the times before saving.", true);
  }
  if (error) finish(form, "Could not save the cycle. Check the dates, three-year limit, and cycle status.", true);
  finish(form, "Planning cycle saved.", false, { cycle: data ?? undefined });
}

export async function transitionCycle(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const id = str(form, "id");
  const status = str(form, "status");
  const reason = str(form, "reason");
  if (!uuid.test(id) || !["open", "review", "finalized", "archived"].includes(status)) finish(form, "Invalid cycle transition.", true);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("transition_calendar_cycle", { p_id: id, p_status: status, p_reason: reason });
  if (error) finish(form, "Could not change the cycle status. Reopening requires a reason of at least three characters.", true);
  finish(form, "Planning cycle status updated.");
}

export async function addMinistry(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const cycle = str(form, "cycle"); const ministry = str(form, "ministry");
  if (!uuid.test(cycle) || !uuid.test(ministry)) finish(form, "Choose a cycle and ministry.", true);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("add_calendar_ministry", { p_cycle_id: cycle, p_ministry_id: ministry });
  if (error) finish(form, "Could not add this ministry. It may already participate or the cycle may be closed.", true);
  finish(form, "Ministry added to the cycle.", false, { plan: data ?? undefined });
}

export async function copyPriorPlan(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const source=str(form,"source"); const target=str(form,"target");
  if (!uuid.test(source) || !uuid.test(target)) finish(form, "Choose valid source and destination plans.",true);
  const {data,error}=await (await createSupabaseServerClient()).rpc("calendar_copy_prior_plan",{p_source:source,p_target:target});
  if (error) finish(form, "Could not copy the prior plan. Check the ministry, cycle dates, and destination status.",true);
  finish(form, `${data} event(s) copied as drafts. Planners must enter and confirm dates and review rooms and resources.`);
}

export async function removeMinistry(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const plan = str(form, "plan");
  if (!uuid.test(plan)) finish(form, "Choose a valid ministry plan.", true);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_calendar_ministry", { p_plan_id: plan });
  if (error) finish(form, "Could not remove this ministry. Refresh and check that the cycle is open or in draft.", true);
  finish(form, "Ministry removed. Its planner invitations and sessions have been revoked.");
}

function checkPlannerInvitationSetup(form: FormData) {
  if ((getServerEnv().CALENDAR_PLAN_LINK_SECRET?.length ?? 0) >= 32) return;
  console.error("[calendar-invitations] CALENDAR_PLAN_LINK_SECRET is missing or too short");
  finish(form, "We can’t send planner invitations right now. Please contact the site administrator.", true);
}

async function sendPlannerInvitation(form: FormData, deliveryId: string, replaced: boolean) {
  const delivery = deliverQueuedSystemEmails({ entityId: deliveryId, limit: 1 }).catch(() => {
    console.error("[calendar-invitations] could not check delivery", deliveryId);
    return null;
  });
  let cancelWait: (() => void) | undefined;
  const result = await Promise.race([
    delivery,
    new Promise<undefined>(resolve => {
      const timer = setTimeout(resolve, 2500);
      cancelWait = () => clearTimeout(timer);
    }),
  ]);
  cancelWait?.();

  // Keep the same attempt running if the reply takes longer than the toast can wait.
  if (result === undefined) after(async () => { await delivery; });
  if (result?.sent) {
    finish(form, replaced ? "Invitation resent. Ask the planner to use the new link." : "Invitation sent.");
  }

  const saved = replaced ? "Invitation replaced." : "Invitation created.";
  if (result?.failed || result?.skipped) {
    finish(form, `${saved} The email couldn’t be sent. Check the email status below.`, false, { tone: "warning" });
  }
  finish(form, `${saved} Check the email status below.`, false, { tone: "notice" });
}

export async function invitePlanner(form: FormData) {
  await assertPermission("churchCalendar.manage");
  checkPlannerInvitationSetup(form);
  const plan = str(form, "plan");
  if (!uuid.test(plan)) finish(form, "Choose a valid ministry plan.", true);
  const grant = newPlannerGrant();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("invite_calendar_planner", {
    p_plan_id: plan, p_grant_id: grant.id, p_name: str(form, "name"), p_email: str(form, "email"),
    p_phone: str(form, "phone"), p_label: str(form, "label"), p_token_hash: grant.hash, p_token_seed: grant.seed,
  });
  if (error || !data) finish(form, "We couldn’t send the invitation. Check the contact details and planning deadline. Each ministry can have up to five active planners.", true);
  await sendPlannerInvitation(form, data, false);
}

export async function rotatePlanner(form: FormData) {
  await assertPermission("churchCalendar.manage");
  checkPlannerInvitationSetup(form);
  const id = str(form, "id"); const version = Number(str(form, "version"));
  if (!uuid.test(id) || !Number.isSafeInteger(version) || version < 1) finish(form, "Invalid invitation.", true);
  const token = newPlannerToken(id, version + 1);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("rotate_calendar_invitation", {
    p_grant_id: id, p_expected_version: version, p_token_hash: token.hash, p_token_seed: token.seed,
  });
  if (error || !data) finish(form, "Could not replace the invitation. Refresh and check that it remains active.", true);
  await sendPlannerInvitation(form, data, true);
}

export async function revokePlanner(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const id = str(form, "id");
  if (!uuid.test(id)) finish(form, "Invalid invitation.", true);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("revoke_calendar_planner", { p_grant_id: id });
  if (error) finish(form, "Could not revoke this invitation. Refresh and check the cycle status.", true);
  finish(form, "Planner access revoked.");
}

export async function saveResource(form: FormData) {
  await assertPermission("churchCalendar.manage");
  const id = str(form, "id"); const quantity = Number(str(form, "quantity"));
  if ((id && !uuid.test(id)) || !Number.isSafeInteger(quantity) || quantity < 1) finish(form, "Enter a valid resource and quantity.", true);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_calendar_resource", {
    p_id: (id || null) as unknown as string, p_name: str(form, "name"), p_category: str(form, "category"),
    p_quantity: quantity, p_active: form.get("active") === "on", p_description: str(form, "description"),
    p_private_notes: str(form, "notes"),
  });
  if (error?.message === "Quantity is below existing confirmed allocations.") finish(form, "The quantity cannot be lower than existing confirmed allocations.", true);
  if (error) finish(form, "Could not save the resource. Check its name, category, and quantity.", true);
  finish(form, "Calendar resource saved.");
}
