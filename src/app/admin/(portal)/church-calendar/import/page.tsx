import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireStaffPage } from "@/lib/auth/guards";
import { CALENDAR_IMPORT_PATH, importOptions } from "@/lib/calendar-import/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { CalendarImportFlow } from "./calendar-import-flow";

export const metadata: Metadata = { title: "Import Church Calendar events" };

export default async function CalendarImportPage() {
  const profile = await requireStaffPage(CALENDAR_IMPORT_PATH);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("calendar_import_options");
  const options = importOptions.safeParse(data);
  const needsSetup = error?.code === "PGRST202" || error?.code === "42883";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Import Church Calendar events"
        description="Add a year’s events from one spreadsheet. Review each row before adding it to the staff calendar."
        actions={<Button asChild variant="outline"><Link href="/admin/church-calendar"><ArrowLeft aria-hidden /> Church Calendar</Link></Button>}
      />
      {options.success ? <CalendarImportFlow options={options.data} canSetUp={profile.role === "super_admin"} /> : (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-5">
          {needsSetup
            ? "Calendar import needs a database update on this site before it can be used."
            : "The import tool couldn’t load. Try again in a few minutes or contact the site administrator."}
        </p>
      )}
    </div>
  );
}
