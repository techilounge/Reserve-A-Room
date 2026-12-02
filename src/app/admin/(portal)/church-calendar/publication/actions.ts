"use server";

import { redirect } from "next/navigation";

import { assertPermission } from "@/lib/auth/guards";
import { runCalendarSyncPreview } from "@/lib/calendar-publishing/worker";

export async function runPublicationPreview() {
  await assertPermission("churchCalendar.manage");
  try {
    await runCalendarSyncPreview();
  } catch {
    console.error("[calendar-publication] Could not finish the dry-run batch");
    redirect("/admin/church-calendar/publication?result=error");
  }
  redirect("/admin/church-calendar/publication?result=complete");
}
