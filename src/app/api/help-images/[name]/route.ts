import { helpImageResponse } from "@/lib/help/image-response";

export async function GET(_request: Request, { params }: RouteContext<"/api/help-images/[name]">) {
  const { name } = await params;
  return helpImageResponse(name);
}
