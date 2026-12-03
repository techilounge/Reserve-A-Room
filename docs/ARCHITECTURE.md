# Reserve-A-Room — Architecture & Decisions

## Church Calendar publication preview (Phase 10 review branch)

`20261129100000_calendar_sync_dry_run.sql` adds private destination, occurrence
checkpoint, job and transition-audit tables. The producer reads the latest
committed public publication history and advances each destination/occurrence
checkpoint atomically with its unique job. It runs separately from approval,
and the public calendar and feeds continue to use their existing read models.
Bounded claims use `FOR UPDATE SKIP LOCKED`, expire after two minutes, and allow
three attempts. A newer publication history revision supersedes stale work even
before the producer has staged that revision. Both claims and results are checked
against that history. Audit entries record lifecycle status and classified errors.

The provider-neutral `CalendarPublisher` prepares requests in memory. The Events
Calendar adapter maps one approved logical occurrence to one event, converts
exclusive all-day end dates to inclusive local ends, and holds ambiguous fall-back
clock times for review. It uses an opaque per-destination marker for a create and
an existing provider ID for an update or withdrawal. A future recovery worker
may bind a remote ID only after a complete search positively identifies a unique
matching record. The preview worker stores a fingerprint and never logs the
payload. There is no WordPress transport, schedule, credential or destination URL.

Active staff can read the bounded status screen at
`/admin/church-calendar/publication`. A Super Admin can run a batch. The action
rechecks that permission before invoking the service-role-only worker RPCs. The
database separately checks staff status for reads. The migration is for local
verification and review; hosted authentication and live deployment are separate.

## Public Church Calendar (Phase 9 review branch)

The anonymous `/calendar` agenda and stable event-detail URLs use a dedicated,
explicitly allowlisted PostgreSQL read over active approved public commitments.
The JSON and ICS feeds expose public descriptions and generic locations, never
planner identities, internal notes, resources or private meeting links. Event and
logical occurrence IDs form a stable UID across ordinary approved edits. Timed ICS
events are UTC; all-day events use exclusive local end dates. Range and page limits
are enforced in PostgreSQL and the ICS feed rejects results exceeding 5,000 events.
ETags are computed after an uncached database read so approval, cancellation and
visibility changes invalidate stored representations. Append-only publication history
tracks only previously public identities, sequences and timing. Withdrawals, including
public-to-internal transitions, produce same-UID cancellation records without descriptive
or internal data. The website omits them; ICS retains the last public timing for client
compatibility, and JSON returns only UID, status, sequence and last-modified. Each notice
remains until the later of 90 days after withdrawal or 30 days after its last public end;
republication supersedes it with a higher sequence. Existing currently public approvals
are seeded when the migration runs; earlier unknown public history is not reconstructed.
No hosted migration, production rollout or WordPress integration is implied.

The public calendar defaults to Month view. Both `view=month` and `view=list`
links use the same public read model. The grid shows multi-day events on every
occupied date and links each date to an event list below it. Both views keep the
selected date when opening and returning from event details. For months with
more than 500 results, the calendar directs visitors to the paginated List view.

### Staff spreadsheet import

Both staff roles can download a UTF-8 CSV template and import one planning
cycle and year per file. An upload checks at most 100 rows. The database
stores an actor-bound preview for 30 minutes and rechecks it under the calendar
approval lock before confirming. Confirmation records an idempotent receipt
and an audit entry. The preview checks duplicate identities and titles,
room demand, booking rules, and ministry or church-wide overlaps.

Each imported Event ID is unique within its cycle. Import writes an immutable,
staff-attributed submission to that event's own plan. Planner invitations and
progress exclude those plans. Re-importing the ID can propose a future update
without replacing the current approved event. Native approval confirms room
holds and public visibility. It uses the approving staff member's email for
an imported room hold. The import itself does not reserve rooms or send notices.

External subscriptions require the server-only `PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED=true`
setting. Both feed routes, the subscription dialog, and its Help Center guide
are unavailable when the setting is absent or disabled. The public event pages
and planning workflow remain available independently. When enabled, the
subscription dialog copies a stable configured feed URL, with selection of the
URL field as a fallback when clipboard access is unavailable. Google Calendar’s
**From URL** screen and the one-time file download have separate actions. A
sign-in-protected Preview can serve the file to a signed-in visitor, while
external calendar clients need anonymous access to the subscription URL.

## Church Calendar planning dashboard and automation (Phase 8 review branch)

The staff planning dashboard aggregates active ministry progress and existing conflict
results without exposing planner contacts. Super Admins can queue due reminders; the
protected cron also generates them in bounded batches. Reminder identity includes
grant/version, cycle deadline revision and milestone, with delivery status in the
existing system-email outbox. The worker rechecks that the grant, cycle and plan remain
eligible before sending. Dates are approximate because the cron is scheduled daily.
`20261113100000_calendar_reminder_milestones.sql` shares one milestone calculation
between queueing and delivery, and skips stale milestones or reminders at least seven
days overdue before any send, including a delayed first attempt.
Copies of prior submitted plans create only new drafts in a later cycle for the same
ministry; dates, room/resource requests and commitments are never copied. A planner
must explicitly confirm saved dates, tied to the current draft version, before the
database permits submission. No hosted migration or production rollout is implied.

## Church Calendar master view (Phase 7 review branch)

`/admin/church-calendar` is the staff master view; the existing room-reservation
calendar remains `/admin/calendar` and is labelled Room Schedule. Calendar setup
is at the Super Admin-only `/admin/church-calendar/setup`. A staff-only bounded read
model in `20261110100000_calendar_master_read_model.sql` reads immutable occurrence
snapshots and operational room reservations, excludes calendar-linked holds from the
room overlay, and supports date, cycle, ministry, room, resource, scope and visibility
filters. It caps each response at 5,001 so the page can warn instead of silently
truncating. Conflict indicators use a bounded response from the existing conflict
engine; the engine itself still computes its full active set and must be profiled
before production at realistic scale. No tables or indexes were added.

The new read model was justified by a local 1,200-occurrence fixture: the existing
per-submission RPC returned all 1,200 rows (615,601 JSON bytes) for a 30-day period
containing 30 occurrences. No hosted migration or production rollout is implied.
The follow-up `20261111100000_calendar_master_occupancy.sql` keeps that read intact
and adds a staff-only version containing each submitted occurrence's immutable
occupancy. Conflict indicators use the half-open occupancy interval, including
setup and cleanup, while the calendar continues to display event times. Conflict
lookup includes the adjacent 24 elapsed hours because setup and cleanup can each
extend that far beyond an event. The conflict engine still needs scale profiling.

The Conflict Center orders staff results by severity, start time and fingerprint.
PostgREST returns a range of 26 for each 25-row page so the extra row can identify the
next page. The range bounds the API response while approvals continue to use the full
conflict engine and verify the current fingerprint. Recording or updating a decision
returns staff to the same page.

Stonehill Seventh-day Adventist Church · `https://reservearoom.stonehillchurch.org`

This document started as the Phase 0 architecture plan. It records the decisions every later
phase builds on. When a decision changes, update this file in the same commit.

---

## 1. Repository assessment (Phase 0, 2026-09-23)

| Item | Finding |
| --- | --- |
| Local repo | Empty — no commits, no files. Nothing to preserve. |
| Remote `techilounge/Reserve-A-Room` | Empty, **public** repository, no default branch yet. |
| Vercel | Connected to the repo (per owner). Production branch: `main`. The development branch deploys as a Vercel **Preview** for owner testing. |
| Package manager | **npm** (only manager installed; Node 24.19, npm 11.17). |
| Docker | Installed, but cannot start on this machine (WSL is not installed). Database tests therefore run on PGlite instead (ADR-22). |
| Supabase CLI | Not installed globally → used via the `supabase` npm dev dependency (`npx supabase`). |
| Development branch | `claude/reserve-a-room-build` |

Because the repository is **public**, nothing sensitive may ever be committed: no `.env*`
files (other than `.env.example`), no keys, no real member data in seeds or fixtures.

---

