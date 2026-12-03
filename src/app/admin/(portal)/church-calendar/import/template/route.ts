import { calendarCsvTemplate } from "@/lib/calendar-import/csv";
import { CALENDAR_IMPORT_PATH } from "@/lib/calendar-import/types";
import { requireStaffPage } from "@/lib/auth/guards";

export async function GET(request: Request) {
  await requireStaffPage(CALENDAR_IMPORT_PATH);
  const rawYear = new URL(request.url).searchParams.get("year");
  const year = Number(rawYear);
  if (!rawYear || !/^\d{4}$/.test(rawYear) || year < 2000 || year > 9998) {
    return new Response("Choose a planning year before downloading the template.", { status: 400 });
  }
  return new Response(calendarCsvTemplate(year), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="church-calendar-${year}-template.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
