import { getAppUrl } from "@/lib/app-url";
import { readPublicSyncFeed } from "@/lib/public-calendar/data";
import { createPublicIcal } from "@/lib/public-calendar/ical";
import { calendarFailure, disabledCalendarSubscriptionResponse, publicRange, revalidatedResponse } from "@/lib/public-calendar/request";

export const dynamic="force-dynamic";
export async function GET(request:Request) {
  const disabled = disabledCalendarSubscriptionResponse();
  if (disabled) return disabled;
  try {
    const {from,to}=await publicRange(new URL(request.url));
    const data=await readPublicSyncFeed(from,to,5000);
    if (data.has_more) return Response.json({error:"Too many events. Choose a shorter date range."},{status:413,headers:{"Cache-Control":"no-store"}});
    return revalidatedResponse(request,createPublicIcal(data.events,getAppUrl().origin),"text/calendar; charset=utf-8");
  } catch (error) { return calendarFailure(error); }
}
