import { helpImageResponse } from "@/lib/help/image-response";

export async function GET(_request: Request, { params }: RouteContext<"/calendar-plan/[planId]/help-image/[name]">) {
  const { planId, name } = await params;
  return helpImageResponse(name, planId);
}
