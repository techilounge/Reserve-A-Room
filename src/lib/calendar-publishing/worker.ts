import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { syncJob } from "./publisher";
import { theEventsCalendarPreview } from "./the-events-calendar";

const claimIdentity = z.object({ id: z.uuid(), lease: z.uuid() });

export async function runCalendarSyncPreview() {
  const db = createSupabaseServiceClient();
  const { error: stageError } = await db.rpc("stage_calendar_sync_jobs", { p_limit: 50 });
  if (stageError) throw new Error("Could not queue calendar previews");
  const { data, error } = await db.rpc("claim_calendar_sync_jobs", { p_limit: 20 });
  if (error || !Array.isArray(data)) throw new Error("Could not claim calendar previews");

  let failures = 0;
  for (const claim of data) {
    const identity = claimIdentity.safeParse(claim);
    if (!identity.success) { failures++; continue; }
    const parsed = syncJob.safeParse(claim);
    let outcome = "invalid_occurrence";
    let fingerprint: string | undefined;
    if (parsed.success) {
      if (parsed.data.provider !== "the-events-calendar") outcome = "unsupported_provider";
      else {
        try {
          const preview = theEventsCalendarPreview.prepare(parsed.data);
          fingerprint = createHash("sha256").update(JSON.stringify(preview)).digest("hex");
          outcome = "previewed";
        } catch {
          // Persist only the classified error. The provider payload is never logged.
        }
      }
    }
    const { error: finishError } = await db.rpc("finish_calendar_sync_preview", {
      p_id: identity.data.id, p_lease: identity.data.lease,
      p_outcome: outcome, p_fingerprint: fingerprint,
    });
    if (finishError) failures++;
  }
  if (failures) throw new Error("Some calendar previews could not be recorded and will become eligible when the lease expires");
}
