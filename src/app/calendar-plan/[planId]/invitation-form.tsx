"use client";

import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { PLANNER_BEARER_PATTERN } from "@/lib/calendar-planning/invitation-link";

import { openPlannerInvitation } from "./actions";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function readKey() {
  return new URLSearchParams(window.location.hash.slice(1)).get("key") ?? "";
}

export function PlannerInvitationForm({ plan, grant, legacyToken }: {
  plan: string; grant: string; legacyToken?: string;
}) {
  const fragmentKey = useSyncExternalStore(subscribe, readKey, () => null);
  const token = legacyToken ?? fragmentKey;

  if (token === null) return <>
    <p role="status">Loading your invitation…</p>
    <noscript><p>Turn on JavaScript in your browser, then reopen the invitation from your email.</p></noscript>
  </>;
  if (!PLANNER_BEARER_PATTERN.test(token)) {
    return <p role="alert">This invitation link is incomplete. Open it from your latest email. If it still doesn’t work, ask the church office for a new invitation.</p>;
  }

  return <>
    <p>Select Continue to open your ministry’s plan.</p>
    <form action={openPlannerInvitation}>
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="grant" value={grant} />
      <input type="hidden" name="token" value={token} />
      <Button type="submit">Continue</Button>
    </form>
  </>;
}