## 2. Technology stack (versions verified 2026-09-23)

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js **16.3.6** (App Router, Turbopack), React 19.2 | Stable `latest` tag only; no canary. Next 16 uses `proxy.ts` (formerly `middleware.ts`). |
| Language | TypeScript **5.x**, `strict` | Pinned by `create-next-app@16.3.6` (the combination Next 16.3 is tested with). TS 7 is not adopted yet. |
| Styling | Tailwind CSS 4 + CSS-variable design tokens | Tokens in `globals.css`; no hard-coded colors in components. |
| Components | shadcn/ui 4 (`radix-nova` style, Radix primitives), Lucide icons | Copied into `src/components/ui`, owned by the project. Button sizes raised to 40–44px for touch. |
| Forms / validation | React Hook Form + Zod 4 | Zod schemas shared by client and server. |
| Dates | date-fns 4 + `@date-fns/tz` | All wall-clock math in the church timezone. |
| Phone numbers | `libphonenumber-js` (min metadata) | Validation + E.164 normalization; small, well-maintained. |
| Theme | `next-themes` | Light / dark / system, no flash. |
| Toasts | `sonner` (shadcn default) | |
| Backend | Supabase (Postgres 17, Auth, Storage) | Migrations in `supabase/migrations`. |
| Email | Resend + React Email | Server-only. |
| PWA | Hand-written service worker (`public/sw.js`) + `app/manifest.ts` | See ADR-12. No PWA plugin. |
| Unit tests | Vitest 5 | Co-located `*.test.ts`. Component-test libraries are added when a phase needs them. |
| DB tests | Vitest + PGlite (in-process Postgres) running the real migrations | RLS, constraints, triggers, grants (ADR-22). |
| E2E | Playwright | Against local Supabase + `next start`. |
| Hosting | Vercel (Fluid compute / Node runtime) | Node 24 locally; `engines.node >= 22`. |
| Fonts | Inter (body), Plus Jakarta Sans (headings) via `next/font` | Self-hosted at build time; no runtime requests to Google. |

---

## 3. High-level architecture

```
Browser (guest / admin)
   │
   ├── Server Components ── read-only queries (rooms, availability, admin lists)
   ├── Server Actions ───── all mutations (reserve, approve, edit, settings …)
   ├── Route Handlers ───── authenticated CSV/PDF exports + protected cron worker
   │        │
   │        ├─ Zod validation → permission check → domain service
   │        ├─ Supabase client:
   │        │     • guest flows  → service-role client (server-only) calling
   │        │                      SECURITY DEFINER functions revoked from anon
   │        │     • admin flows  → user-session client (JWT) so RLS + auth.uid()
   │        │                      apply as a second layer of authorization
   │        └─ after(): send queued emails (outbox) once the response is sent
   │
   └── proxy.ts ─────────── refreshes the Supabase session, gates /admin/*
                            (convenience only — every action re-checks)

Postgres (Supabase) — the final authority
   • exclusion constraint prevents overlapping holds
   • triggers enforce room state + advance-booking horizon + time rules
   • state-transition functions (approve / decline / cancel / reschedule)
   • RLS + explicit GRANTs, least privilege
   • audit_logs, notifications, email_logs written in the same transaction
```

**Rule of thumb:** the browser is for UX, the server action is for authorization and
friendly errors, the database is for invariants. Every business rule that protects
data integrity (conflicts, horizon, room state, status transitions, last Super Admin)
is enforced in Postgres, and mirrored in TypeScript only to give good feedback early.

---

## 4. Directory structure

```
/
├─ docs/ARCHITECTURE.md            ← this file
├─ public/
│  ├─ branding/                    ← stonehill-logo.png (placeholder until official asset supplied)
│  ├─ icons/                       ← PWA icons (192, 512, maskable, apple-touch)
│  └─ sw.js                        ← service worker (shell cache + offline fallback only)
├─ scripts/
│  └─ bootstrap-super-admin.ts     ← one-time first Super Admin setup
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                  ← every schema change, timestamped
│  ├─ seed.sql                     ← DEV-ONLY data (local `db reset` only; never production)
│  └─ tests/                       ← DB tests (PGlite): rules, RLS, grants
├─ src/
│  ├─ app/
│  │  ├─ (public)/                 ← public layout: header, footer, install prompt
│  │  │  ├─ page.tsx               ← home
│  │  │  ├─ rooms/  rooms/[slug]/
│  │  │  ├─ availability/
│  │  │  ├─ reserve/               ← 3-step flow + required legal acceptance
│  │  │  ├─ privacy/  terms/       ← repository-controlled legal copy
│  │  │  └─ reservation/[reference]/  ← secure guest status / cancel page
│  │  ├─ admin/
│  │  │  ├─ login/  forgot-password/  set-password/  auth/confirm/ (page + action)
│  │  │  └─ (portal)/              ← authenticated layout, role guard, bell, nav
│  │  │     ├─ page.tsx            ← dashboard
│  │  │     ├─ reservations/  reservations/new/  reservations/[id]/  reservation-series/[id]/
│  │  │     ├─ calendar/  notifications/  recurring-guide/
│  │  │     └─ (super)/            ← Super Admin guard
│  │  │        ├─ rooms/  rooms/new/  rooms/[id]/
│  │  │        ├─ ministries/  users/  settings/  audit/
│  │  ├─ offline/page.tsx
│  │  ├─ manifest.ts  robots.ts  sitemap.ts  icon/apple-icon
│  │  └─ layout.tsx  error.tsx  not-found.tsx  global-error.tsx
│  ├─ components/
│  │  ├─ ui/                       ← shadcn primitives
│  │  ├─ layout/  theme/  pwa/
│  │  ├─ rooms/  reservations/  admin/
│  ├─ emails/                      ← React Email templates + shared branded layout
│  ├─ lib/
│  │  ├─ supabase/                 ← server.ts, browser.ts, service.ts (server-only)
│  │  ├─ auth/                     ← permissions.ts (matrix), guards.ts
│  │  ├─ domain/
│  │  │  ├─ reservations/          ← service, state machine, error mapping
│  │  │  ├─ rooms/                 ← policy summary, advance-booking, capacity
│  │  │  ├─ availability/
│  │  │  ├─ reference-code.ts  guest-token.ts
│  │  ├─ validation/               ← shared Zod schemas
│  │  ├─ datetime/                 ← tz-aware helpers (single source of tz)
│  │  ├─ email/  notifications/  audit/  rate-limit/  settings/
│  │  └─ env/                      ← public.ts (NEXT_PUBLIC_*) + server.ts (server-only secrets)
│  └─ proxy.ts
├─ tests/e2e/                      ← Playwright specs
│  (unit tests are co-located as *.test.ts)
├─ .env.example  CLAUDE.md  README.md
```

---

## 5. Roles & permission model

Roles: `guest` (unauthenticated, no record), `admin`, `super_admin` (Postgres enum
`app_role`, stored on `profiles`).

- `src/lib/auth/permissions.ts` encodes the Section 78 matrix as data:
  `can(role, 'room.manage')`. Server guards (`requireStaff()`, `requireSuperAdmin()`)
  load the profile **from the database** on every privileged action and check
  `active = true`. Browser-supplied roles are never trusted.
- The same checks exist in SQL: `is_staff()` / `is_super_admin()` (STABLE, SECURITY
  DEFINER, `search_path` pinned) used by RLS policies and state functions.
- An authenticated Supabase user **without** an active profile row has no access.
  Profiles are only created by the invite action or the bootstrap script. Public
  signup is disabled in Supabase Auth.

---

## 6. Database model

Extensions: `btree_gist`, `pg_trgm` (no `citext`/`pgcrypto`; see ADR-23). Enums: `app_role`,
`reservation_status (pending, approved, declined, cancelled)`,
`advance_unit (day, week, month)`, `reservation_source (guest, admin)`,
`email_status (queued, sent, failed, skipped)`.

### 6.1 `rooms`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text, 1–100 | |
| slug | text unique, lowercase (CHECK) | URL-safe, generated from name, editable |
| description | text ≤ 2000, null | |
| location | text ≤ 200, null | e.g. "Lower level, east wing" |
| **capacity** | int NOT NULL, > 0 | Drives the capacity warning |
| image_path | text, null | Supabase Storage path (`room-images` bucket) |
| active | bool, default true | false = archived; hidden everywhere public |
| reservable | bool, default true | false = shown as "temporarily unavailable" |
| unavailable_message | text ≤ 300, null | Optional public explanation when not reservable |
| **approval_required** | bool NOT NULL, default **true** | Pending vs. instant |
| **max_advance_value** | int, null | 1–730 days / 1–104 weeks / 1–24 months |
| **max_advance_unit** | `advance_unit`, null | Both null ⇒ use app default. CHECK: both null or both set |
| **food_drinks_allowed** | bool NOT NULL, default false | Informational policy |
| sort_order | int, default 0 | |
| created_at / updated_at | timestamptz | `updated_at` via trigger |

Amenities are data, not code: `amenities (id, name, icon, sort_order, active)` +
`room_amenities (room_id, amenity_id)`. Super Admins can add amenities from the room
editor. Rooms are never hard-deleted (FK from reservations is `ON DELETE RESTRICT`).

**Advance-booking storage (ADR-3):** value + unit is the single source of truth. No
normalized `*_days` column (it would be a second, driftable source). The horizon is
computed by one SQL function and one mirrored TS function, both covered by the same
test fixtures.

