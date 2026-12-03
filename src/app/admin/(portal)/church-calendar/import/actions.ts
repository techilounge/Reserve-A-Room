"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { hasPermission } from "@/lib/auth/guards";
import { IMPORT_MAX_BYTES, parseCalendarCsv } from "@/lib/calendar-import/csv";
import { importPreview, importSummary, type ImportState } from "@/lib/calendar-import/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function handleCalendarImport(form: FormData): Promise<ImportState> {
  if (!(await hasPermission("calendar.import"))) {
    return { stage: "upload", error: "Sign in as an administrator to import events." };
  }
  try {
    const supabase = await createSupabaseServerClient();
    if (form.get("intent") === "confirm") {
      const batch = z.uuid().safeParse(form.get("batch"));
      if (!batch.success) return { stage: "upload", error: "This preview is unavailable. Upload the file again." };
      const { data, error } = await supabase.rpc("calendar_import_confirm", { p_batch_id: batch.data });
      if (error) return { stage: "upload", error: error.code === "RAR10" ? error.message : "We couldn’t finish the import. Upload the file again to check which events are already on the calendar." };
      const summary = importSummary.parse(data);
      revalidatePath("/admin/church-calendar");
      revalidatePath("/admin/calendar-submissions");
      return { stage: "complete", summary };
    }

    const cycle = z.uuid().safeParse(form.get("cycle"));
    const year = form.get("year");
    if (!cycle.success || typeof year !== "string" || !/^\d{4}$/.test(year)) {
      return { stage: "upload", error: "Choose a planning cycle and year." };
    }
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".csv")) {
      return { stage: "upload", error: "Choose a CSV file. In Excel, save your spreadsheet as CSV UTF-8 first." };
    }
    if (file.size > IMPORT_MAX_BYTES) {
      return { stage: "upload", error: "This file is larger than 650 KB. Split it into smaller files and keep the headings in each." };
    }
    let rows;
    try {
      let contents: string;
      try {
        contents = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw new Error("Save your spreadsheet as CSV UTF-8 and upload it again.");
      }
      rows = parseCalendarCsv(contents);
    } catch (error) {
      return { stage: "upload", error: error instanceof Error ? error.message : "We couldn’t read this CSV file." };
    }
    const { data, error } = await supabase.rpc("calendar_import_preview", { p_cycle_id: cycle.data, p_year: Number(year), p_rows: rows });
    if (error) return { stage: "upload", error: error.code === "RAR10" ? error.message : "We couldn’t check the file against the calendar. Try again in a moment." };
    return { stage: "review", preview: importPreview.parse(data) };
  } catch {
    return { stage: "upload", error: "We couldn’t load the import. Try again in a moment." };
  }
}
