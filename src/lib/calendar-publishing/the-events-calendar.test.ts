import { describe, expect, it } from "vitest";

import type { PublicCalendarEvent } from "@/lib/public-calendar/types";
import type { SyncJob } from "./publisher";
import { recoverWordPressCreate } from "./reconcile";
import { theEventsCalendarPreview } from "./the-events-calendar";

const event_id = "00000000-0000-4000-8000-000000000001";
const occurrence_id = "00000000-0000-4000-8000-000000000002";
const event: PublicCalendarEvent = {
  uid: `${event_id}-${occurrence_id}@reservearoom.stonehillchurch.org`,
  title: "Public & approved", description: "<iframe> [shortcode]", location: "Online",
  starts_at: "2027-03-14T06:00:00Z", ends_at: "2027-03-15T05:00:00Z",
  local_start_date: "2027-03-14", local_end_date: "2027-03-15",
  timezone: "America/Chicago", all_day: true, sequence: 1, last_modified: "2027-01-01T00:00:00Z",
};
const job: SyncJob = {
  id: crypto.randomUUID(), lease: crypto.randomUUID(), destination: "church-website-preview",
  provider: "the-events-calendar", calendar: "events", operation: "publish", sequence: 1,
  event_id, occurrence_id, external_ref: null, occurrence: event,
};
const prepare = theEventsCalendarPreview.prepare;

describe("The Events Calendar dry-run mapping", () => {
  it("encodes only allowlisted public text and keeps an opaque create marker stable across revisions", () => {
    const preview = prepare({ ...job, occurrence: Object.assign({}, event, { internal_notes: "never exported" }) });
    expect(preview).toEqual({ operation: "create", path: "/wp-json/tribe/events/v1/events", body: {
      slug: expect.stringMatching(/^rar-[a-f0-9]{40}$/), title: "Public &amp; approved",
      description: "&lt;iframe&gt; &#91;shortcode&#93;", status: "publish", timezone: "America/Chicago",
      all_day: true, start_date: "2027-03-14 00:00:00", end_date: "2027-03-14 23:59:59",
    } });
    expect(prepare({ ...job, sequence: 3, lease: crypto.randomUUID() })).toEqual(preview);
    expect(prepare({ ...job, destination: "another-destination" })).not.toEqual(preview);
  });

  it("preserves multi-day all-day boundaries through fall DST", () => {
    expect(prepare({ ...job, occurrence: {
      ...event, starts_at: "2027-11-06T05:00:00Z", ends_at: "2027-11-09T06:00:00Z",
      local_start_date: "2027-11-06", local_end_date: "2027-11-09",
    } })).toMatchObject({ body: { start_date: "2027-11-06 00:00:00", end_date: "2027-11-08 23:59:59" } });
  });

  it.each([ ["2027-01-14T01:00:00Z", "2027-01-14T02:00:00Z", "2027-01-13"], ["2027-07-15T00:00:00Z", "2027-07-15T01:00:00Z", "2027-07-14"] ])(
    "keeps a timed event at the same local time on %s", (starts_at, ends_at, date) => {
      expect(prepare({ ...job, external_ref: "42", occurrence: { ...event, starts_at, ends_at, all_day: false } })).toMatchObject({
        operation: "update", path: "/wp-json/tribe/events/v1/events/42",
        body: { start_date: `${date} 19:00:00`, end_date: `${date} 20:00:00`, all_day: false },
      });
    },
  );

  it("holds an ambiguous fall-back instant for review instead of shifting it", () => {
    expect(() => prepare({ ...job, occurrence: { ...event, all_day: false,
      starts_at: "2027-11-07T07:30:00Z", ends_at: "2027-11-07T08:30:00Z",
    } })).toThrow(/disambiguate/);
  });

  it("withdraws only a mapped record and rejects path-like references", () => {
    const withdrawal = { ...job, operation: "withdraw", occurrence: null } as const;
    expect(prepare(withdrawal)).toMatchObject({ operation: "no_remote_record" });
    expect(prepare({ ...withdrawal, external_ref: "42" })).toEqual({ operation: "unpublish", path: "/wp-json/tribe/events/v1/events/42", body: { status: "draft" } });
    expect(() => prepare({ ...withdrawal, external_ref: "../1" })).toThrow(/event ID/);
  });
});

describe("positive-only WordPress recovery", () => {
  const expected = { slug: "rar-fixture", author: 31, title: "Event", timezone: "America/Chicago", all_day: false,
    start_date: "2027-11-08 10:00:00", end_date: "2027-11-08 11:00:00" };
  const match = { ...expected, id: 44 };
  it("recovers a unique complete match by owner, slug and payload", () => {
    expect(recoverWordPressCreate(expected, [match, { ...match, slug: "another-event" }], true)).toBe(44);
  });
  it("keeps ambiguous, incomplete and negative searches uncertain", () => {
    expect(recoverWordPressCreate(expected, [], true)).toBeNull();
    expect(recoverWordPressCreate(expected, [match], false)).toBeNull();
    expect(recoverWordPressCreate(expected, [match, { ...match, id: 45, slug: "rar-fixture-2" }], true)).toBeNull();
    expect(recoverWordPressCreate(expected, [{ ...match, author: 32 }], true)).toBeNull();
    expect(recoverWordPressCreate(expected, [{ ...match, start_date: "2027-11-08 09:00:00" }], true)).toBeNull();
  });
});
