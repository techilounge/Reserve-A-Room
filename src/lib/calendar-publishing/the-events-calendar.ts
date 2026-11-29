import { tzOffset } from "@date-fns/tz";

import { addDaysToLocalDate, isLocalDate, toLocalParts } from "@/lib/datetime";
import type { PublicCalendarEvent } from "@/lib/public-calendar/types";
import { syncCorrelation, type CalendarPublisher } from "./publisher";

const endpoint = "/wp-json/tribe/events/v1/events";
const dayMs = 86_400_000;

function localTimestamp(value: string, timezone: string) {
  const ms = Date.parse(value);
  const local = toLocalParts(value, timezone);
  const offsetDifference = Math.abs(tzOffset(timezone, new Date(ms + dayMs)) - tzOffset(timezone, new Date(ms - dayMs)));
  if (offsetDifference && [-1, 1].some(direction => {
    const alternative = toLocalParts(new Date(ms + direction * offsetDifference * 60_000), timezone);
    return alternative.date === local.date && alternative.time === local.time;
  })) throw new Error("WordPress cannot disambiguate this local time");
  if (ms % 1000 !== 0) throw new Error("WordPress requires whole seconds");
  const seconds = new Date(ms).getUTCSeconds().toString().padStart(2, "0");
  return `${local.date} ${local.time}:${seconds}`;
}

function dates(event: PublicCalendarEvent) {
  if (Date.parse(event.ends_at) <= Date.parse(event.starts_at)) throw new Error("Invalid date range");
  if (!event.all_day) return {
    start_date: localTimestamp(event.starts_at, event.timezone),
    end_date: localTimestamp(event.ends_at, event.timezone),
  };
  if (!isLocalDate(event.local_start_date) || !isLocalDate(event.local_end_date) || event.local_end_date <= event.local_start_date) {
    throw new Error("Invalid all-day range");
  }
  const start = toLocalParts(event.starts_at, event.timezone);
  const end = toLocalParts(event.ends_at, event.timezone);
  if (start.date !== event.local_start_date || end.date !== event.local_end_date || start.time !== "00:00" || end.time !== "00:00") {
    throw new Error("All-day boundaries disagree with the event timezone");
  }
  return {
    start_date: `${event.local_start_date} 00:00:00`,
    end_date: `${addDaysToLocalDate(event.local_end_date, -1)} 23:59:59`,
  };
}

// Both fields are plain text in Reserve-A-Room. Encode WordPress markup and
// shortcode delimiters before placing them in a WordPress content field.
function plainText(value: string) {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "[": "&#91;", "]": "&#93;" };
  return value.replace(/[&<>"'[\]]/g, character => entities[character]);
}

export const theEventsCalendarPreview: CalendarPublisher = {
  prepare(job) {
    if (job.calendar !== "events") throw new Error("Unsupported WordPress calendar");
    const ref = job.external_ref;
    if (ref !== null && (!/^[1-9]\d*$/.test(ref) || !Number.isSafeInteger(Number(ref)))) {
      throw new Error("Invalid WordPress event ID");
    }
    const correlation = `rar-${syncCorrelation(job).slice(0, 40)}`;
    const path = ref ? `${endpoint}/${ref}` : endpoint;
    if (job.operation === "withdraw") {
      return ref ? { operation: "unpublish", path, body: { status: "draft" } } : { operation: "no_remote_record", correlation };
    }
    const event = job.occurrence;
    if (!event || !event.uid.startsWith(`${job.event_id}-${job.occurrence_id}@`)) throw new Error("Public occurrence unavailable");
    return {
      operation: ref ? "update" : "create",
      path,
      body: {
        ...(!ref ? { slug: correlation } : {}),
        title: plainText(event.title),
        description: plainText(event.description ?? ""),
        status: "publish",
        timezone: event.timezone,
        all_day: event.all_day,
        ...dates(event),
      },
    };
  },
};