### 6.2 `ministries`
`id, name (unique on lower(name)), active, sort_order, created_at, updated_at`. The starter
list from the brief ships in a migration (real reference data, idempotent). "Other /
Not Listed" is **not** a row; it is represented by `ministry_id IS NULL` +
`other_ministry_name`.

### 6.3 `profiles` (admins only)
`id (PK → auth.users), full_name, email (lowercase text, unique), role app_role, active,
email_notifications bool default true, invited_by, invitation_accepted_at,
first_login_at, created_at, updated_at`.
Last sign-in is read from `auth.users.last_sign_in_at` through a Super-Admin-only function.

### 6.4 `reservations`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | Internal only; never the public identifier |
| reference_code | text unique | `RAR-YYYYMMDD-XXXX` (see ADR-8) |
| status | `reservation_status` | |
| source | `reservation_source` | guest or admin-created |
| room_id | uuid FK rooms, RESTRICT | |
| start_at / end_at | timestamptz | CHECK `end_at > start_at` |
| reservation_range | tstzrange GENERATED `[start_at, end_at)` STORED | |
| **requester_first_name** | text 1–80 | |
| **requester_last_name** | text 1–80 | |
| **requester_email** | text ≤ 254, lowercase (CHECK) | |
| **requester_phone** | text | Normalized E.164 (`+15125550123`); formatted on display |
| **ministry_id** | uuid FK ministries, null | |
| **other_ministry_name** | text ≤ 120, null | CHECK: exactly one of ministry_id / other_ministry_name |
| **purpose** | text 1–500 | |
| **estimated_attendance** | int 1–10000 | |
| setup_requirements | text ≤ 1000, null | |
| requester_notes | text ≤ 1000, null | |
| admin_notes | text ≤ 4000, null | **Private.** Never leaves the admin UI |
| requester_message | text ≤ 1000, null | Requester-visible (decline/cancel reason) |
| approval_required_at_submission | bool | Policy snapshot |
| food_drinks_allowed_at_submission | bool | Policy snapshot |
| room_capacity_at_submission | int | Policy snapshot |
| created_by_user_id | uuid FK profiles, null | Set for admin-created reservations |
| approved_by / approved_at | | `approved_by` NULL + `approved_at` set ⇒ automatic approval |
| declined_by / declined_at | | |
| cancelled_by_user_id / cancelled_at / cancelled_by_requester | | |
| guest_token_hash | bytea | SHA-256 of the management token; never selected by app queries |
| series_id / occurrence_date | uuid / date, null | Idempotent link to a generated recurring occurrence |
| privacy_accepted_at / privacy_version | timestamptz / text, null | Versioned guest acceptance; null for legacy/staff-created rows |
| terms_accepted_at / terms_version | timestamptz / text, null | Versioned guest acceptance; null for legacy/staff-created rows |
| created_at / updated_at | timestamptz | |

Constraint (the critical one):

```sql
EXCLUDE USING gist (room_id WITH =, reservation_range WITH &&)
  WHERE (status IN ('pending', 'approved'))
```

Status-consistency CHECKs (e.g. `status = 'declined' ⇒ declined_at IS NOT NULL`).
`requester_user_id` from the brief is replaced by `created_by_user_id`: guests have no user id.

### 6.5 Supporting tables
- `notifications (id, user_id, type, title, message, reservation_id, read_at, created_at)`
- `email_logs (id, reservation_id, recipient, event_type, status, provider_message_id,
  error_message, attempt_count, last_attempt_at, sent_at, created_at)` — doubles as the
  email outbox (ADR-10).
- `audit_logs (id, actor_user_id, actor_kind [guest|admin|system], action, entity_type,
  entity_id, metadata jsonb, created_at)` — insert-only; no UPDATE/DELETE grant to anyone.
- `app_settings` — **single-row typed table** (`id boolean PK CHECK (id)`), columns:
  church_name, app_name, timezone, contact_email, contact_phone,
  booking_interval_minutes (15/30/60), default_max_advance_value/unit,
  min_lead_time_minutes, bookable_day_start / bookable_day_end (time),
  allow_guest_cancellation, extra_admin_notification_emails text[],
  email_sender_name, updated_at, updated_by.
- `rate_limit_events (key_hash, bucket, created_at)` — see ADR-14.

### 6.6 Indexes
- Exclusion constraint's GiST index on `(room_id, reservation_range)` — serves availability queries.
- `reservations`: `(status, start_at)` for dashboard/pending queue, `(start_at)`,
  `(created_at desc)`, `(ministry_id)`, `(requester_email)`, unique `(reference_code)`.
- Search: `pg_trgm` GIN index over a generated `search_text` column (names, email, phone,
  purpose, reference) so admin search stays indexed without loading everything.
- `notifications (user_id, created_at desc)` + partial `(user_id) WHERE read_at IS NULL`.
- `email_logs (reservation_id)`, partial `(status) WHERE status IN ('queued','failed')`.
- `audit_logs (created_at desc)`, `(entity_type, entity_id)`.

### 6.7 RLS & grants
- `REVOKE ALL` on every table from `anon` and `authenticated`, then grant back exactly
  what is needed. RLS enabled on every table.
- `anon`: `SELECT` on `rooms`/`amenities`/`room_amenities`/`ministries` where
  `active` (public columns only); `EXECUTE` on `get_public_busy_blocks(...)` which returns
  only `(room_id, start_at, end_at)`. **No access to `reservations` at all.**
- `authenticated` (staff): `SELECT` on reservations via `is_staff()`; all writes through
  SECURITY DEFINER functions that check `is_staff()` / `is_super_admin()` themselves.
  Column-level grants keep `guest_token_hash` unreadable by anyone but the service role.
- `audit_logs`: `SELECT` for `is_super_admin()` only.
- `profiles`: role/active changes only via `set_user_role()` / `set_user_active()`.
- Storage bucket `room-images`: public read, write restricted to Super Admins.

### 6.8 Recurring staff reservations

`reservation_series` stores a typed daily, weekday, interval-weekly, monthly, or yearly rule, local wall-clock
schedule, timezone, requester template, lifecycle status, rolling materialization
boundary, and a short-lived worker claim lease. Monthly ordinal-weekday rules store one
or more unique values in `month_ordinals` (for example second and fourth Saturday), while
the single `month_ordinal` column is reserved for yearly ordinal rules. `reservations.series_id` plus
`occurrence_date` links each generated occurrence; a partial unique index makes creation
idempotent. `reservation_series_exceptions` records conflicts, invalid local times,
room unavailability, and rule failures without deleting history.

Active staff can read series and exceptions through RLS. Staff mutations use audited
SECURITY DEFINER create/read/end RPCs. Only the service role can claim due series and call
the materialization RPC. Initial creation is one transaction and rolls back completely on
any conflict. Later rolling materialization catches per-date conflicts, records an
exception, and continues; room unavailability pauses the series. Every occurrence remains
an ordinary approved reservation, so the existing policy trigger and GiST exclusion
constraint remain the final authority.

---

## 7. Architecture decision records

### ADR-1 · Immediate vs approval-required reservations
The status is decided **inside the database**, in `create_reservation(...)`, which
locks the room row (`FOR SHARE`) and reads `approval_required` in the same
transaction as the insert. There is no window where the UI's idea of the room's
policy and the stored status can disagree.

| Room setting | Initial status | Side effects in the same transaction |
| --- | --- | --- |
| `approval_required = true` | `pending` | Queue requester "request received" email; queue admin "new request" email(s); create in-app notification for each active staff member; audit row |
| `approval_required = false` | `approved` (`approved_at = now()`, `approved_by = NULL`) | Queue requester "confirmed" email; audit row. **No** approval task, no admin notification |

Both paths hold the room immediately (pending also blocks the slot). The UI shows
"Approval Required" or "Instant Reservation" on the room card, in step 1, and on the
review step, based on the room currently loaded. If the policy changed between page
load and submit, the confirmation page shows the status actually stored.

The admin UI separates **Pending**, **Auto-approved** (`approved_by IS NULL`),
**Admin-approved**, **Declined**, **Cancelled**.

Admin-created reservations are created as `approved` with `approved_by` = the admin
(an explicit "create as approved" action), and still pass every other rule.

### ADR-2 · Room configuration changes vs existing reservations
- Room switches approval Yes → No: existing `pending` rows **stay pending** until an
  admin acts. Nothing is auto-approved.
- Advance period changes: existing reservations untouched. The new rule applies to new
  reservations and to any change of room/date/time.
- **Approving a pending request does not re-apply a shortened horizon.** The
  reservation already satisfied the rule in force when it was submitted. Approval
  does re-check: start is still in the future, the room is still active and
  reservable, and the slot is still held (the exclusion constraint guarantees
  this for pending rows). This reconciles Sections 28 and 80 of the brief.
