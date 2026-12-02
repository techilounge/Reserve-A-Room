import "server-only";

import { cookies } from "next/headers";

import { getStaffSession } from "@/lib/auth/session";
import { hashPlannerBearer } from "@/lib/calendar-planning/token";
import { arePublicCalendarSubscriptionsEnabled } from "@/lib/env/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { helpArticles } from "./articles";
import type { HelpArticle } from "./types";

type HelpReader = "visitor" | "planner" | "admin" | "super_admin";

export function articlesFor(reader: HelpReader): readonly HelpArticle[] {
  return helpArticles.filter(({ audience, id }) => {
    if (id === "follow-church-calendar" && !arePublicCalendarSubscriptionsEnabled()) return false;
    if (reader === "admin") return audience === "staff";
    if (reader === "super_admin") return audience === "staff" || audience === "super_admin";
    return audience === reader;
  });
}

export async function hasPlannerHelpAccess(planId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) return false;
  const session = (await cookies()).get("calendar_planner")?.value;
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session)) return false;
  const { data, error } = await createSupabaseServiceClient().rpc("calendar_planner_session_context", {
    p_plan_id: planId,
    p_session_hash: hashPlannerBearer(session),
  });
  return !error && Boolean(data);
}

function includesScreenshot(reader: HelpReader, name: string) {
  return articlesFor(reader).some(({ steps }) => steps.some(({ screenshot }) => screenshot === name));
}

export async function canViewHelpScreenshot(name: string, planId?: string) {
  if (planId) return includesScreenshot("planner", name) && await hasPlannerHelpAccess(planId);
  if (includesScreenshot("visitor", name)) return true;
  const session = await getStaffSession();
  return session.status === "staff" && includesScreenshot(session.profile.role, name);
}
