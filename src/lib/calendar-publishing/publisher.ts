import { createHash } from "node:crypto";
import { z } from "zod";

import { publicCalendarEvent } from "@/lib/public-calendar/types";

export const syncJob = z.object({
  id: z.uuid(),
  destination: z.string().min(1),
  provider: z.string().min(1),
  calendar: z.string().min(1),
  lease: z.uuid(),
  operation: z.enum(["publish", "withdraw"]),
  event_id: z.uuid(),
  occurrence_id: z.uuid(),
  sequence: z.number().int().nonnegative(),
  external_ref: z.string().nullable(),
  occurrence: publicCalendarEvent.nullable(),
});

export type SyncJob = z.infer<typeof syncJob>;
export type CalendarPreview =
  | { operation: "create" | "update" | "unpublish"; path: string; body: Record<string, unknown> }
  | { operation: "no_remote_record"; correlation: string };

/** Phase 10 adapters describe requests. There is no transport or credential input. */
export interface CalendarPublisher {
  prepare(job: SyncJob): CalendarPreview;
}

export function syncCorrelation(job: Pick<SyncJob, "destination" | "event_id" | "occurrence_id">): string {
  return createHash("sha256").update(JSON.stringify([job.destination, job.event_id, job.occurrence_id])).digest("hex");
}
