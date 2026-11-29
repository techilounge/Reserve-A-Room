"use client";

import { useSyncExternalStore } from "react";

import { AlertCircle } from "lucide-react";

import { PLANNER_BEARER_PATTERN } from "@/lib/calendar-planning/invitation-link";

import { openPlannerInvitation } from "./actions";
import { PlannerSubmitButton } from "./planner-submit-button";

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
    <p role="status" className="text-muted-foreground">Loading your invitation…</p>
    <noscript><p>Turn on JavaScript in your browser, then reopen the invitation from your email.</p></noscript>
  </>;
  if (!PLANNER_BEARER_PATTERN.test(token)) {
    return <div role="alert" className="flex gap-3 rounded-xl border border-warning-border bg-warning-soft p-4 text-sm text-warning-soft-foreground">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-1">
        <p className="font-semibold">This invitation link is incomplete.</p>
        <p>Open your latest invitation email and select <strong>Open your invitation</strong>. If you still see this message, ask the church office for a new link.</p>
      </div>
    </div>;
  }

  return <form action={openPlannerInvitation}>
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="grant" value={grant} />
      <input type="hidden" name="token" value={token} />
      <PlannerSubmitButton label="Open my ministry plan" pendingLabel="Checking your invitation…" />
    </form>;
}