- Capacity / food policy changes: snapshots on the reservation preserve what the guest
  saw. Admin views show the snapshot and flag it when it differs from the current room.

### ADR-3 · Room-specific maximum advance reservation
**Definition:** a reservation is allowed when its local start date (church timezone) is
on or before `horizon_date = local_today + N units`. Example: today Oct 1, 4 weeks →
last selectable date Oct 29 (inclusive). Months use calendar arithmetic with end-of-month
clamping (Jan 31 + 1 month = Feb 28), which is identical in Postgres `date + interval`
and date-fns `addMonths`. Rooms without a value use `app_settings.default_max_advance_*`.

Enforcement at three layers:
1. **UI** — the date picker receives `horizonDate` from the server and disables later
   dates. A notice reads: "This room may only be reserved up to 4 weeks in advance."
2. **Server action** — the same check in `lib/domain/rooms/advance-booking.ts` for a
   fast, friendly error before touching the DB.
3. **Database (final authority)** — a `BEFORE INSERT OR UPDATE OF room_id, start_at,
   end_at` trigger on `reservations` calls `booking_horizon_date(room, now())` and raises
   a custom SQLSTATE (`RAR02`) that the server maps to the friendly message. A crafted
   request that bypasses the UI and the action is still rejected.

Applies to guests **and** admins. No override in the initial build.

### ADR-4 · Capacity warning
A single pure function, `evaluateCapacity(estimatedAttendance, capacity)` →
`{ exceeds, capacity, estimated, overBy }`. It never blocks and never changes the value.
It is shown:
- live in the details step as the attendance number is typed (`role="status"` so screen
  readers announce it, amber styling + warning icon + text, never color alone);
- again on the review step, before submission — including for instant rooms;
- on the confirmation page and guest status page;
- to admins on pending cards, reservation details and the admin "new request" email,
  computed against the **current** room capacity, with the at-submission capacity
  noted when they differ.

A future "enforce capacity" room setting would slot into the same function.

### ADR-5 · Food & drinks policy
Boolean `food_drinks_allowed` on the room + snapshot on the reservation. One
`<FoodPolicyBadge>` component (icon + text: "Food & Drinks Allowed" / "No Food or
Drinks") is used on room cards, room details, availability, every reservation step,
confirmation, guest status page, admin details and emails. It is informational only.

### ADR-6 · Conflict prevention
Exclusion constraint (Section 6.4) with `[)` ranges, so 9–10 and 10–11 do not conflict.
`pending` and `approved` hold the room. The pre-submit availability check is for UX only;
a `23P01` from the insert or reschedule is mapped to: "That room was just reserved or
requested by someone else for this time. Please select another time or room." Race
behavior is proven by database tests (overlap, adjacency, release on cancel/decline, reschedule onto a held slot).

### ADR-7 · Time rules
- Stored as `timestamptz` (UTC). The timezone lives in `app_settings.timezone` (seeded as
  `America/Chicago`, changeable in Settings); all formatting goes through `lib/datetime`.
- Users pick a **date + start time + end time** in church local time; the server converts
  with `@date-fns/tz`, so DST is handled. A non-existent local time (spring-forward gap)
  is rejected, not silently moved.
- Reservations may not cross midnight. Times are on `booking_interval_minutes` steps and
  inside `bookable_day_start`–`bookable_day_end` (defaults 06:00–22:00, app-wide).
  Per-room operating hours are a listed future feature.
- Start must be in the future plus `min_lead_time_minutes` (default 0).

### ADR-8 · Reference codes
`RAR-YYYYMMDD-XXXX`: submission date in church time + 4 characters from Crockford
Base32 without ambiguous characters (no I, L, O, U), drawn from `gen_random_bytes`.
That gives about 1M codes per day, with a unique index and retry on collision. Lookup is
case-insensitive, and the internal UUID is never shown.

### ADR-9 · Guest management token
- 32 random bytes → base64url (43 chars). Only `sha256(token)` is stored. Comparison
  happens in SQL on the hash.
- Emailed link: `/reservation/RAR-…?token=…`. On first visit the server verifies it,
  sets an **HttpOnly, Secure, SameSite=Lax cookie scoped to that reservation's path**,
  and redirects to the clean URL. The token doesn't stay in the address bar or
  history, or show up in screenshots.
- `Referrer-Policy: no-referrer` on `/reservation/*`. Tokens are never logged, and query
  strings are stripped from server logs.
- The guest page shows only requester-safe fields. Cancellation is offered when
  `allow_guest_cancellation` is on, the status is pending/approved, and the start is in
  the future.

### ADR-10 · Email delivery (outbox)
Email rows are inserted into `email_logs` with `status = 'queued'` **inside the
reservation transaction**. After the response is sent, `after()` renders and sends
them via Resend and records `provider_message_id` / `sent` or `failed` + a sanitized error.
A failure therefore never rolls back a reservation. Failed or stuck rows appear on the
reservation page with a **Retry** button (staff), and an in-app notification flags
failures. Retries re-render from current reservation data.
Admin recipients = active staff with `email_notifications = true` +
`app_settings.extra_admin_notification_emails`.
Without `RESEND_API_KEY` in development, emails are logged to the console and marked
`skipped`. In production a missing key fails the environment validation.

### ADR-11 · Notifications
Created in SQL alongside the event (new pending request, requester cancellation,
reservation modified, email failure). The bell polls unread count on navigation plus
every 60 s while visible. Realtime is unnecessary at this scale.

### ADR-12 · PWA
Next.js' documented approach: `app/manifest.ts` + a small hand-written `public/sw.js`.
It pre-caches the app shell, branding, icons and `/offline` and serves the offline
page for failed navigations. It never caches `/admin/*`, `/reservation/*`, server
actions or Supabase responses. Plugins such as `next-pwa` / Serwist are skipped because
they add build coupling (Turbopack) for little benefit here. The reservation form disables
submission when `navigator.onLine` is false and shows the offline message.
Install UX: a `beforeinstallprompt` button (dismissal remembered), an iOS "Add to Home
Screen" sheet, and hidden in standalone mode.
**As built (Phase 9):**
- The worker is registered as `/sw.js?v=<build id>` (`NEXT_PUBLIC_BUILD_ID`, from the commit
  SHA), so each deployment installs a new worker with its own caches.
- On install it fetches `/offline` and caches every `/_next/static` asset that page
  references, so the fallback renders styled.
- `/reservation/*`, `/admin/auth/*` and `/api/*` are never intercepted.
- Registration happens in production builds only.

### ADR-13 · Authentication & bootstrap
Supabase Auth email + password for staff only. Public signup is disabled in the
dashboard. Invitations and resets use `auth.admin.generateLink` (server, service role)
to create one-time tokens without asking Supabase to send mail. The app renders branded
React Email templates and delivers them directly through Resend. Profile creation and the
role are set in the same server action. Disabling a user sets
`profiles.active = false` **and** bans the auth user so refresh tokens stop working.
The last active Super Admin is protected by a trigger that takes an advisory lock and
refuses any change that leaves zero, so two Super Admins demoting each other
concurrently cannot both succeed.
**Bootstrap:** `npm run bootstrap:super-admin` (run once by the owner with production
env vars) reads `INITIAL_SUPER_ADMIN_EMAIL`, invites or locates that user, creates a
`super_admin` profile **only if no Super Admin exists yet**, and sends the setup link
through Resend (falling back to printing it only when email is not configured). Otherwise
it refuses. There is no web route for this.

### ADR-14 · Abuse protection
Honeypot field, a minimum fill time, Zod payload limits, a 16 KB action body cap, and a
Postgres-backed rate limit keyed by an HMAC of IP (and separately of email). This works
across stateless Vercel instances with no extra service and stores no raw IPs.
Optional Cloudflare Turnstile is enabled only when both Turnstile env vars are set. Client
errors retain Cloudflare's code, show a recoverable retry state, and verification remains
fail-closed. Siteverify responses must match the form's own action (`reserve` or
`recurring-request`) and the configured application hostname.

