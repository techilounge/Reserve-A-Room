import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { after, deliver, redirect, rpc } = vi.hoisted(() => ({
  after: vi.fn(),
  deliver: vi.fn(),
  redirect: vi.fn((url: string): never => { throw new Error(url); }),
  rpc: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/auth/guards", () => ({ assertPermission: vi.fn() }));
vi.mock("@/lib/calendar-planning/token", () => ({
  newPlannerToken: () => ({ seed: "test-seed", hash: "test-hash" }),
}));
vi.mock("@/lib/email/system-outbox", () => ({ deliverQueuedSystemEmails: deliver }));
vi.mock("@/lib/env/server", () => ({ getServerEnv: () => ({ CALENDAR_PLAN_LINK_SECRET: "x".repeat(32) }) }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc }) }));

import { rotatePlanner } from "@/app/admin/(portal)/(super)/church-calendar/actions";

const grant = "00000000-0000-4000-8000-000000000001";
const delivery = "00000000-0000-4000-8000-000000000002";
const noDelivery = { sent: 0, failed: 0, skipped: 0 };

function resend() {
  const form = new FormData();
  form.set("id", grant);
  form.set("version", "1");
  return rotatePlanner(form);
}

function feedback() {
  const url = redirect.mock.calls.at(-1)?.[0];
  if (!url) throw new Error("Expected a redirect to Calendar Setup");
  return new URL(url, "https://example.test").searchParams;
}

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: delivery, error: null });
});

afterEach(() => vi.useRealTimers());

it("shows a success toast when the new invitation is accepted by the email provider", async () => {
  deliver.mockResolvedValue({ ...noDelivery, sent: 1 });

  await expect(resend()).rejects.toThrow();

  expect(deliver).toHaveBeenCalledExactlyOnceWith({ entityId: delivery, limit: 1 });
  expect(feedback().get("message")).toBe("Invitation resent. Ask the planner to use the new link.");
  expect(after).not.toHaveBeenCalled();
});

it.each(["failed", "skipped"] as const)("keeps a %s send distinct from successful replacement", async (outcome) => {
  deliver.mockResolvedValue({ ...noDelivery, [outcome]: 1 });

  await expect(resend()).rejects.toThrow();

  expect(feedback().get("warning")).toContain("Invitation replaced. The email couldn’t be sent.");
  expect(feedback().has("message")).toBe(false);
});

it("shows a neutral confirmation and keeps the same send running if delivery is slow", async () => {
  vi.useFakeTimers();
  const pending = Promise.withResolvers<typeof noDelivery>();
  deliver.mockReturnValue(pending.promise);

  const redirected = expect(resend()).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(2500);
  await redirected;

  expect(feedback().get("notice")).toBe("Invitation replaced. Check the email status below.");
  const continueDelivery = after.mock.calls[0]?.[0];
  expect(continueDelivery).toBeTypeOf("function");
  pending.resolve({ ...noDelivery, sent: 1 });
  await continueDelivery();
  expect(deliver).toHaveBeenCalledTimes(1);
});
