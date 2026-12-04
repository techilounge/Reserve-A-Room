import { z } from "zod";

export const CALENDAR_IMPORT_PATH = "/admin/church-calendar/import";
export const importOptions = z.object({
  timezone: z.string(),
  cycles: z.array(z.object({ id: z.uuid(), name: z.string(), start_date: z.iso.date(), end_date: z.iso.date() })),
  ministries: z.array(z.string()),
  rooms: z.array(z.string()),
});
export type ImportOptions = z.infer<typeof importOptions>;

const eventPreview = z.object({
  title: z.string().nullable(),
  key: z.string().optional(),
  ministry: z.string().optional(),
  start_date: z.iso.date().optional(),
  end_date: z.iso.date().optional(),
  all_day: z.boolean().optional(),
  start_time: z.string().nullish(),
  end_time: z.string().nullish(),
  location_type: z.enum(["church", "offsite", "virtual", "tbd"]).optional(),
  location: z.string().nullish(),
  rooms: z.array(z.string()).optional(),
  attendance: z.number().optional(),
  visibility: z.enum(["public", "internal"]).optional(),
  description: z.string().nullish(),
  public_description: z.string().nullish(),
});
const batch = z.object({ id: z.uuid(), cycle: z.string(), year: z.number().int() });
export const importPreview = batch.extend({
  timezone: z.string(),
  rows: z.array(z.object({
    row: z.number().int(),
    data: eventPreview,
    decision: z.enum(["create", "update", "skip", "invalid", "conflict"]),
    message: z.string(),
  })),
});
export type ImportPreview = z.infer<typeof importPreview>;

export const importSummary = batch.extend({
  created: z.number().int(),
  updated: z.number().int(),
  skipped: z.number().int(),
  failed: z.number().int(),
  rows: z.array(z.object({
    row: z.number().int(),
    title: z.string().nullable(),
    status: z.enum(["created", "updated", "skipped", "failed"]),
    message: z.string(),
    submission_id: z.uuid().nullable(),
  })),
});
export type ImportSummary = z.infer<typeof importSummary>;

export type ImportState =
  | { stage: "upload"; error?: string }
  | { stage: "review"; preview: ImportPreview }
  | { stage: "complete"; summary: ImportSummary };
