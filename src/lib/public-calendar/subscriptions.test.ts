import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as ics } from "@/app/api/calendar/public.ics/route";
import { GET as json } from "@/app/api/calendar/public.json/route";
import { articlesFor } from "@/lib/help/access";

vi.mock("server-only", () => ({}));

const services = vi.hoisted(() => ({
  readPublicSyncFeed: vi.fn(),
  readPublicTimezone: vi.fn(),
}));

vi.mock("@/lib/public-calendar/data", () => services);

describe("external calendar subscription release switch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED", undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("blocks both public feeds by default without reading calendar data", async () => {
    const responses = await Promise.all([
      ics(new Request("https://example.org/api/calendar/public.ics")),
      json(new Request("https://example.org/api/calendar/public.json")),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(services.readPublicTimezone).not.toHaveBeenCalled();
    expect(services.readPublicSyncFeed).not.toHaveBeenCalled();
  });

  it("keeps the public calendar guide and omits the subscription guide by default", () => {
    const guides = articlesFor("visitor").map(article => article.id);
    expect(guides).toContain("get-event-on-church-calendar");
    expect(guides).not.toContain("follow-church-calendar");
  });
});