### ADR-15 · Security headers
Set in `next.config.ts`: CSP (self + Supabase URL for connect/img, Turnstile when enabled,
`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin` (stricter on `/reservation/*`),
`Permissions-Policy` denying unused features. `sw.js` is served with
`Cache-Control: no-cache` and a `self`-only CSP. `/admin/*` sends `X-Robots-Tag: noindex`.

### ADR-16 · Error handling
Domain errors are typed (`ReservationConflict`, `BeyondHorizon`, `RoomUnavailable`,
`InvalidTransition`, …). Custom SQLSTATEs (`RAR01…`) and `23P01` are mapped to friendly
messages in one place. Raw Postgres, Supabase and Resend errors are only logged
server-side (without tokens or PII beyond the reservation id).

### ADR-17 · State machine
One transition table in TS (`lib/domain/reservations/state.ts`) and the same rules in the
SQL transition functions:
`pending → approved | declined | cancelled`, `approved → cancelled`; declined and cancelled
are terminal. There is no restore action in the initial build.
**Editing:** changing room/date/time re-runs the conflict, horizon and room-state
checks using the *destination* room, and refreshes the capacity/food snapshots.
Status is never changed by an edit: pending stays pending and approved stays approved.
A material change to an approved reservation sends a "modified" email.

### ADR-18 · Data flow for reads
Public pages are Server Components using the anon client, with results cached briefly
(rooms) or uncached (availability). Admin pages use the session client. Client components
are limited to the reservation form, the date/time picker, the calendar interactions, the
theme toggle, the bell and the install prompt.

---

## 8. Environments

| Env | Supabase | Email | URL |
| --- | --- | --- | --- |
| Local | `supabase start` (Docker) + migrations; tests create their own fixtures | Console / Mailpit | `http://localhost:3000` |
| Preview (Vercel) | Same free-tier project as production for now (owner decision); a separate staging project can be added later | Resend | Vercel branch URL (email links point at the preview) |
| Production | Production project | Resend, verified `stonehillchurch.org` domain | `https://reservearoom.stonehillchurch.org` |

`supabase/seed.sql` only runs on local `supabase db reset`. `supabase db push` (production)
never runs it.

---

## 9. Phase 1 decisions

### ADR-19 · Branding assets and color tokens
- The official files supplied by the church live in `assets/branding/` (`logo-source.png`,
  `favicon-source.png`) and are **not** served. `npm run brand:generate` (sharp) derives every
  web asset from them:
  - trimmed logo, plus a dark-mode logo (navy wordmark recolored to white, gold kept)
  - rounded mark, favicon and app icons
  - maskable PWA icons (artwork inside the 80% safe zone)
  - Apple touch icon and the OpenGraph image

  The outputs are committed. To replace the logo, overwrite the source file and re-run
  the script.
- Brand colors: navy `#031e47` and gold `#dea621`. Every color is a token in
  `src/app/globals.css`.
  - Light mode: navy primary on a cool off-white.
  - Dark mode: deep navy background with a **gold primary** (navy text on gold, about 8:1).
  - Gold on white is only about 2:1, so gold *text* in light mode uses `--gold-text`
    (`#87600a`, about 5.6:1).
- Status and feedback colors come in soft background, foreground and border sets
  (`success`, `warning`, `danger`, `info`, `neutral`). Status badges and warnings always
  pair color with an icon and text.

### ADR-20 · Initial reference data
Per the owner, production starts with **one room, the Conference Room**. Its settings come
from the master brief: capacity 15, no approval required (instant), 4 weeks maximum
advance reservation, no food or drinks.

The **ministry list** starts with the 11 ministries named in the brief.

Both are real reference data, so they ship in a Phase 2 **migration** (idempotent, safe on
production), not in `seed.sql`. Super Admins add, edit and archive rooms and ministries
from the admin UI afterwards. Automated tests create any other rooms they need (for
example an approval-required room) as fixtures and never touch production.

### ADR-21 · Phase placeholders
Routes for later phases exist now so navigation and layout can be reviewed on the Preview.
Each shows an honest `<UpcomingFeature>` notice and never pretends to work. Each phase
removes the notices for what it implements. The launch checklist requires
`grep -r UpcomingFeature src` to return nothing.
**Resolved (Phase 12):** every notice has been replaced by the real feature, and the
component itself was deleted.

---

## 10. Phase 2 decisions

### ADR-22 · Database tests on PGlite
Docker Desktop can't run on the development machine because WSL isn't installed, so the local
Supabase stack (and `supabase test db`) is unavailable. Database tests use **PGlite**, the real
Postgres engine compiled to WASM, running in-process:
- `supabase/tests/support/supabase-stub.sql` emulates the Supabase platform pieces our
  migrations touch:
  - the API roles `anon`, `authenticated` and `service_role`
  - `auth.users` and `auth.uid()` (reads `request.jwt.claims` like PostgREST)
  - the `extensions` schema
  - Supabase's *permissive* default grants, so the tests prove that our revokes work
- Every test DB applies the **real** migration files in order.
- `asRole()` runs queries exactly as PostgREST does (`SET LOCAL ROLE` + JWT claims), so RLS
  and column grants are exercised for real.
- `npm run db:types` generates `src/lib/supabase/database.types.ts` from the same PGlite
  catalog, in the Supabase CLI's format.

PGlite is Postgres 18 and Supabase runs 17. The migrations use nothing 17 lacks.

Limitation: PGlite is single-connection, so true two-session race tests need a real server.
The exclusion constraint's concurrency guarantee is a core Postgres property; the Phase 11
race test runs against a real Supabase database when one is configured.

### ADR-23 · No citext/pgcrypto; explicit function privileges
- Emails and slugs are stored lowercase with CHECK constraints instead of `citext`. Inside
  `search_path = ''` security-definer functions, citext operators silently fall back to
  case-sensitive text comparison.
- Randomness uses core `gen_random_uuid()`, and token hashes use core `sha256()`.
- Postgres grants EXECUTE on new functions to PUBLIC. Supabase-style *per-schema* default
  revokes can't remove that, a finding caught by our tests. So the foundation migration
  revokes it globally.
- Every function grants EXECUTE explicitly. A catalog-wide test asserts the exact
  allowlist of functions `anon` and `authenticated` can execute, so an accidental grant
  fails the test suite.

### ADR-24 · Environment and clients
- `src/lib/env/public.ts`: browser-safe `NEXT_PUBLIC_*` config.
- `src/lib/env/server.ts`: marked `server-only`; secrets are parsed with Zod.
- Supabase clients:
  - `supabase/server.ts`: user session, RLS applies.
  - `supabase/browser.ts`: staff sign-in.
  - `supabase/service.ts`: `server-only`, bypasses RLS, used only for guest/system flows.
- Missing configuration raises a clear `ConfigurationError` when used, not at import, so
  builds without secrets still succeed.

### ADR-25 · Custom error codes
Business-rule violations raise custom SQLSTATEs, which `src/lib/domain/errors.ts` maps to
friendly messages. Raw database errors are never shown.

| Code | Meaning |
| --- | --- |
| `RAR01` | Room not reservable |
| `RAR02` | Beyond the advance-booking limit |
| `RAR03` | Start is in the past or too soon |
| `RAR04` | Invalid time (hours, increments, order) |
| `RAR05` | Invalid status change |
| `RAR06` | Last active Super Admin |
| `RAR07` | Rate limited |
| `RAR08` | Not found |
| `RAR09` | Not authorized |
| `RAR10` | Invalid input (e.g. an inactive ministry) |
| `23P01` | Time slot already held (exclusion constraint) |

---

## 11. Phase 4 decisions

### ADR-26 · Guest submission pipeline
`submitReservation` (server action) → `createGuestReservation` (`src/lib/reservations/guest.ts`).
The steps run in this order:
1. **Bot traps:** a honeypot field and a minimum fill time of 3 seconds. Failures get a
   deliberately vague error.
2. **Validation:** the shared Zod schema (`src/lib/validation/reservation.ts`). The browser
   form uses the same schema, so the rules can't drift apart.
3. **Abuse limits:** optional Turnstile, then Postgres rate limits keyed by an HMAC of the
   IP (10/hour) and of the email (8/day).
4. **Friendly pre-checks:** room reservable, advance limit, DST gap, and a fresh
   availability check.
5. **Creation:** `create_guest_reservation()` via the service role. In one transaction it
   decides the status from the room, retries reference codes, queues emails, notifies
   staff and writes the audit entry.

On success the token goes into an HttpOnly cookie scoped to `/reservation/<REF>`, and the
browser is redirected to `/reservation/<REF>?submitted=1`.

- **Emailed links:** they carry `?token=`. `src/proxy.ts` moves the token into the same
  path-scoped cookie and redirects to the clean URL, before any page renders.
- **Guest page:** `/reservation/[reference]` verifies the cookie token's hash with
  `get_guest_reservation()`, which returns requester-safe fields only.
- **Cancellation:** `cancel_guest_reservation()` checks the setting, the status and that the
  start time hasn't passed.

### ADR-27 · Guest form UX
- Three steps: Room & time → Your details → Review & submit.
- Start and end options come from live occupied times; a conflict reported by the server
  clears the times and returns to step 1.
- Focus moves to each step heading, and to the first invalid field when a step fails.
- The capacity warning is a live region.
- Submission is disabled while offline and while pending ("Reserving…" / "Submitting…").
- Links can pre-fill the form: `/reserve?room=<slug>&date=YYYY-MM-DD&start=HH:mm&end=HH:mm`.

### ADR-28 · Email implementation (Phase 8)
- **Templates:** `src/emails/` holds React Email components: one branded layout and eight
  event templates. Styles are inline literals, because email clients ignore CSS variables.
  Every template also gets a plain-text version; the details table uses html-to-text's
  `dataTable` format so its columns stay readable.
- **Worker:** `src/lib/email/outbox.ts` works through the queue:
  1. `claim_emails()` claims up to N queued rows (plus rows stuck in `sending` for 10+
     minutes, at most 5 attempts) with `FOR UPDATE SKIP LOCKED`.
  2. `email_context()` loads the reservation, room, settings and link seed.
  3. The worker renders and sends the email.
  4. `complete_email()` records the result. All three functions are service-role only.
- **Triggers:** `scheduleEmailDelivery(reservationId)` wraps the worker in `after()`. Every
  action that can queue email calls it: guest submit and cancel, staff approve, decline,
  cancel, edit and create, and retry.
- **Safety net:** `/api/cron/email-outbox` runs daily. It requires `Bearer $CRON_SECRET`,
  compared in constant time.
- **Links:** the requester's link is rebuilt from the stored seed (ADR-9). Staff emails link
  to `/admin/reservations/<id>` and never contain the requester's token.
- **Idempotency:** the key is `email-log-<id>-<attempt>`, so a network retry within one
  claim can't send a second copy.
- **Failures:** a failure is stored on the row, truncated to 500 characters. Failed
  requester emails raise an `email_failed` notification to staff. `retry_email()`
  (staff, audited) re-queues failed or skipped rows.
- **No key:** development and previews mark emails `skipped`. Production records a failure.

### ADR-29 · Content-Security-Policy and the Phase 10 audit
- **CSP** (built in `next.config.ts` from the configured origins):
  - `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` and
    `frame-ancestors 'none'`.
  - `connect-src` and `img-src` allow only the Supabase project, plus Cloudflare Turnstile
    when its keys are set.
  - `upgrade-insecure-requests` is added on Vercel.
  - `script-src` includes `'unsafe-inline'`. Next.js streams inline bootstrap scripts and
    next-themes applies the theme inline before paint. Per-request nonces would make every
    page dynamic, including the cached public room pages. The remaining directives still
    block third-party scripts, exfiltration to unknown origins, clickjacking and form
    hijacking.
  - Also sent: `Cross-Origin-Opener-Policy: same-origin`.
- **Turnstile:** the widget (`TurnstileWidget`) renders on the review step when both keys are
  configured. Tokens are single-use, so the widget remounts after each attempt. The error
  callback captures Cloudflare's diagnostic code and offers an explicit retry. Production
  operations must authorize the exact public hostname and allow the challenge hostnames.
- **Accessibility** (axe-core, WCAG 2.2 A/AA, light and dark):
  - Scope: 28 public and admin route states, plus the open states of the mobile menu, date
    picker, theme and account menus, approve/decline/cancel dialogs, notifications and
    invite dialog. All pass.
  - Fixed: the room-policy `<dl>` structure; disabled day-step and pagination controls
    are now real disabled buttons instead of faded links or spans; the theme and account
    menus are non-modal, so the page is no longer `aria-hidden` while focusable.
- **Responsive:** every page was measured at 320, 768 and 1920 px with no horizontal
  overflow.
- **Security review:**
  - Every server action checks the staff permission before calling the database, which
    checks again.
  - `npm audit --omit=dev` reports 0 vulnerabilities.
  - No server secret names appear in client bundles.
  - The cron endpoint returns 401 without the secret.
  - The guest cookie is HttpOnly, path-scoped, SameSite=Lax and Secure on HTTPS, and is
    set on a `no-referrer` redirect.

---

## 12. Enhancement decisions

### ADR-30 · Recurrence uses local dates and bounded expansion

- Rules support every-X-days, weekdays, every-X-weeks on multiple weekdays, monthly
  day-of-month, one or more monthly ordinal weekdays, yearly fixed date, and yearly ordinal weekday.
  Start and optional end dates are inclusive.
- `src/lib/recurrence/` owns the pure rule types, local-date expansion, validation,
  human-readable labels, preview conversion, and conflict grouping. The expander returns
  local `YYYY-MM-DD` dates and always requires an inclusive `throughDate`, so an ongoing
  series can never expand without a finite rolling horizon.
- Local start/end times are preserved on every occurrence. Each date is converted to UTC
  independently in the configured church timezone; a spring-forward time that does not
  exist is surfaced as a date-level error rather than shifted silently.
- Expansion is capped at the earlier of one year or 50 occurrences. Impossible calendar
  dates are skipped; last-weekday rules always select the final match, and overlapping
  selections such as fourth plus last are de-duplicated when they land on the same date.
- Persistence is added by `20260925100000_recurring_reservations.sql`. PostgreSQL
  remains the final authority for room policy and overlap rules: initial batches are
  atomic, while service-role rolling materialization uses claim leases, idempotent
  occurrence keys, and per-date exceptions. The protected cron route materializes due
  occurrences before processing email queues.

### Proposed ADR · Church Calendar planning (owner approved Phase 0)

Church Calendar events are separate from operational reservations. Planning uses
independently revocable per-person grants and sessions, event-level room/resource
templates, and distinct planning versus operational conflicts. Event ownership derives
from the ministry plan, and public occurrence identities survive ordinary edits. Only
Phase 3 occurrence materialization is authorized following Phase 2 approval;
the remaining architecture and policy gates are documented in
`docs/CHURCH_CALENDAR_IMPLEMENTATION_PLAN.md`. The calendar design is not deployed.

The Phase 1 review implementation adds five RLS-enabled public tables and a private
invitation-delivery table in `20261029100000_church_calendar_phase1.sql`. Authenticated
table reads are limited to Super Admins and safe columns; planner credentials and
session hashes have no browser-role read grant. Staff and authenticated planner sessions
can read the active resource catalog without private notes through separately authorized RPCs. Every management
RPC checks the caller, and mutations serialize against the cycle before checking state;
invites additionally lock the plan before counting unexpired, unrevoked grants.

Phase 2 appends `20261030100000_calendar_planning_portal.sql`. Planning events,
schedules and requested room/resource templates remain separate from reservations.
Each submission copies typed facts and normalized templates into immutable revision
records, including an explicit empty-plan submission; change requests preserve earlier
snapshots. Planner RPCs recheck the scoped session, grant, plan, cycle and current
per-grant policy acknowledgment under locks. The policy gate starts disabled pending
owner/legal approval of the draft; no unapproved legal language is published. Staff
submission reads and change requests require an active staff profile. A planner sign-out
revokes only its current session. No conflict engine, occurrence materialization or
allocation is implemented in this phase.

The Phase 2 review migration `20261031100000_calendar_phase2_review_fixes.sql`
preserves selected-date row IDs across edits, tombstones removed dates, snapshots their
local date/time bounds and logical IDs, and stores an explicit all-day flag. A submitted
event withdrawn during a requested revision is soft-removed from future submissions;
earlier snapshots and audit entries remain. Historical dates whose old row was already
deleted cannot recover their original ID and are assigned a new snapshot identity.
Planner notification of change requests and submission notifications remain mandatory
before production release, along with the legal review and policy gate approval.

The planner editor keeps entries while navigating among its three steps. Dynamic
steps disable inactive inputs. The save action also applies location, visibility,
and schedule choices before passing the draft to the existing planner RPC.
Calendar Setup retains the selected cycle and ministry after staff actions through
route parameters. The shared toast renderer presents short-lived action feedback.
The existing planner and staff permission checks still guard both workflows.

Phase 3 appends `20261102100000_church_calendar_occurrences.sql`. A transactionally
executed submission trigger expands typed, immutable inputs into current provisional
occurrences and immutable per-submission occurrence/request rows. The separate
calendar matcher never changes the ordinary reservation series' one-year/50-instance
cap. Per-event generation is limited to 1,200; selected-date UUIDs drive stable lookup
while occurrence IDs remain random. Removed future occurrences are superseded and
past records remain historical. Complete drafts have a separately versioned mutable
projection, and plan-scoped, version-checked exceptions update that projection without
altering earlier submitted snapshots. All-day end dates are exclusive local midnight
after the final calendar date. Nonexistent local times fail submission; ambiguous
fall-back times use PostgreSQL's standard-time (later) instant. Setup and cleanup
expand the UTC occupancy range in elapsed minutes. No reservation, confirmed resource
allocation, approval or conflict engine is written in this phase.

Per-person invitation tokens are HMAC-derived from a random seed using a dedicated
server secret; only the seed and token hash are stored. New links carry the private
key in the browser fragment, outside the initial HTTP request. The landing page
reads it in the browser and exchanges it only when the planner selects **Continue**.
Previously issued query-string links remain supported. The same-origin Server Action
uses a fail-closed IP/reference rate limit and a service-only
transaction that checks the exact plan and grant and stores only a new session hash.
The public plan reference is a separate random UUID, distinct from the internal plan ID.
The per-plan HttpOnly, SameSite=Lax cookie is Secure in production. Every session read
checks the session and grant versions, expiries and revocations plus the cycle state and
deadline. Replacing or revoking one grant invalidates that grant's sessions only.
Reopening requires an audited Super Admin reason; archiving is terminal in Phase 1.
Invitations can be sent during Draft. An active link can be exchanged only when the
cycle is Open and the current time falls within the planning window.

Cycle date/time inputs and all deadline displays use the current `app_settings.timezone`.
Saving rejects a form rendered for an older timezone, and the database checks the
expected setting while holding a row lock so a concurrent settings change cannot alter
the meaning of the submitted times. Removing a participating ministry soft-removes its
plan, revokes all of that plan's grants and sessions transactionally, and records the
actor and time in the audit log. Re-adding the ministry reuses its historical plan but
never revives its old invitations or sessions. The cycle and plan locks serialize
removal with invitation creation and session exchange.

Each invitation version has a distinct outbox delivery identity. The worker derives the
link only on the server, never prints the calendar email body, uses one provider
idempotency key per delivery, and stops uncertain retries after 23 hours so an operator
can replace and resend. Existing provider idempotency is time-limited; payload changes
between retries can cause a provider rejection, which is reported as a failed delivery.
The planner route sends no-store/no-referrer headers and bypasses the service worker.
Verify hosting and analytics redaction for legacy query-string links and credential
exchange requests at deployment. The system-email logo loads from the public app
origin, while invitation links use the destination for their deployment.

### ADR-31 · Staff lifecycle and Super Admin invariants

Successful application logins write immutable `user.logged_in` entries. Invitation
acceptance is recorded exactly once and queues one idempotent branded notification per
active Super Admin. Every current Super Admin must be demoted before disabling; both the
UI and `set_user_active` enforce this, while the last-active-Super-Admin trigger remains
defense in depth.

### ADR-32 · Legal copy and auditable guest consent

`/privacy` and `/terms` render trusted repository Markdown without accepting raw HTML.
The guest review step requires one unchecked acceptance control linked to both documents.
The shared Zod schema, Server Action, and consent-only guest RPC all require acceptance.
`20260925130000_reservation_legal_consent.sql` stores both timestamps and version ids;
legacy and staff-created reservations retain null consent fields.

### ADR-33 · Reservation exports

CSV and PDF downloads are server-generated after a fresh staff-session and database
authorization check. Shared parsing applies the visible filters and optional dates. CSV
includes a UTF-8 BOM and neutralizes formula-like cells. The PDF is a landscape, paginated
brand report with repeated headers and contains no tokens or private admin notes.

**Revised in Phase 23 (`20261004100000_unbounded_reservation_export.sql`).** The original
version required both dates, capped the range at one year (defaulting to the current year),
and returned at most 1,000 rows. Now:
- `from` and `to` are optional bounds. With neither, every reservation matching the other
  filters is exported; the PDF header says "All dates". "Upcoming" still starts today.
- The RPC takes `p_offset`. The server reads pages of 1,000 (which is also the API's own
  per-response cap) until a short page ends the result. Ordering is deterministic (the id is
  the final tie-break), so paging never repeats or skips a row.
- A safety ceiling of 20,000 rows protects the serverless function's memory and time. An export
  past it fails with a 413 and a clear message instead of returning a silently truncated file.
- The new function accepts every call the old one did (the new parameters are optional), so
  the migration can be applied before the application is deployed.

### ADR-34 · Follow-up discovery, media, and request flows

- Reservation previews, occurrences, and staff reservation lists use year-inclusive compact
  dates. Calendar-only range labels may remain shorter when their context already establishes
  the year.
- `20260926100000_audit_log_date_filters.sql` moves inclusive local-date boundaries into the
  Audit Log RPC. Text, entity, and date predicates run before `count(*) over()`, limit, and
  offset; the client only controls URL state and debouncing.
- `20260926110000_room_image_gallery.sql` adds an ordered, four-path room gallery while
  preserving `image_path` as the primary compatibility field. A database CHECK/RPC validates
  count, uniqueness, and room-scoped paths; Storage independently limits JPEG/PNG/WebP files
  to 2 MB. The browser resizes to at most 1600 px and attempts WebP compression before upload.
  Phase 22 raised the accepted *source* size to 10 MB while keeping the stored cap at 2 MB:
  compression steps quality and then dimensions down until the file is under 1.5 MB, and an
  image that can't be brought under the cap is rejected with a clear message rather than
  uploaded. The first path in `image_paths` is the primary image, so choosing a primary is a
  reorder with no schema change.
  Public catalog reads retry without `image_paths` only when PostgreSQL reports that exact
  column as missing, keeping pre-migration local/rolling deployments available without hiding
  unrelated database failures.
- `20260926120000_recurring_reservation_requests.sql` stores guest recurrence inquiries apart
  from reservations. The service-role-only creation RPC writes the request, staff notifications,
  and guest audit entry atomically. Guests have no table access; active staff have read-only RLS.
  The public action adds Zod validation, minimum-fill-time/honeypot checks, HMAC-keyed IP/email
  rate limits, and versioned Privacy/Terms acceptance.
- Turnstile's script and iframe were observed loading under the production CSP. The production
  `110200` failure was traced to the widget authorizing `reservearoom.stonehillchurch.com`
  instead of the live `.org` hostname. Hostname Management was corrected to the exact FQDN,
  and a live review-step smoke test reached Cloudflare's `Success!` state without submitting a
  reservation. The app surfaces callback codes so operators can distinguish hostname
  authorization (`110200`) from blocked iframe/network traffic (`200500`) and transient
  challenge failures.

### ADR-35 · Staff reservation lifecycle emails

`20260926130000_staff_reservation_email_notifications.sql` completes the staff-facing
reservation lifecycle. Existing approval-required submissions retain `admin_new_request`,
while every newly inserted approved reservation queues `admin_reservation_created` through
an `AFTER INSERT` trigger. Staff-initiated cancellations are queued from the same trigger on
the one-way status transition; requester cancellations keep their existing transactional
queue call, preventing duplicate alerts. Recipients are the shared, de-duplicated set of
active staff who opted into email plus configured extra notification addresses. All messages
use the branded reservation outbox, staff-only admin links, requester-address reply-to, and
provider idempotency keys.

### ADR-36 · Consistent confirmations and rolling-schema compatibility

- Destructive yes/no actions use the shared Radix-based `ConfirmationDialog`, which provides
  branded presentation, alert-dialog semantics, focus management, keyboard dismissal, and a
  protected pending state. Native browser confirmation prompts are not used.
- Audit Log search normalizes punctuation into spaces, splits the query into terms, and requires
  every term to appear somewhere in the combined display label, raw action, actor, entity, id, and JSON metadata
  text. This lets copied display titles such as `Amenity created · Chairs` match even though their
  visible label is assembled from multiple database fields. Filtering still precedes counting and
  pagination. While application code is briefly ahead of this migration, a missing new RPC signature
  falls back to chunking the older RPC and applying the same display-label-aware filters before local
  pagination; the compatibility path is not used for authorization or other database failures.
- The room editor reads the ordered gallery through `admin_room_image_paths`. During the narrow
  rollout window where application code is ahead of the gallery migration, only a missing-function
  response (`42883`/`PGRST202`) falls back to the legacy `image_path`; authorization and all other
  database errors continue to fail closed.

### ADR-37 · Room detail galleries are interactive and progressively bounded

- Public room detail pages keep data loading and page composition on the server, while a
  narrow `RoomGallery` client component owns only the selected-image index.
- When a room has multiple images, every image—including the primary one—is exposed as a
  native thumbnail button. Pointer activation, Enter/Space keyboard activation,
  `aria-pressed`, a visible gold selected ring, and a polite status announcement all track
  the large preview. A single-image room retains the original static presentation.
- The image optimizer continues to allow only the public Supabase room-image path in
  production. Private-IP optimization is enabled only when the configured Supabase origin
  is explicitly `localhost` or `127.0.0.1`, which lets the E2E mock exercise real image
  switching without broadening production image access.

### ADR-38 · Recurrence guidance is staff-only, static, and tied to the live controls

- `/admin/recurring-guide` lives inside the authenticated portal, so both active Admins and
  Super Admins can use it while guests retain no access. The same permission-filtered
  navigation data exposes it in the desktop sidebar and mobile More sheet.
- The page is a Server Component with no data access or client state. Its eight scenarios map
  directly to the recurrence discriminated union and the labels on the New reservation form:
  every day, every-X-days, weekdays, weekly, monthly date, monthly ordinal weekday(s), yearly
  date, and yearly ordinal weekday.
- Each scenario includes concrete field settings, examples, and edge behavior. Shared guidance
  explains inclusive boundaries, the one-year/50-occurrence cap, room booking windows, atomic
  initial conflicts, future exceptions, DST wall-clock preservation, and individual-versus-series
  management. Calls to action link to `/admin/reservations/new#recurrence`; the form supplies a
  scroll target without introducing another client boundary.

### ADR-39 · Invitation resends reuse recovery tokens without weakening acceptance tracking

- A profile is eligible to resend only when it is active, has an `invited_by` value, and has
  no `invitation_accepted_at`. The Users & Roles page merges those profile fields with the
  existing Super-Admin-only user-list RPC and labels eligible rows as `Invitation pending`.
- The resend Server Action reasserts `users.manage`, validates the user id, and reloads the
  profile with the server-only service-role client before generating or sending anything.
  Accepted, bootstrap, disabled, and missing accounts fail closed even if a request bypasses
  the UI. A branded confirmation dialog protects the external email side effect.
- Supabase Auth cannot issue a second `invite` token for an existing Auth user, so resends use
  a fresh recovery token but retain the invitation email template. Password setup invokes the
  idempotent `complete_staff_password_setup` RPC for both invite and recovery setup sessions;
  only a still-pending invited profile can transition to accepted and enqueue the one-time
  Super Admin notification. Ordinary password resets therefore do not create acceptance events.
- This enhancement needs no schema migration: the required lifecycle fields and RPC already
  exist, and the service-role key, generated token, and provider credentials remain server-only.

### ADR-40 · Recurring-request acknowledgements share the durable system-email outbox

- `20260927100000_recurring_requester_confirmation_email.sql` adds an `AFTER INSERT` trigger
  that queues one `recurring_request_received` system email to the normalized requester address.
  The queue insert occurs in the same transaction as the request, and the existing unique
  event/entity/recipient constraint makes it idempotent. Applying the migration does not enqueue
  messages for historical requests.
- `system_email_context` now resolves the recurring request and its room without exposing either
  relation to guests. The public Server Action schedules an immediate post-response delivery
  attempt, while `/api/cron/email-outbox` retains durable retry coverage after crashes or provider
  failures.
- The branded acknowledgement repeats the request reference, room, preferred start/date range,
  free-form recurrence description, purpose, and attendance. It explicitly says the submission is
  not a confirmed reservation and that staff will follow up; it does not create or promise dates.

### ADR-41 · Recurring-request drafts use the configured time grid and survive validation

- The recurring-request page derives its time boundaries from the same public settings used by
  `/reserve`: `bookable_day_start`, `bookable_day_end`, and `booking_interval_minutes`. Start/end
  controls use the shared native-select presentation and 12-hour labels; end choices remain disabled
  until a start is selected and contain only later grid boundaries.
- The Server Action independently verifies that both submitted times are on the configured grid and
  that the start is not the final boundary. This keeps direct or modified POST requests aligned with
  the UI while preserving the existing end-after-start schema rule.
- The client keeps one controlled draft for every visible field. Hydrated submissions prevent the
  framework's automatic action-form reset and dispatch the same Server Action in a transition; the
  action also echoes safe submitted values on every error for progressive-enhancement recovery.

### ADR-42 · One staff email per recurring series, not per occurrence
- **Symptom:** after a recurring series was created, opted-in staff received many "New
  reservation" emails, each for a different date, delivered at about 6:25 AM over several
  days.
- **Cause:** every occurrence is an ordinary approved reservation, so the Phase 15 insert
  trigger queued one staff email per occurrence. A series can hold 50 dates, and each date is
  emailed to every opted-in staff member. Only the series summary was sent immediately; the
  per-reservation emails waited for the daily outbox sweep (`0 11 * * *`, about 6 AM Central),
  which delivers at most 50 per run. The queue therefore drained over several mornings.
- **Fix** (`20261003100000_series_staff_email_summary.sql`):
  - Reservations that belong to a series no longer queue the per-reservation staff email.
    This covers the initial dates and the daily top-ups.
  - An insert trigger on `reservation_series` queues exactly one
    `recurring_series_staff_created` email per staff recipient in the idempotent system-email
    outbox. It is rendered at delivery time, so the date list is complete.
  - Single reservations are unchanged, and cancellation alerts are unchanged.
  - Unsent per-occurrence staff emails left in the queue are deleted. Already-sent emails stay
    in the log.

### ADR-43 · Turnstile also protects the recurring-date request form
- **Gap:** the public recurring-date request form had the honeypot, the 3-second fill-time
  check and rate limits, but no Turnstile, so it was the weaker of the two public forms.
- **Change:** the form renders `TurnstileWidget` and sends the token as a hidden `turnstileToken`
  field. The Server Action verifies it after the cheap checks (honeypot, fill time, field
  validation) and before the rate-limit counters or any database write. A failed
  verification returns a recoverable message and keeps everything the visitor typed. When
  Turnstile isn't configured, both the widget and the check are off, as for `/reserve`.
- **Action binding:** each form's widget uses its own Cloudflare action label
  (`TURNSTILE_ACTIONS` in `src/lib/security/turnstile-actions.ts`: `reserve`,
  `recurring-request`), and `verifyTurnstile` accepts a token only for the action it was told
  to expect. A token minted on one form can't be submitted to the other.
- **Single use:** the form sends the token it holds, then immediately starts a fresh challenge,
  and blocks submission with an inline message until the new token arrives.
- **Verified** against Cloudflare's published test keys in a real browser: the widget renders
  in the form, a token reaches the server, and the server's siteverify call rejects the test
  token's `example.com` hostname, showing the check is live. The accepted path is covered by
  unit tests.

### ADR-44 · Recurring-request drafts and capacity feedback
- **Draft persistence:** a refresh used to clear the whole recurring-request form. The form now
  saves its text fields to `sessionStorage` as the visitor types and restores them on load.
  - **Why `sessionStorage`:** it survives a refresh but is scoped to the tab and discarded when
    the tab closes. The draft holds a name, email and phone number, so it shouldn't outlive the
    visit on a shared computer, which `localStorage` would allow.
  - **Consent is never stored.** The Privacy Policy / Terms checkbox must be ticked again for
    every submission, so consent stays an explicit, auditable act.
  - **Restored data is untrusted.** It is length-capped, and the room, date, times and an
    end-before-start pair are re-validated against what the form currently offers. Damaged or
    blocked storage simply gives an empty form.
  - **Other details:** the original form-shown time (`startedAt`) is kept with the draft, so a
    restored form isn't rejected by the 3-second minimum-fill check. Turnstile tokens are never
    stored. A sent request clears the draft, and "Start over" clears it on demand.
- **Capacity feedback:** the form receives each room's capacity and reuses the shared
  `CapacityWarning`. It is informational only, matching ADR-4: it never blocks sending and
  never changes the entered number.

### ADR-45 · The 3-step reservation form survives a refresh
- **Same model as ADR-44** (tab-scoped `sessionStorage`, consent never stored, restored data
  treated as untrusted), extended for a multi-step form:
  - **Step restored:** the visitor lands on the step they were on, but never past one whose
    answers no longer validate. The saved answers are run through `reservationSchema`, and a
    failure in the schedule or details fields sets the step back to that point.
  - **Offerings re-checked:** the room must still exist, the date must be today or later and
    within that room's booking horizon, and the ministry must still be offered (or be "Other").
    Availability is not stored; the server and the database still decide conflicts at submit,
    and a conflict returns the visitor to step 1 as before.
  - **Links:** a draft records the URL pre-fill (room, date, times) it was started from.
    Opening a differently pre-filled link ignores and clears it, so an availability link is never
    overridden by an old draft, while a plain refresh (same URL) restores.
  - **Bot check unchanged:** the form-shown time (`startedAt`) is saved with the draft, so the
    3-second minimum-fill rule keeps counting from when the form was first shown. A refresh can
    neither restart that clock (blocking a real visitor) nor be used to skip it.
  - **Cleanup:** an untouched form removes its draft, "Start over" clears it, and the
    confirmation page clears it after a successful submit.
- **Implementation notes:** saving is driven by `useForm().subscribe` rather than `watch`, which
  keeps the component compiler-compatible; the one-time restore sets state from an effect, with
  a documented lint exception, because browser storage can't be read during server rendering.

