import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { asRole, CHURCH_TZ, createRoom, createStaff, createTestDb, insertReservation, localTime } from "./support/db";

type CsvRow = Record<string, string | number>;
type Preview = { id: string; rows: { row: number; decision: string; message: string }[] };
type Summary = { created: number; updated: number; skipped: number; failed: number; rows: { submission_id: string | null }[] };

let db: PGlite;
let owner: string;
let admin: string;
let cycle: string;
let day: string;
let year: number;
let ministry: { id: string; name: string };
let room: string;
let roomName: string;

beforeAll(async () => {
  db = await createTestDb();
  owner = await createStaff(db, "super_admin");
  admin = await createStaff(db, "admin");
  ({ rows: [{ day }] } = await db.query<{ day: string }>(
    "select ((now() at time zone $1)::date + 12)::text as day", [CHURCH_TZ],
  ));
  year = Number(day.slice(0, 4));
  ({ rows: [{ id: cycle }] } = await asRole(db, "authenticated", tx => tx.query<{ id: string }>(
    "select public.save_calendar_cycle(null, 'Annual spreadsheet test', current_date, current_date + 365, now() - interval '1 day', now() + interval '30 days', '') as id",
  ), owner));
  await asRole(db, "authenticated", tx => tx.query("select public.transition_calendar_cycle($1,'open',null)", [cycle]), owner);
  ({ rows: [ministry] } = await db.query<{ id: string; name: string }>("select id,name from public.ministries where active order by name limit 1"));
  room = await createRoom(db, { slug: "import-test-room" });
  ({ rows: [{ name: roomName }] } = await db.query<{ name: string }>("select name from public.rooms where id=$1", [room]));
});

afterAll(async () => { await db?.close(); });

function row(number: number, values: CsvRow = {}): CsvRow {
  return {
    row: number, key: `offsite-${number}`, title: `Offsite event ${number}`, ministry: ministry.name,
    location_type: "offsite", location: "Test conference center", start_date: day, all_day: "yes",
    ...values,
  };
}

async function preview(rows: CsvRow[], actor = admin) {
  return (await asRole(db, "authenticated", tx => tx.query<{ value: Preview }>(
    "select public.calendar_import_preview($1,$2,$3::jsonb) as value", [cycle, year, JSON.stringify(rows)],
  ), actor)).rows[0].value;
}

async function confirm(id: string, actor = admin) {
  return (await asRole(db, "authenticated", tx => tx.query<{ value: Summary }>(
    "select public.calendar_import_confirm($1) as value", [id],
  ), actor)).rows[0].value;
}

