import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const services = vi.hoisted(() => ({
  readPublicSyncFeed: vi.fn(),
  readPublicTimezone: vi.fn(),
}));

vi.mock("@/lib/public-calendar/data", () => services);

describe("external calendar subscription release switch", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED", undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("blocks both public feeds by default without reading calendar data", async () => {
    const [{ GET: ics }, { GET: json }] = await Promise.all([
      import("@/app/api/calendar/public.ics/route"),
      import("@/app/api/calendar/public.json/route"),
    ]);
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

  it("only advertises the subscription guide when opt-in is enabled", async () => {
    const { articlesFor } = await import("@/lib/help/access");
    expect(articlesFor("visitor").map(article => article.id))
      .toContain("get-event-on-church-calendar");
    expect(articlesFor("visitor").map(article => article.id))
      .not.toContain("follow-church-calendar");

    vi.resetModules();
    vi.stubEnv("PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED", "true");
    const { articlesFor: articlesWithSubscriptions } = await import("@/lib/help/access");
    expect(articlesWithSubscriptions("visitor").map(article => article.id))
      .toContain("follow-church-calendar");
  });
});