describe("staff Church Calendar spreadsheet import", () => {
  it("keeps import records private and rejects non-staff", async () => {
    await expect(asRole(db, "anon", tx => tx.query("select public.calendar_import_options()"))).rejects.toMatchObject({ code: "42501" });
    await expect(asRole(db, "authenticated", tx => tx.query("select * from private.calendar_import_batches"), admin)).rejects.toMatchObject({ code: "42501" });
    const disabled = await createStaff(db, "admin", { active: false });
    await expect(preview([row(9)], disabled)).rejects.toThrow();
  });

  it("previews valid, duplicate, conflicting, and invalid rows before any events are saved", async () => {
    await insertReservation(db, { roomId: room, startAt: await localTime(db, 12, "11:00"), endAt: await localTime(db, 12, "12:00") });
    const input = [
      row(10),
      row(11, { key: "offsite-10" }),
      row(12, { ministry: "Missing ministry" }),
      row(13, { location_type: "church", location: "", all_day: "no", start_time: "11:00", end_time: "12:00", rooms: roomName, attendance: "10" }),
    ];
    const checked = await preview(input);
    expect(checked.rows.map(item => item.decision)).toEqual(["create", "skip", "invalid", "conflict"]);
    expect(checked.rows[3].message).toContain("overlaps");
    expect((await db.query("select id from public.ministry_calendar_plans where import_key is not null")).rows).toHaveLength(0);
    await expect(confirm(checked.id, owner)).rejects.toMatchObject({ code: "RAR10" });
    const receipt = await confirm(checked.id);
    expect(receipt).toMatchObject({ created: 1, updated: 0, skipped: 2, failed: 1 });
    expect(await confirm(checked.id)).toEqual(receipt);
    expect((await preview([input[0]])).rows[0].decision).toBe("skip");
    const entries = await asRole(db, "authenticated", tx => tx.query(
      "select title,status from public.calendar_master_entries_with_occupancy($1,$1)", [day],
    ), admin);
    expect(entries.rows).toContainEqual({ title: "Offsite event 10", status: "proposed" });
  });

  it("keeps planner participation separate and revises an event through native staff approval", async () => {
    const next = (await db.query<{ date: string }>(
      "select (case when extract(year from $1::date+1)=$2 then $1::date+1 else $1::date-1 end)::text as date", [day, year],
    )).rows[0].date;
    const original = row(20, { start_date: next, visibility: "public", title: "Community concert" });
    const first = await confirm((await preview([original])).id);
    expect(first.created).toBe(1);
    const revised = await confirm((await preview([{ ...original, title: "Updated community concert" }])).id);
    expect(revised.updated).toBe(1);
    const current = (await db.query<{ plan_id: string; event_id: string; plan_revision: number; submitted_by_grant: string | null; submitted_by_staff: string }>(
      `select e.plan_id,s.event_id,s.plan_revision,s.submitted_by_grant,s.submitted_by_staff
         from public.calendar_event_submissions s join public.calendar_events e on e.id=s.event_id
         where s.id=$1`, [revised.rows[0].submission_id],
    )).rows[0];
    expect(current).toMatchObject({ plan_revision: 2, submitted_by_grant: null, submitted_by_staff: admin });
    const planner = (await asRole(db, "authenticated", tx => tx.query<{ id: string }>(
      "select public.add_calendar_ministry($1,$2) as id", [cycle, ministry.id],
    ), owner)).rows[0].id;
    expect(planner).not.toBe(current.plan_id);
    await expect(asRole(db, "authenticated", tx => tx.query(
      "select public.invite_calendar_planner($1,$2,'Planner','planner@example.org',null,'primary',$3,$4)",
      [current.plan_id, crypto.randomUUID(), "11".repeat(32), "22".repeat(16)],
    ), owner)).rejects.toThrow(/do not have planner invitations/);

    const visibleEvents = () => asRole(db, "anon", async tx => (await tx.query<{ value: { events: { title: string }[] } }>(
      "select public.calendar_public_occurrences($1,$1) as value", [next],
    )).rows[0].value.events);
    expect(await visibleEvents()).toEqual([]);
    const approved = await asRole(db, "authenticated", tx => tx.query(
      "select public.calendar_approve_event($1,2,'','','',null) as id", [current.event_id],
    ), admin);
    expect(approved.rows[0]).toMatchObject({ id: expect.any(String) });
    expect((await db.query("select id from public.calendar_event_commitments where event_id=$1 and state='active'", [current.event_id])).rows).toHaveLength(1);
    expect(await visibleEvents()).toMatchObject([{ title: "Updated community concert" }]);
    expect((await confirm((await preview([{ ...original, title: "Upcoming concert revision" }])).id)).updated).toBe(1);
    expect(await visibleEvents()).toMatchObject([{ title: "Updated community concert" }]);
  });

  it("invalidates a preview if a second import creates the same Event ID", async () => {
    const original = row(25);
    const stale = await preview([original]);
    const current = await preview([original], owner);
    expect((await confirm(current.id, owner)).created).toBe(1);
    await expect(confirm(stale.id)).rejects.toThrow(/changed after your preview/);
  });

  it("reserves an imported room only when staff approve the event", async () => {
    const date = (await db.query<{ date: string }>(
      "select (case when extract(year from $1::date+3)=$2 then $1::date+3 else $1::date-3 end)::text as date", [day, year],
    )).rows[0].date;
    const input = row(30, {
      title: "Imported room event", start_date: date, location_type: "church", location: "", all_day: "no",
      start_time: "14:00", end_time: "15:00", rooms: roomName, attendance: "10",
    });
    const receipt = await confirm((await preview([input])).id);
    expect(receipt.created).toBe(1);
    const submission = receipt.rows[0].submission_id;
    const holds = () => db.query<{ requester_email: string }>(
      `select r.requester_email from public.reservations r join public.calendar_event_commitments c
        on c.id=r.calendar_commitment_id where c.submission_id=$1`,
      [submission],
    );
    expect((await holds()).rows).toHaveLength(0);
    const event = (await db.query<{ event_id: string }>("select event_id from public.calendar_event_submissions where id=$1", [submission])).rows[0];
    await asRole(db, "authenticated", tx => tx.query(
      "select public.calendar_approve_event($1,1,'Test','Admin','+15125550123',null)", [event.event_id],
    ), admin);
    const contact = (await db.query<{ email: string }>("select email from public.profiles where id=$1", [admin])).rows[0].email;
    expect((await holds()).rows).toEqual([{ requester_email: contact }]);
  });
});
