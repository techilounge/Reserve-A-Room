# Church Calendar — Phase 0 architecture and implementation plan

**Current checkpoint — Phase 10 dry-run foundation:** Phase 9 is **approved** at
`70470867d9b6560839457a5fe34bde93e2e2fdde`. Accepted exact-SHA results: typecheck,
lint, 250 unit tests, 216 database tests, production build, 121/121 Playwright tests
without skips, and nine real PostgreSQL public-approval races; Vercel succeeded.
Phase 10 is authorized for the WordPress foundation only: discovery first, then
provider-justified append-only sync metadata, mapping, durable bounded outbox and
staging/dry-run tests. No live publishing. Stop for owner/reviewer approval before
Phase 11, import/reconciliation, production deployment or merge. The owner separately
authorized the live database migrations on 2026-11-29.
Representative calendar-client checks, real provider email, conflict-engine profiling
and hosted runtime verification remain release gates.

**Phase 10 discovery findings:** public inspection found an Events Calendar archive
and a separate Elementor calendar widget with an unknown configured source, differing
visible results and an event-time discrepancy. Public event routes are advertised, but
authenticated staging capabilities and safe create/update/cancel semantics are not
yet verified. See [WordPress discovery and staging checklist](CHURCH_CALENDAR_WORDPRESS_DISCOVERY.md).
The owner selected `/events/` and requires a provider-neutral publisher interface with
The Events Calendar as the first replaceable adapter; Reserve-A-Room and its JSON/ICS
feeds remain authoritative and independent. The owner confirmed HostGator lacks space
for staging and supplied WordPress `7.1.5`, The Events Calendar `6.18.5`, Events
Calendar Pro (since upgraded to `7.8.5`), and fixed WordPress timezone `UTC−5`.
The screenshot confirms site-wide timezone display. The provided Pro archive's
plugin header confirms `7.8.5`. Local tests verified matching versions, timezone
behavior, HTTP application-password authentication, a spring-DST all-day event,
independent occurrence updates and withdrawal, and positive recovery after an
uncertain create. Repeating a create with the same slug still creates a duplicate.
See [local results](CHURCH_CALENDAR_WORDPRESS_DISCOVERY.md#local-provider-evidence).
Hosted authentication remains a separate gate.

**Phase 10 implementation:** `20261129100000_calendar_sync_dry_run.sql` adds a
private, dry-run destination, per-occurrence checkpoints, bounded leased jobs and
the transition audit. The provider-neutral mapper prepares requests for The Events
Calendar from the public occurrence projection. Staff can inspect results and a
Super Admin can start a manual batch at `/admin/church-calendar/publication`.
External transport remains out of scope for the review branch.
Local verification passed typecheck, lint, 258 unit tests, 217 database tests,
the production-mode build, 121/121 Playwright tests, and the native PostgreSQL
public room approval and competing sync-claim checks at read committed.

**Live database rollout — 2026-11-29:** All 29 Church Calendar migrations from
`9f8749c` through `20261129100000` were applied in a single transaction through the
authenticated Supabase SQL editor after the CLI returned 403. The exact batch passed
a native PostgreSQL rehearsal. The live ledger contains 53 entries. All 53 existing
bookings matched the pre-migration checksum, and the production admin calendar
rendered reservations. The Vercel preview Church Calendar and public JSON feed
loaded with zero public events. Zero bookings were linked to church events, and zero
calendar emails were queued by the migration. The production application is still at
`1f287ee`. Because the two deployments share Supabase, approvals and invitations in
Preview can affect live bookings or enqueue real emails that the current production
worker cannot render.

**Production app preflight — 2026-11-29:** Vercel Preview succeeded for `9f8749c`.
Typecheck, lint, 258 unit tests, 217 database tests, a production-mode build and six
focused Chromium tests passed. A local PostgreSQL benchmark returned 5,472 conflict
records from 2,880 synthetic occurrences in 2.96–3.48 seconds. The conflict review
screen requests one unpaginated RPC response. Verify completeness at the hosted
Data API row limit. Vercel has no configured planner invitation secret in its project
or shared variables. Production application rollout awaits release review, production
configuration and the remaining runtime verifications.

**Release follow-up — 2026-11-29:** The owner confirmed approval of both planner
additions in `docs/CHURCH_CALENDAR_LEGAL_DRAFT.md`, effective November 29, 2026.
`/privacy` and `/terms` use that wording and `2026-11-29` for new guest and planner
acceptance records. The planner form checks that the enabled policy versions match
the published documents before showing or processing the acknowledgment. The Conflict
Center requests 25 ordered results plus one look-ahead row from the existing staff
RPC and returns to the same page after a decision. No schema change is required.

**Public calendar experience follow-up — 2026-11-29:** The public month agenda
has clearer month controls, date and location summaries, and distinct empty and
retry states. Event details share the agenda’s timezone-aware date formatting.
**Add to my calendar** copies the stable subscription URL with a selectable
fallback, links to Google Calendar’s **From URL** screen, and distinguishes the
one-time file download. The rollout check still needs an anonymous synthetic feed
to verify Google Calendar refresh and cancellation behavior. No migration is
needed for this UI change. Local verification includes the clipboard success and
fallback paths, `.ics` download, keyboard focus return, and the approved-to-cancelled
event journey. Desktop light and mobile dark dialog scans found no axe violations
or horizontal overflow. Typecheck, lint, the isolated production-mode build, 258
unit tests, 217 database tests, and all 123 Playwright tests passed. Use the
`codex/church-calendar-phase1` Vercel Preview for hosted UI review.

**Plain-language follow-up — 2026-11-29:** Public calendar copy explains how to
add a calendar by link and download a one-time copy. The developer feed is documented
in `README.md`. The app audit also replaced infrastructure and processing terms in sign-in,
security checks, booking notices, staff calendar tools, planner screens, and emails with
user actions and plain status messages. See the writing guidance in `AGENTS.md`.

**Help Center follow-up:** The illustrated guides cover booking and following the
calendar, submitting ministry events, approving and changing events, and managing
planning cycles and invitations. Guide articles use stable IDs, topics, reader
roles, search terms, numbered steps, and expected results in `src/lib/help/articles.ts`.
Search receives only the articles allowed for the current reader. Staff and planner
pages and screenshot requests validate access on the server. Screenshots are local
captures of fictional data from the Playwright mock, stored outside `public`.
Future support tools can reuse the structured guide content after enforcing the
same reader permissions. No database migration is needed.

Guide design references include [W3C guidance on meaningful image alternatives](https://www.w3.org/WAI/tips/writing/),
[W3C guidance on announcing result counts](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html),
and the [GOV.UK service standard for simple tasks](https://www.gov.uk/service-manual/service-standard/point-4-make-the-service-simple-to-use).

**Planner invitation follow-up — 2026-11-29:** A received invitation reached a page
without the private key while its cycle was still in Draft. Calendar Setup now
explains when a draft cycle’s invitations become usable and distinguishes queued
delivery from sent email. New links carry the key in the browser fragment and
retain the explicit **Continue** exchange. Older complete links still work, and
incomplete links now give specific recovery steps. System email loads its logo
from the public origin. Typecheck, lint, 258 unit tests, 217 database tests,
and seven Chromium tests against an isolated production-mode build passed. No
migration or policy change is required for this fix. For hosted QA,
use an isolated synthetic invitation and verify the email-to-browser handoff with
Preview access already established.

**Planner experience follow-up:** **Open my ministry plan** confirms the invitation.
After sign-in, the planner sees either an **Invitation confirmed** card with a
**Check again** action, the agreement and **Agree and start planning**, or the
events and submission workspace. The signed-in page shows the ministry, the plan
deadline, and the date range for events as separate information. The Help Center
uses the new labels. Eight focused browser tests passed, including the invited
planner’s transition from waiting to agreement without requesting a new link and a
320px dark-mode accessibility check. The policy activation below is still a release step.

### Planner policy rollout

The owner approved launching the Church Calendar and Planning Form with external
subscriptions disabled. Keep `PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED` unset or
false in Production. Verify `/calendar` works, **Add to my calendar** and its guide
are absent, and both public feed endpoints return 404. The isolated Google
Calendar subscription test passed on December 2, 2026. Enabling the feeds is a
separate rollout. No schema change is required for the split launch.

**Live split launch — 2026-12-01 Central:** GitHub merged PR #1 as `df5153b`.
Vercel deployed the merge to the live domain. The public calendar, reservation
and availability pages, and the approved legal pages passed live checks. Both
feeds returned 404, and the subscription guide was unavailable. The live
planner policy returned enabled with `2026-11-29` for both documents and
one active open cycle, the 2027 Church Calendar. The release checks passed
260 unit tests, 217 database tests, and all 125 browser tests.

**Planner and Calendar Setup follow-up — 2026-12-02:** The event form divides
work into Event details, Dates and times, and Requests and sharing. Planners can
save a draft early and use Back without losing entries. Location controls room
and setup fields, schedule type controls date inputs, and public visibility
controls public descriptions and contact details. Calendar Setup offers Manage
cycles, Create a cycle, and Resources. Select one cycle and search its ministry
list. Invitation actions return to the selected ministry. Shared notifications
use semantic colors and dismiss automatically. The Help Center follows the
updated steps. The follow-up was reviewed on the `codex/planner-workflow`
Vercel Preview. It required no migration.
Typecheck, lint, 260 unit tests, and all 18 focused Chromium tests passed on
the updated workflows using the isolated production-mode build.

The owner approved merging the follow-up after correcting invitation feedback.
Calendar Setup shows **Invitation resent** once the provider accepts a
replacement. A failed send shows a warning. If sending takes longer, the page
confirms that the link was replaced and points staff to the email status.

**Live planner workflow release — 2026-12-02 Central:** PR #2 merged as
`cc0c3f7` after all GitHub checks passed, including 125 browser tests.
Vercel reported a successful production deployment. Live smoke checks returned
200 for the public calendar and reservations and 404 for both subscription feeds.

**Google Calendar verification — 2026-12-02 Central:** The anonymous QA feed
kept both original event identifiers, raised their sequences from 0 to 1,
updated the December 6 event time, and marked the December 7 event cancelled.
Both original events had appeared in Google Calendar. On the same subscription,
Google showed the December 6 event once at 1–2 PM Central instead of noon–1 PM.
The December 7 event was absent. An earlier check about 48 minutes after the feed
update still showed both original entries. The exact refresh time is unknown.
The live public calendar returned 200 and both subscription feeds returned 404.

**Public Calendar Month view:** The public calendar opens in Month view and
offers List view as an option. Month shows multi-day events across all of
their dates and lets visitors select a date for its events. The selected month
and view stay in the address, including the return from an event’s details.
No database migration is needed. The owner approved merging after making Month
the default on December 2, 2026 Central Time.

**Staff calendar import:** Admins and Super Admins select a planning cycle and
year in `/admin/church-calendar/import`, download the CSV template, review the
file, and confirm the ready rows. The database records stable Event IDs and
staff-attributed submission revisions, so retries and re-uploads avoid
duplicates. Approved events retain their current publication until staff
approve an imported revision. A 30-minute preview is rechecked before saving,
and the receipt includes created, updated, skipped, and failed counts.
Apply `20261202190000_church_calendar_import.sql` to the target database before
enabling the import on a hosted deployment.

After release approval, configure a distinct production `CALENDAR_PLAN_LINK_SECRET`
in Vercel and deploy the reviewed build. Verify `/privacy` and `/terms` visibly serve
the approved planner wording and effective date. Then enable the planner policy in
the live Supabase project with a privileged SQL session before inviting planners.

```sql
update private.calendar_planner_policies
set enabled = true,
    privacy_version = '2026-11-29',
    terms_version = '2026-11-29'
where id
returning enabled, privacy_version, terms_version;
```

Check that the update returns one enabled row with both expected versions. The portal
requires the current acknowledgment per invitation grant. Existing acceptance
records retain their original versions. Disable the planner policy if the app
deployment is rolled back to a version serving earlier documents.

**Phase 9 review follow-up:** the reviewer technically approved `9b3989ceb78567acaa7dfbb3a127acb0a49b040d`;
the owner approved minimal cancellation notices, including public-to-internal
transitions. Final Phase 9 approval and Phase 10 authorization have since been granted.
Append-only `20261115100000_calendar_publication_history.sql` records only IDs,
timing, state and sequence for publicly approved occurrences. Deferred reconciliation
captures the final state of the atomic approval/replacement/cancellation transaction;
it never copies private descriptions or reasons. ICS uses same-UID, higher-sequence
`STATUS:CANCELLED` entries; JSON has only UID, status, sequence and last-modified.
Normal public pages omit withdrawals. Retention is the later of 90 days after
withdrawal and 30 days after the last public end. Republishing supersedes a tombstone
with a higher sequence. Previously public identities unknown at migration time are
not guessed; existing currently public commitments are initialized. Exact-SHA
quality gates and review are complete. Hosted migration status is recorded above.
Production deployment, merge and live WordPress publishing remain outside this phase.

**Historical authorization:** Phase 8 is **approved** at
`f1af1276cd34896d90eab71d8b9426d14d296e86`. Exact-SHA typecheck, lint,
245 unit tests, 215 database tests, production build and 119/119 Playwright tests
passed without skips; Vercel passed. **Phase 9 is authorized** for an accessible
public calendar and privacy-safe ICS/JSON feeds of approved public commitments,
stable identities, timezone/all-day correctness and caching. The owner has approved
the cancellation behavior and retention described above.
Phase 9 review excluded merge, production deployment and hosted migrations.
Real-provider email checks and conflict-engine scale profiling remain pre-release
requirements.

**Phase 9 implementation for review:** `20261114100000_calendar_public_feed.sql`
adds anonymous allowlisted reads over current approved public commitments. The
responsive `/calendar` agenda links to stable logical occurrences; bounded JSON and
ICS feeds use UTC timed events, exclusive all-day end dates, stable UIDs and sequence
numbers. ETags revalidate against live database state; ICS fails explicitly above
5,000 events rather than truncating. Cancellation tombstones are implemented in the
follow-up above. Full quality gates
must run on the final commit before pushing only the review branch for Phase 9 review.
This change has not been applied to any hosted database.

**Historical authorization:** Phase 7 is **approved** at
`7b46d46a97e0cb262adf578db72fd581e70e7fd2`. Exact-SHA verification passed
typecheck, lint, 243 unit tests, 210 database tests, production build, and 117/117
Playwright tests without skips; Vercel passed. **Phase 8 is authorized** for the
planning dashboard and automation: progress and conflict metrics, durable idempotent
reminders, and copying prior plans as drafts with explicit date review. Copies must not
carry approvals, conflict decisions, reservations, or allocations. Do not merge,
deploy production or apply hosted migrations. Phase 9 was subsequently authorized.
Realistic-scale conflict-engine profiling remains required before release.

**Phase 8 review checkpoint:** reviewed at `e58768a93f69a398c323c11f7d30c5e0380259a3`.
Exact-SHA typecheck, lint, 245 unit tests, 213 database tests, production build and
119/119 Playwright tests passed without skips. The reviewer approved the architecture
with one required reminder-delivery fix, subsequently approved at `f1af1276`. The planning dashboard uses an active-staff aggregate
RPC and exposes cycle/ministry progress, hard/planning conflict counts and warnings.
`20261112110000_calendar_plan_reminders.sql` records one reminder identity per
planner grant/version, deadline revision and milestone; the protected cron queues
due notices through the existing branded system-email outbox. Deadline edits and
reopenings advance the revision, and delivery rechecks current plan and grant state.
`20261112120000_calendar_copy_prior_drafts.sql` copies submitted event details only
into an earlier-unsubmitted plan for the same ministry. Copied events start without
dates, room/resource requests or commitments; an explicit planner date review tied to
the current draft version is required by the database before submission, including
duplicates. Append-only remediation `20261113100000_calendar_reminder_milestones.sql`
shares milestone calculation between queueing and delivery, rejects queued messages
from an earlier milestone, and applies the seven-day overdue window on delivery, even
on a first attempt. Exact-SHA remediation verification and final Phase 8 review are
complete, as recorded above.

**Checkpoint:** Phase 6 is approved at `38d7ca381d2cd30bea9b55a68e089b10e135b3ad`. Exact-SHA verification passed typecheck, lint, **241 unit tests**, **208 database tests**, production build, **114/114 Playwright tests** with no skips, and the complete native PostgreSQL room, resource and exclusive-event approval, submission/approval and resource-allocation race matrices at all three isolation levels. Vercel reported success. **Phase 7 is authorized:** implement the Church Calendar view, filters/layers, year view, mobile agenda and accessible keyboard controls; rename the existing `/admin/calendar` to Room Schedule. No new schema unless a measured read-model/index requirement justifies an append-only migration. No merge, hosted migration or production rollout is authorized.

**Phase 7 implementation for review:** `/admin/church-calendar` is the staff master
calendar; `/admin/calendar` remains the Room Schedule, and Super Admin configuration
is at `/admin/church-calendar/setup`. The master view supports year, month, week,
day and agenda, mobile navigation, date links, and filters/layers. Migration
`20261110100000_calendar_master_read_model.sql` adds bounded staff-only reads without
new tables or indexes: an isolated 1,200-occurrence fixture showed the old RPC
returned 1,200 rows / 615,601 JSON bytes for a 30-day view containing 30 rows.
Calendar-linked holds are omitted from the separate room layer. Conflict output is
range-bounded, but the underlying existing conflict engine still evaluates the full
active set and requires realistic-scale profiling before release. The review SHA
`ef86261593a24c51b2d9ad349340f82ab77ee0dd` passed typecheck, lint, 241 unit tests,
210 database tests, production build and 116/116 Playwright tests without skips.
The reviewer requires an occupancy-based conflict-indicator fix before approval.
The remediation is the commit containing this checkpoint (`git log -1` reports its
SHA); append-only migration `20261111100000_calendar_master_occupancy.sql` exposes
immutable occupancy to staff and covers conflicts across displayed date boundaries.
The initial full browser run exposed and prompted correction of an existing dark-mode
notification-badge contrast failure when the new fixture brought unread notices to ten.
The remediation passed the full gates and was approved at `7b46d46a97e0cb262adf578db72fd581e70e7fd2`.

**Phase 6 implementation and review remediation:** `20261108100000_calendar_reservation_guards.sql` adds
the private reservation capability and a calendar-linked reservation guard; it exposes
no approval or cancellation RPC. Snapshot room, occupancy and food are independently
checked, and ordinary mutation is rejected. `20261108110000_calendar_commitment_ledger.sql`
adds unexposed commitment identity and history guards. Private approval/replacement
and cancellation prototypes, approved conflict handling, occurrence cancellation and
transactional notices are in local migrations through `20261108160000`.
`20261108170000` serializes planner submission with approval, and `20261108180000`
grants staff mutation interfaces; the UI is enabled locally. The two required review
fixes use `20261109100000_calendar_approval_contact_and_audit.sql`. Complete verification
ran on the exact remediation commit and the reviewer approved it. No hosted migration
or production rollout is authorized.
The complete and current handoff is in `AGENTS.md`.

### Phase 5 conflict foundations

- `20261106100000_church_calendar_conflicts.sql` distinguishes hard operational and
  policy blocks from planning conflicts and attendance/capacity warnings, using the
  current immutable submitted snapshots, confirmed resource allocations and existing
  reservations. On-site exclusivity covers the property and full occupancy, but not
  offsite/virtual events; church-wide scope alone never implies exclusivity. A Super
  Admin can adjust the large-event threshold, initially 100; room capacity remains a
  separate warning. Planner conflict guidance is scoped and non-identifying.
- Follow-up migration `20261107100000_calendar_conflict_decision_context.sql` stores
  append-only typed decisions: planning conflicts require an `advance` selection;
  warnings require an `acknowledge` reason with no selected event. PostgreSQL derives
  immutable historical context and audit metadata from the same submitted/operational
  facts and policy revision that generate the current fingerprint. Legacy preview
  decisions remain explicitly incomplete history and require a new typed decision.
  Hard blocks cannot be decided away.
  Phase 5 does not approve an event, allocate resources, or create room reservations.
  Since no approved calendar-event state exists yet, Phase 6 must add its operational
  exclusivity comparisons and revalidate all decisions in the approval transaction.
- The current conflict query considers every active submitted occurrence and the staff
  list is unpaginated. Profile realistic full-cycle workloads and introduce bounded
  querying/pagination where needed before release; the present tests do not establish
  performance at the maximum supported planning scale.

- Review follow-up: migration `20261105100000_calendar_active_plan_resource_demand.sql`
  excludes inactive plans from provisional demand and retains active
  `changes_requested` plans' last submitted snapshot. On restoration, a revision floor
  prevents the old proposal from reappearing or being allocated until a new submission;
  the admin page explains the required new invitation and revision. Historic submissions
  and confirmed allocations remain intact. Run full quality gates and real PostgreSQL
  concurrency races on the follow-up commit, then push only the review branch.

### Phase 4 resource foundations

- `20261104100000_church_calendar_resources.sql` adds an allocation ledger,
  ungranted private allocation/release primitives, resource-row serialization, and
  endpoint-sweep availability. Confirmed usage and current submitted proposal demand
  are separate; an allocation replaces its corresponding provisional request in totals.
  Resource edits preserve inactive/historical records and reject reductions below peak
  concurrent confirmed use. No approval or operational room reservation is exposed.
- Resource management includes a staff-only demand view of bounded date ranges. The
  durable real PostgreSQL race harness is `scripts/test-calendar-resource-concurrency.mjs`;
  it accepts only an empty loopback `calendar_race_*` database. Run it and the complete
  quality gates on the final SHA; report the actual results with the review request.
  Phase 6 must build approval and multi-resource lock ordering on top of these private
  primitives, including cycle/event revalidation and atomic room coordination.

- Phase 3 review follow-up: `weekdays`, `yearly_date`, and `yearly_nth_weekday`
  have a fixed interval of 1; the UI hides the interval, the Server Action rejects
  manipulated values, and append-only migration
  `20261103100000_calendar_fixed_recurrence_intervals.sql` enforces the rule on
  draft writes and new submissions. The constraints are `NOT VALID` to preserve
  pre-existing historical rows without silently changing their meaning; an old
  incompatible draft must be reviewed and saved again before submission. Daily,
  weekly, and both monthly rules retain adjustable intervals. The follow-up was
  approved; preserve the invariant when extending recurrence.

### Phase 3 local implementation

- Append-only migration `20261102100000_church_calendar_occurrences.sql` adds
  provisional occurrence and request tables, per-occurrence room/resource
  exceptions, and immutable submitted occurrence/request snapshots. Submission
  materializes atomically from typed submitted inputs, not live drafts. Specific
  date UUIDs select stable occurrence identities; removed future dates are
  superseded, and duplicated events obtain different identities.
- Occurrence generation allows at most 1,200 instances per event. It preserves
  local wall-clock times, rejects nonexistent local times, and chooses PostgreSQL's
  standard-time (later) instant for ambiguous fall-back times. All-day intervals
  run from local midnight to midnight after the inclusive last date; setup and
  cleanup expand occupancy in elapsed minutes without changing event times.
- Planners can review complete draft dates and edit per-date room/resource requests
  before their first submission or during a revision. Saving a valid schedule or an
  exception transactionally recomputes the draft projection while preserving explicit
  exceptions; incomplete or invalid drafts have no current preview. Staff continue to
  see immutable submitted occurrence/request snapshots. No
  operational reservation, confirmed resource allocation, conflict resolution,
  approval, or booking-horizon bypass is added. Existing `reservation_series`
  recurrence remains separately capped at one year and 50 instances.
- Real multi-connection PostgreSQL concurrency, real-provider delivery, legal
  approval, planner notifications, and production log redaction remain release
  checks. Phase 3 is for reviewer approval; do not begin Phase 4 or deploy.

### Phase 2 implementation handoff

- Review remediation appends `20261031100000_calendar_phase2_review_fixes.sql`:
  previously submitted events can be soft-withdrawn during a revision; their last
  submitted snapshot stays visible to staff until resubmission and remains immutable
  thereafter. Withdrawal also checks the event's draft version so a stale form cannot
  discard another planner's newer edits. Specific-date entry IDs are retained across edits and removals are
  tombstoned; individual date entries have their own start/end dates and times.
  All-day schedules retain an explicit flag in drafts and snapshots and do not
  require wall-clock times. Existing data is backfilled; a previously destroyed
  historical date identity cannot be reconstructed and receives a new stable ID.
- The reviewer requires a complete Playwright run against the **exact final commit**,
  after all changes and before pushing. Run typecheck, lint, unit and database tests,
  a production build, and the entire Playwright suite on that same SHA. If a fix or
  documentation edit changes the commit, rerun the complete verification on the new
  SHA; record results in the response without amending the verified commit afterward.
- Submission and change-request notifications are a **production release blocker**:
  implement and verify branded delivery to planners and staff before release. Keep the
  existing policy gate disabled until church owner/legal approval of the legal wording.
  Primary/Secondary uniqueness remains a non-blocking owner decision.

- `20261030100000_calendar_planning_portal.sql` appends private planning events,
  typed schedules and request templates plus immutable per-submission snapshots;
  all public tables have RLS and no direct browser/service-role table grants.
  Drafts may have incomplete schedules, but a submission requires complete dates,
  times and recurrence fields. Inactive selections stay visible and must be removed
  before submission. Room/resource requests are not reservations or allocations.
- `/calendar-plan/[reference]` includes an individual/versioned policy gate, draft
  create/edit/delete/duplicate, selected dates and recurrence inputs, requested rooms,
  co-sponsors and resources, submission and session-specific Sign Out. Staff can view
  submitted snapshots and request changes in `/admin/calendar-submissions`. Earlier
  submitted revisions remain immutable while changes are made.
- The policy configuration starts disabled and is not enabled in this branch. The
  proposed wording in `docs/CHURCH_CALENDAR_LEGAL_DRAFT.md` is explicitly for
  owner/legal review, not publication; approved version identifiers and approved public
  terms require a separate reviewed configuration change before a release. Primary and
  Secondary labels remain descriptive until the owner decides whether they are unique.
- At the Phase 2 checkpoint there were no persistent occurrences, conflict engine,
  allocations, or live WordPress synchronization. PGlite
  serializes test connections; real multi-connection race verification and preview
  hosting-log redaction remain pre-release checks. The planner proposal workflow does
  not send submission or change-request emails in this phase; notification automation
  remains later work.
- Verification: `npm run check` passed typecheck, lint, 35 unit files / 233 tests,
  and 14 database files / 167 tests. The production build passed with hosted Supabase
  and Resend credentials disabled; the focused database file passed 8/8 after that
  build. The existing complete Playwright suite passed 108/108 on the preceding
  iteration; after the final targeted changes, the mobile planner workflow and the new
  staff page's light/dark accessibility tests passed 3/3. No tests were skipped.
- Historical next step was Phase 2 review, which is now complete. The owner/legal
  decision on the draft wording and the Primary/Secondary uniqueness choice remain open.
  Phase 3 is authorized; production merge, deployment, hosted migration, and policy
  activation remain unauthorized.

### Phase 1 implementation handoff

- Append-only migration `20261029100000_church_calendar_phase1.sql` implements cycles, ministry participation, independent planner grants and hashed sessions, minimum resources, a private invitation-delivery ledger, Super Admin management RPCs, service-only session/catalog RPCs, auditing, RLS and grants. No event, occurrence, submission, or allocation schema is included. The public planning reference is a random UUID distinct from the internal plan ID. Plan submission/revision state is intentionally deferred to Phase 2.
- Invitations use the existing system outbox and branded Resend sender. Each replacement creates a new delivery identity and revokes that planner's previous sessions; expired and revoked grants do not count toward the serialized five-active limit. Non-consuming GET plus a user-initiated, rate-limited POST creates an HttpOnly scoped session. Calendar invitation bodies are withheld from logs. Failed or skipped delivery is shown to Super Admins; uncertain retries stop after 23 hours. Confirm request-log and analytics query-string redaction in any deployment.
- `/admin/church-calendar` manages cycles, participation, invitations and resources. A confirmed Super Admin removal soft-removes the plan and revokes its grants and sessions; re-adding restores participation without reviving access. `/calendar-plan/[reference]` confirms and shows access/cycle information only; the planner form and legal acknowledgment belong to Phase 2. Times use `app_settings.timezone`, with stale form/transaction checks. Archive is terminal in Phase 1; reopening review/finalized cycles requires an audited reason. Updating the deadline adjusts currently active grants but does not revive expired grants.
- Required new server-only configuration: `CALENDAR_PLAN_LINK_SECRET`, an independent random value of at least 32 characters. Rotating it requires replacing and resending outstanding invitations. Verify Resend, sender, cron, rate-limit and service-role configuration in an isolated environment. Do not use a preview against the production database.
- Review-fix verification: `npm run typecheck` and `npm run lint` passed; `npm test` passed 35 files / 233 tests; `npm run test:db` passed 13 files / 159 tests; `npm run build` passed with Supabase and Resend credentials disabled; and the complete Playwright suite passed 108/108. The focused calendar file passed 3/3 after final audit/error-message refinements. No tests were skipped. The earlier Phase 1 browser run exposed two existing fixture timing/date collisions, which were corrected before the successful rerun.
- Limitations to verify before release: real Resend delivery, deployment request-log/query-string redaction, and genuinely concurrent Postgres transactions (PGlite serializes its local connection). No production deployment or hosted migration has occurred. Stop for owner review after Phase 1; legal language requires owner/legal approval before the Phase 2 portal is released.
- The Phase 1 migration was changed in place only because it has not been applied to a hosted database. Once it is applied, use append-only migrations. Phase 2 review follow-ups: ask the owner whether Primary and Secondary are descriptive labels or must be unique (the reviewer recommends one of each and up to three Additional planners); provide an explicit planner Sign Out action for shared computers. These are not Phase 1 blockers and must not be implemented before Phase 2 is authorized.

**Owner decisions:** cycle maximum three years; architectural occurrence maximum 1,200 for Phase 3; each plan allows at most **five active, unexpired, unrevoked independently managed planners**, including primary, secondary and additional contacts. Revoked or expired grants do not count. Only Super Admin may reopen a cycle, with a required audited reason. The Phase 5 review supplied initial on-site occupancy exclusivity and a configurable large-event threshold of 100; overnight, outside-hours and non-grid exceptions are disabled pending Phase 6 policy; the Phase 9 public cancellation policy is recorded above. Plan per-planner/per-version first-access acknowledgment, with legal review of draft terms before Phase 2 release. WordPress writes are out of scope.

**Repository at start of correction:** `codex/church-calendar-management` was clean at `03b721c00a2f8debc23603d9d663a0b6d8636c7e`; local `main`, `origin/main`, and the read-only GitHub `main` query all resolved to `1f287eecb0979f40339011a49ab3b99508ec6514`. The branch was **one commit ahead and zero behind** that main. `03b721c` combines this Phase 0 plan/ADR and handoff with unrelated dependency, Auth, abuse-control, email, cron, UI, test and migration changes. The same SHA was pushed to `preview/security-remediations-2026-10-27`, which Vercel reported as a successful Preview build; that does not prove the migration exists on the preview database or that runtime email is ready. The security migration `20261027100000_email_delivery_retry_guard.sql` is in the branch, but no hosted migration or production deployment was confirmed in this correction.

**Separation strategy:** preserve the shared `03b721c` history and preview branch. This correction is a distinct documentation-only calendar commit. For an independently reviewable calendar branch later, start a new branch from the then-current verified `main`, copy the complete final `docs/CHURCH_CALENDAR_IMPLEMENTATION_PLAN.md` from this branch with `git restore --source <reviewed-calendar-commit> -- docs/CHURCH_CALENDAR_IMPLEMENTATION_PLAN.md`, and apply only the proposed calendar ADR/checkpoint hunks to `docs/ARCHITECTURE.md`/`AGENTS.md` after reviewing their main versions. Commit those calendar-only files and review `git diff --name-status main...HEAD`. Do not cherry-pick the mixed `03b721c`; its calendar plan was first added there, so blindly cherry-picking the later correction alone onto `main` would also fail or omit context. Keep the unrelated security plan/code on its own existing preview branch and review/deploy independently. Do not force-push, reset, merge, or delete either workstream.

## 1. Existing application and boundaries

- `reservations` is the operational room hold, with `[start_at,end_at)` GiST exclusion for `pending` and `approved` records. The trigger `private.validate_reservation` enforces room active/reservable state, lead time, horizon, a single local day, daily bookable hours, grid alignment, and policy snapshots. `private.enforce_status_transition` validates lifecycle. Several required fields include requester identity, E.164 phone, ministry selection and a guest-token seed/hash. Calendar-created rows need explicit, verified field mappings and must not accidentally generate guest-manageable links or duplicate reservation emails.
- `reservation_series` stores staff recurrence, while `src/lib/recurrence/dates.ts` generates local dates and `src/lib/datetime` converts wall times to instants. Existing expansion hard-codes **12 months and 50 instances**, so do not increase its constants globally. Extract a bounded generic candidate generator with explicit limits; preserve the existing reservation wrapper and regression tests unchanged.
- Guest recurring requests are a separate `recurring_reservation_requests` submission and staff review flow, not materialized room bookings. Reuse its form conventions, consent/abuse controls, notification and outbox patterns, not its data model for planning.
- `/admin/calendar` and `getCalendar` display reservation entries by range with month/week/day and mobile agenda. Retain the URL; relabel it **Room Schedule** in the appropriate later phase. The Church Calendar is a separate event read model at `/admin/church-calendar` with year/month/week/day/agenda and optional room-hold overlay.
- `permissions.ts`, `assertPermission`, `requireStaffPage`, RLS and `private.require_staff` form the existing authorization model. New staff operations require a fresh active profile and independent SQL authorization. Planning-link users remain unauthenticated, scoped capabilities; no new permanent role.
- `notifications` has recipient ownership, read state and separate reservation / recurring-request foreign keys. Preserve those columns and existing RPC contracts; add nullable typed calendar plan/event references with exactly-one-target validation as needed and version the RPC/read model. Do not replace live data with polymorphic IDs in the first release. A later migration may generalize once dual-read/backfill and referential integrity are demonstrated.
- `email_logs` is reservation-specific. `system_email_logs` has an entity ID, event type, payload and uniqueness on `(event_type, entity_type, entity_id, recipient)`. Reuse branded React Email, transactional enqueue and service-role workers, extending uniqueness with a durable **event/revision/reminder occurrence key**: the existing constraint alone would suppress legitimate repeated invitations, revisions and deadline reminders. Never perform the external send in the approval transaction.
- `audit_logs` already stores actor, action, entity and metadata. Add calendar action formatting and sanitized metadata; never record tokens, private URLs or secrets. Existing responsive shell, mobile More sheet, confirmation dialog, CSV/PDF and legal/privacy components are reusable.
- Deployed baseline has a daily combined cron; the local remediation separates bounded email and recurrence workers. Calendar work must first verify which version ships. Reuse protected jobs and leases; add one bounded calendar-job dispatcher for reminder generation and eventual sync, with idempotent logical job keys, backoff and observable failures. Vercel Hobby schedules daily with hourly precision, so deadline reminders are approximate and cannot promise minute-exact delivery.

## 2. Proposed data contract

All IDs are UUIDs unless noted. All new tables have `created_at`, `updated_at` where mutable, RLS enabled, explicit grants, restrictive FKs and bounded text; audit history and finalized/cancelled records are retained. Enums can be checked text to allow append-only evolution. No SQL below is an applied migration.

The ownership and allocation graph is:

```text
Calendar cycle
  └─ Ministry plan (owning ministry derived from the plan)
      ├─ Independent planning grants 0..N, each with its own sessions
      └─ Event
          ├─ Co-sponsoring ministries
          ├─ Schedule and specific dates
          ├─ Room templates and resource templates (event-wide defaults)
          └─ Occurrences (stable logical identities)
              ├─ Occurrence room requests → approved reservations
              └─ Occurrence resource requests → confirmed allocations
```

| Table | Proposed columns and invariants |
| --- | --- |
| `calendar_cycles` | `id`, `name`, `start_date`, `end_date`, `submission_opens_at`, `submission_deadline`, `status`, `instructions`, `created_by`, `finalized_by`, `finalized_at`; `start_date <= end_date`, deadline ordering, maximum **3 calendar years** per cycle; status `draft/open/review/finalized/archived`. Explicit reopen transition, not an implicit date change. |
| `ministry_calendar_plans` | `id`, `cycle_id` FK, `ministry_id` FK, `reference_code` unique random public identifier, `status`, `submitted_at`, `review_started_at`, `closed_at`, revision counter; unique `(cycle_id,ministry_id)`. Owning/primary ministry is derived exclusively from this plan. Planner contact details live on independently managed grants, not duplicate primary/secondary plan columns. |
| `calendar_plan_access` | `id`, `plan_id` FK, `contact_name`, `contact_email`, normalized email, optional `contact_phone`, optional `label` (`primary/secondary/additional`), `token_hash` unique bytea(32), `token_seed` bytea(16), `version`, `expires_at`, `revoked_at`, `created_at`, `updated_at`, `last_used_at`. A plan has 0..N historical grants and at most **five active grants**; expiration or revocation removes a grant from the active count. A partial unique `(plan_id,normalized_email)` where `revoked_at is null` prevents duplicate unrevoked grants per person and plan; expired unrevoked grants must be revoked before reissue (no `now()` predicate in an index). Rotation increments only that grant's version and invalidates only its tokens/sessions; replace/revoke are audited. Enforce the five-grant cap inside a serialized database transaction. |
| `calendar_plan_sessions` | `id`, `grant_id` FK, `grant_version`, `session_hash` unique bytea(32), `expires_at`, `revoked_at`, `created_at`, `last_used_at`. Never store the bearer cookie plaintext. Every read/mutation joins the session to the same grant, checks versions/revocation/expiry plus plan, cycle and event ownership, in the same transaction; revoking Alice cannot invalidate Bob. |
| `calendar_events` | `id`, `cycle_id`, `plan_id`, unique collision-resistant `reference_code`, `title`, internal `description`, `public_description`, `category`, `scope` (`ministry/church_wide/administrative/community`), scheduling `protection` (`normal/exclusive`), `status`, `visibility` (`public/internal`), `location_type` (`church/offsite/virtual/tbd`), `offsite_location`, `virtual_url`, `estimated_attendance`, `food_drinks_planned`, `setup_minutes`, `cleanup_minutes`, optional public contact fields, requester/private admin notes, requester-facing revision message, submit/approval/decline/cancel actor/time, `revision` integer. Composite FK binds plan and cycle; **no duplicated primary-ministry column**. Future ownership transfer requires an explicit audited operation and is out of initial scope. |
| `calendar_event_ministries` | `(event_id,ministry_id)` PK and optional co-sponsor role; **co-sponsors only**. Reject the owning plan's ministry as a co-sponsor. Changing co-sponsors never changes ownership. |
| `calendar_event_schedules` | one per event: `id`, `event_id` unique FK, `kind` (`one_time/multi_day/specific_dates/recurring`), `timezone`, local start/end date/time, all-day marker, typed recurrence frequency/interval, weekday array, monthly ordinals, weekday, month/day, optional end date, revision. Typed checks reject impossible rule combinations. Freeze the timezone at submission. |
| `calendar_schedule_dates` | `id`, `schedule_id` FK, immutable logical date-entry UUID, local start/end dates and times, ordering; unique `(schedule_id,logical_date_id)`. Specific dates retain identity when their time/date is edited deliberately. |
| `calendar_event_submissions` | `id`, `event_id`, monotonically increasing `submitted_revision`, submitted actor/grant, timestamp, immutable typed snapshot of event scope/protection, location, attendance, food, timezone and schedule fields; unique `(event_id,submitted_revision)`. Normalized `calendar_submission_dates`, `calendar_submission_room_templates`, and `calendar_submission_resource_templates` snapshot the corresponding typed inputs and quantities with submission FKs. The event points to its current submitted snapshot; mutable in-progress revisions are never treated as that snapshot. Snapshot creation, event status/revision and audit update are atomic. |
| `calendar_submission_occurrences`, `calendar_submission_room_requests`, `calendar_submission_resource_requests` | Phase 3 immutable, submission-scoped materializations of the last submitted schedule and effective requests, indexed by submission, room/resource and `[)` occupancy range. A new submission creates a new revision; the current submission pointer selects conflict inputs. These are planning facts only, never operational allocations. Proposed/approved event conflict queries do not accidentally mix an in-progress draft with the last submitted snapshot or double-count allocations. |
| `calendar_event_occurrences` | `id`, `event_id`, immutable random `logical_occurrence_id`, schedule revision, local start/end, `start_at`, `end_at`, generated `event_range`, occupancy start/end and generated range, `status` (`scheduled/cancelled/superseded`), cancellation/supersession actor/time/reason and optional `replaced_by_occurrence_id`. Unique `(event_id,logical_occurrence_id)`; row and logical identity are retained on ordinary edits. Historical and superseded rows are never deleted. Identity must not be derived from mutable date, time, room or schedule revision. |
| `calendar_event_room_templates` | `id`, `event_id`, `room_id`, event-wide default flag, requester note, template revision; unique `(event_id,room_id)` for default rooms. Supports many rooms selected once before any occurrences exist. |
| `calendar_event_room_requests` | `id`, `occurrence_id`, `room_id`, optional `source_template_id`, request origin (`template/exception`), `status` (`requested/allocated/released`), nullable unique `reservation_id`, requester note; unique `(occurrence_id,room_id)`. Explicit `calendar_occurrence_room_exceptions` records `(occurrence_id,room_id,operation add/remove,reason)` uniquely; override is remove old room + add new room. |
| `calendar_resources` | `id`, unique case-insensitive `name`, category (`equipment/facility/vehicle/service/staff_support/other`), description, `available_quantity > 0`, `active`, private notes. Archive rather than delete. Quantity changes lock the row and must not make existing allocations overcommitted. |
| `calendar_event_resource_templates` | `id`, `event_id`, `resource_id`, positive `quantity_requested`, note, template revision; unique `(event_id,resource_id)`. Event-wide defaults are entered in Phase 2 and expand per occurrence in Phase 3. |
| `calendar_event_resource_requests` | `id`, `occurrence_id`, `resource_id`, optional `source_template_id`, origin (`template/exception`), positive `quantity_requested`, `quantity_allocated`, status (`requested/allocated/released`), notes; unique `(occurrence_id,resource_id)`, `0 <= allocated <= requested`, allocated quantity nonzero only when allocated. `calendar_occurrence_resource_exceptions` uniquely records add/remove/quantity-override per `(occurrence_id,resource_id)`; occupancy is taken from the locked occurrence. |
| `calendar_conflict_overrides` | `id`, event/occurrence IDs, conflict type, related entity type/ID, normalized conflict fingerprint, event and related revision, approving actor, reason, timestamp. Unique per current fingerprint. Changing any participant, time, room, resource, policy or other conflict input invalidates the old fingerprint. |
| `calendar_plan_reminders` | `id`, `plan_id`, reminder kind and due period, cycle deadline revision, queued/sent state; unique logical reminder key. Reopen/deadline changes generate a new revision, not a duplicate of the old reminder. |
| `calendar_external_sync` | deferred to Phase 10: provider, event/occurrence ID, external ID/URL, desired/published revision/hash, status, last error and sync time; unique provider plus local identity and provider plus external ID. Separate `calendar_sync_jobs` holds durable lease, attempts, next attempt and idempotent operation key; create only when integration design is verified. |

Append-only migration in Phase 6 adds `reservations.calendar_event_occurrence_id` and source `calendar`, with a unique active occurrence/room linkage and restrictive FK. Postgres enum changes may need their own committed migration before any new enum value is used. Do not weaken the existing GiST exclusion. Resolve required requester fields explicitly from a validated planning-contact snapshot; create a dedicated calendar booking token policy instead of blindly sending guest links. Index cycle/status/ministry, plan/status, occurrence `(event_id,start_at)` and range GiST, request `(room_id,occurrence_id)` and `(resource_id,occurrence_id,status)`, active plan token, and job due/lease. Validate index choices with `EXPLAIN` against representative data; do not add speculative duplicate indexes.

## 3. State machines and ownership

Only narrowly granted RPCs transition state; direct browser table writes are denied.

- **Cycle:** `draft → open → review → finalized → archived`; authorized Super Admin can explicitly reopen `review/finalized → open` with a reason/audit. Archived requires explicit unarchive to a safe state. Closed/finalized/archived cycles reject planning mutations regardless of cookie validity; resubmission requires an explicit reopen.
- **Plan:** `draft → submitted → under_review`; event decisions derive `changes_requested`, `partially_approved`, or `approved`; close produces `closed`. One private recalculation function owns derived status, locking plan and considering all non-deleted events. A deliberate reopen increments a revision and records who/why. Empty plan submission needs an explicit confirmation.
- **Event:** `draft → submitted → under_review → changes_requested → submitted`; an authorized reviewer may decline from `submitted`, `under_review` or `changes_requested`, or approve from `submitted` / `under_review` after all checks. `approved → cancelled`. Declined/cancelled are historical, not editable by the ministry. Approved edits use a separate reviewed transactional RPC and increment revision. Draft deletion is limited to never-submitted drafts and records an audit tombstone.
- **Occurrence:** `scheduled → cancelled` for a user cancellation or `scheduled → superseded` for a materially replaced schedule through a reviewed calendar RPC; both preserve parent, row identity and history. Reviving a cancelled instance requires a new reviewed operation, not an unchecked update. Future regeneration creates linked replacement rows for genuinely new instances; past rows are immutable.
- **Room/resource request:** `requested → allocated → released`; reallocation is a fresh locked approval/update, never an unrestricted row edit. Existing linked reservation states stay governed by their own transition trigger.

Submission, review, approval, edit and cancellation must lock in a consistent order: cycle/plan, event, occurrences sorted by ID, rooms sorted by ID, resources sorted by ID. Make the cycle/event check and data mutation one transaction to prevent a close/revoke racing an edit. Ministry service RPCs must verify the grant hash/version/expiry/revocation, plan/cycle relationship and requested event ownership inside the same transaction on **every** read or mutation; never trust IDs or role assertions in the browser.

**Template expansion and exceptions:** Phase 2 persists any number of event-wide room and resource templates independently of occurrence rows. Phase 3 generates each occurrence's effective requests idempotently, using unique occurrence/resource and occurrence/room keys. For each occurrence, apply defaults, then explicit exception tombstones/removals, quantity overrides, and additions in that order. A room replacement is a removal plus an addition; additional resources and one-off room additions are separate exception rows. Template edits increment a revision and transactionally recompute only eligible future/unapproved requests while retaining explicit exceptions; they must never silently overwrite per-occurrence overrides. Approved changes require the Phase 6 transactional reapproval/edit path and release/revalidate old allocations. Concurrent generation and editing lock the event/revision and reject stale revisions. A 52-week meeting needs one Conference Room selection, while VBS may select multiple default rooms once.

## 4. Scheduling, conflicts and atomic approval

Calendar generation supports one-time, multi-day, explicit dates and the current recurrence rule variants. A 3-year cycle and **1,200 occurrences per event** accommodate daily schedules while bounding mistakes; reject overflow instead of silently truncating. Validate end boundaries inclusively, skipped invalid dates and duplicate nth-weekday dates. Compute each start/end from its local date and stored IANA timezone using existing datetime helpers; reject nonexistent DST wall times, and document the choice for ambiguous fall-back times before implementation. Event ranges describe public times; occupancy includes setup/cleanup. Tests cover both DST transitions and offsets across them.

### Operational conflicts, planning conflicts, and warnings

An **operational conflict** compares an event with a pending/approved ordinary reservation, an approved calendar-created reservation, or a confirmed resource allocation. It is a hard block when actual room/resource capacity is unavailable. Exclude the event's own linked reservation/allocation on an authorized approved-event edit and count an approved calendar hold only once; the existing reservation GiST exclusion remains final authority for the room.

A **planning conflict** compares active proposed event occurrences and their effective room/resource requests before any operational holds exist. A draft produces no cross-ministry conflict; `submitted` and `under_review` participate. `changes_requested` continues to participate using the **last submitted snapshot**, not an in-progress private revision, until resubmitted, declined or its plan is closed; this is an explicit recommendation so intent does not vanish during review. `approved` participates as an operational commitment, not a second provisional request. `declined`, `cancelled`, superseded/cancelled occurrences and proposals in closed plans are excluded. On resubmission atomically replace the visible snapshot and invalidate stale conflict decisions; staff can compare drafts privately for the owning plan without exposing another ministry's details.

The staff Conflict Center labels hard operational/policy blocks, unresolved planning conflicts and soft calendar warnings distinctly; it shows affected occurrence, date, resource/room, safe staff-only context and actions. Ministry users see only their own conflicts with non-identifying availability guidance. A planning conflict is a prominent **decision required**, not an automatic physical hard block: staff must explicitly select an event to advance and record the resolution/priority, or revise/withdraw requests. Approval of the selected proposal may proceed if actual operational checks pass; the competing proposal remains submitted and is re-evaluated immediately, becoming operationally blocked if the winner takes the room/resource. No decision can override an existing hard conflict, silently decline another event, or claim confirmed resources for an unapproved event. Resolved planning decisions are fingerprinted against both submitted revisions and affected occurrence/resource ranges; any material change invalidates them. Simultaneous conflicting decisions are serialized or rechecked in the approval transaction.

| Proposed occurrence versus | Result before approval | Approval treatment |
| --- | --- | --- |
| Other active proposal, same room and overlapping occupancy | Room planning conflict | Staff decision/priority or change required; no operational hold yet. |
| Existing pending/approved ordinary reservation | Hard operational room conflict | Blocks until released or schedule/room changes. |
| Approved calendar event's linked active room reservation | Hard operational room conflict | Blocks; do not double-count its occurrence and reservation. |
| Other active proposal(s) for same resource | Provisional resource planning conflict when combined concurrent demand exceeds capacity | Staff decision/priority or change required; no confirmed allocation yet. |
| Confirmed allocation(s) | Hard operational resource conflict if confirmed demand plus this request exceeds capacity at any instant | Blocks until capacity/request/time changes. |
| Proposed exclusive event or proposal requesting exclusivity | Planning conflict for overlapping on-site occupancy | Decision required under the initial property-wide on-site policy. |
| Approved exclusive event or an exclusive candidate versus an approved event | Hard block if the approved exclusivity policy covers the pair | Blocks; never assume all offsite, public, or church-wide events are covered without policy. |
| Same-ministry event | Soft warning | Record a reason tied to the current fingerprint if proceeding. |
| Church-wide event overlapping another church-wide event | Soft warning, unless explicitly exclusive and covered by policy | Record a reason, or block when an approved exclusive applies. |
| Large attendance/shared audience | Soft warning once owner-approved threshold/audience criteria exist | Record a reason. |
| Attendance above room capacity | Soft warning | Record a reason; existing capacity philosophy remains. |
| Food planned in a prohibiting room; inactive/nonreservable room; inactive resource; invalid schedule | Hard policy block | Correct the request or obtain a separately authorized policy change; no ordinary override. |

For quantities, calculate **confirmed capacity** and **provisional demand** separately. Sweep sorted occupancy endpoints for each resource using `[start,end)` semantics (process end before start at the same instant): confirmed allocations form baseline demand; add the effective requested quantities of participating proposals for planning warnings. Flag intervals where the combined concurrent sum exceeds `available_quantity`; do not sum disjoint intervals that merely each overlap a long candidate. On approval ignore other provisional demands for the hard physical check, but require their planning decisions, lock resource rows in stable order, recompute confirmed demand plus the candidate, and allocate only if capacity remains. Two candidate approvals racing for one van must yield exactly one allocation; planning warnings never reserve capacity.

`scope` answers what kind of activity an event is (`ministry`, `church_wide`, `administrative`, `community`); `protection` is only `normal` or `exclusive`. Church-wide does not imply exclusivity. The initial Phase 5 policy covers on-site Church Calendar events across the property, using the full occupancy range; offsite and virtual events are excluded. Proposed-versus-proposed exclusive overlaps remain planning decisions until a winner is approved. Phase 6 must enforce the corresponding hard block for approved events. Overrides for soft/planning decisions include conflict type, normalized identities and both revision fingerprints; they cannot override hard conflicts.

`approve_calendar_event(event_id, expected_revision, decisions)` is an authenticated SECURITY DEFINER RPC with empty search path, fully qualified names and `private.require_staff()`. It locks and rechecks current revision, state, occurrences, policy and conflicts; locks requested rooms/resources in stable order; creates all approved room holds, allocations, audit/notification rows and email outbox rows; sets event approval and recalculates plan; and commits atomically. Any failed insert, exclusion violation, quantity shortage or stale decision rolls back the entire event including earlier holds. Two competing room approvals are settled by the existing exclusion constraint. For quantities, serialize *all* allocation, release, approved-edit and resource-quantity changes on each resource row; after locking, recompute concurrent demand using an endpoint sweep across overlapping `[)` ranges (not a naive sum of all individually overlapping bookings, which can overcount disjoint periods). A subsequent transaction sees the committed allocations. Use real parallel PostgreSQL connections for race tests; PGlite alone may not prove concurrency.

The existing trigger enforces more than the horizon: no overnight holds, grid alignment and bookable hours. A calendar exception must be explicit and narrow, with independent audited capabilities:

- `bypass_advance_horizon`: recommended automatic exception only within a verified calendar approval transaction, subject to cycle and future-time validation.
- `allow_outside_public_booking_hours`, `allow_non_grid_times`, `allow_overnight_occupancy`: independently **disabled by default**; owner must decide whether and how each can be authorized before Phase 6. An approval does not automatically grant them. Distinguish public booking hours from actual building access hours before adopting an exception.
- Never automatically bypass room overlaps, inactive rooms, food prohibitions, authorization, resource availability or past-time checks. A nonreservable room stays blocked unless a separately approved, audited policy explicitly authorizes it; do not infer that authority from calendar status.

If overnight occupancy is approved, define continuous occupancy and any split-at-local-midnight representation without introducing release gaps or double-counting. Record which specific exception was exercised and policy snapshots. Add an append-only trigger/function replacement that verifies a private, transaction-bound authorization capability created only by the approval RPC (for example an inaccessible private table keyed by transaction and event/occurrence, with cleanup). Never rely only on caller-controlled `source`, user-settable session variables, or UI. Revoke direct insert/update/delete and audit every reachable existing RPC so none can forge the capability. Ordinary guest and staff RPCs retain current validation and limits.

For calendar-managed rows, database guards reject ordinary edit/reschedule/cancel/retry paths unless the same transaction-bound calendar capability exists. Calendar event cancellation or occurrence cancellation atomically cancels future linked holds, releases resources, invalidates feed/sync cache and queues notices; retain past rows. Existing email triggers need source-aware handling to avoid guest-management emails and duplicate staff alerts. Tests must include manipulated source/IDs, staff role, RLS, direct mutation, ordinary horizon rejection, long-range approved event, multi-room rollback and simultaneous approvals.

## 5. Invitation security, notifications and publishing

For each planner independently generate a random seed, derive an HMAC token with a dedicated `CALENDAR_PLAN_LINK_SECRET` and domain separation, and store only seed plus token hash. The emailed URL contains a plan reference and that planner's token. A non-consuming GET confirmation page prevents mail scanners from spending an invite; a user-initiated POST verifies the grant and exchanges it for a separate random session credential whose hash is stored against **that grant ID and version**, then sets a Secure, HttpOnly, SameSite=Lax cookie scoped to `/calendar-plan/<reference>` and redirects to a clean URL with `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. Every access rechecks session hash/expiry/revocation, grant ID/version/expiry/revocation, owning plan/cycle state and event ownership; a cookie or plan ID alone grants nothing. Rotating or revoking Alice's grant invalidates only Alice's links/sessions, leaving Bob's valid. Reopening a closed plan does not automatically reinstate revoked grants. Independently invite, resend/rotate, revoke, expire, replace or restore each planner with an audited action, actor, grant ID and timestamp; never audit raw tokens, session secrets or private URLs. Guard CSRF using same-origin Server Actions plus explicit Origin checks for custom POSTs; rate-limit exchange by HMACed IP/reference. No token in logs, analytics, public feeds, markup after exchange, or third-party requests.

**Privacy and Terms gate before Phase 2 release:** draft proposed updates to `privacy.md` and `terms-of-service.md` describing planning contacts, event/public descriptions, internal notes, locations, virtual links, retention and relevant sharing, for **owner/legal review only**. Do not publish revised legal terms or assert legal requirements without approval. Recommend an accessible first-access screen for each grant presenting the approved policy/terms versions and recording the planner's affirmative acknowledgment with grant ID, versions and timestamp, subject to legal-team advice; compare this with the alternative administrative-invitation basis before implementation. Acceptance is per contact/version, not a shared plan-level flag; no unrelated consent should be bundled or silently inferred. Legal approval is a Phase 2 release gate, not a reason to delay completing this architecture.

Queue branded invitation, reminder, submission, revision, approval, decline, cancellation and staff notices inside the relevant DB transaction. Delivery is separate and failure cannot roll back business changes. Version each semantic notification so resend and repeated edits are legitimate yet retries stay idempotent. Current Resend deduplication lasts 24 hours and requires the same payload; the local remediation fingerprints each provider payload and parks changed or late retries for review, but it must be deployed and verified before calendar work relies on it.

Public `/calendar` and versioned `/api/calendar/public.json` and `/api/calendar/public.ics` use a dedicated allowlisted SQL view/RPC selecting **approved + public + scheduled** occurrences only. Never return `select *`; omit planning contacts, internal descriptions/notes, resource notes, conflicts, tokens and cancelled/pending/declined/internal events from normal listings. Never publish a virtual private meeting URL without explicit public designation.

**Stable public identity and regeneration:** assign each occurrence an immutable logical UUID independent of mutable schedule, time, room, resource, content and row revision. Derive a stable UID from `event_id + logical_occurrence_id` and a fixed domain, persist it when first published, and reuse it across an ordinary time/date/room/resource/description edit that is explicitly identified as the *same* logical occurrence. Update `LAST-MODIFIED` and revision/`SEQUENCE` for subscribers. An explicit-date entry maps to its stable entry identity; recurring expansion maps to existing logical IDs by stored provenance, not merely matching new dates. Do not automatically infer that a Wednesday occurrence is the same event as a Thursday occurrence when a recurrence rule is materially regenerated: a reviewed, deterministic mapping may preserve explicitly paired instances; otherwise mark affected **future** instances `superseded`, preserve their rows and old public IDs, and create new identities for replacements. Keep past occurrences and historical audit/allocations unchanged. An isolated cancellation similarly preserves its original ID and does not cancel other instances.

Normal public listings exclude cancelled/superseded instances; synchronization JSON and ICS include the minimal previously-public cancellation notices described in the Phase 9 checkpoint above. Removing items from a feed alone is not guaranteed to remove them from existing subscribers' calendars. Never expose details of an event that was not previously public or expose internal content in a tombstone; validate cancellation semantics with representative calendar clients before release. Use RFC 5545 escaping/line folding, UTC timed events with timezone-aware inputs, correct all-day exclusive end dates, bounded ranges/JSON pagination, ETags and explicit invalidation after approval/edit/cancellation. Tests must cover stable UIDs for ordinary edits, recurrence replacements, cancellation/tombstone behavior, privacy, DST, escaping and cache invalidation.

## 6. Stonehill website discovery and integration decision

Public search results show Stonehill has both an [Events page](https://stonehillchurch.org/our-events/) and a separate [Tribe Events calendar](https://stonehillchurch.org/events/?tribe_redirected=1) with recurring series links. This is evidence consistent with The Events Calendar, but it does **not** establish which calendar is authoritative, installed plugin versions/Pro entitlement, whether the homepage uses a separate embedded source, or API/credential permissions. Direct read-only requests to `/wp-json/` and `/wp-json/tribe/events/v1/` were inaccessible from the research tool, so availability and write support are **unverified**, not assumed absent. The vendor's [REST documentation](https://docs.theeventscalendar.com/rest-endpoints/) describes possible event endpoints, but actual site behavior must be confirmed by its owner in a staging environment.

Recommended staged integration: retain the website's current manual calendar during planning; owner inventories plugin, API, recurrence and upstream calendar sources, timezone, site firewall, permissions and Application Password availability. Prototype read-only discovery and a dry-run mapping; reconcile/import future events with preview and no automatic room/ministry guesses. After owner approval only, use a dedicated least-privilege server-only account over HTTPS, a durable one-way sync queue and stable external IDs per actual target occurrence. Create/update/unpublish only approved public data; make retries idempotent and notify staff on failure without blocking approval. Validate recurrence and DST on the actual plugin version. No live WordPress sync or writes are authorized by Phase 0.

## 7. Phase-by-phase execution and gates

**Dependency choice: Option A.** Phase 1 supplies a small, real `calendar_resources` catalog with safe Super Admin setup/selection and independent grants; Phase 2 adds resource templates using that catalog. Full resource editing, availability and allocation arrive in Phase 4. This avoids asking ministries to select nonexistent resources and avoids prematurely implementing allocation/concurrency. Until Phase 4 the portal clearly labels resource selections as **requests, not allocations**; do not offer a fake availability or approval control. For Phase 2 UX review, schedule previews may be calculated transiently, but persistent occurrence records and conflict automation are not presented as complete before Phases 3–5.

1. **Cycles, invitations and minimum catalog:** append migrations for `calendar_cycles`, `ministry_calendar_plans`, `calendar_plan_access`, `calendar_plan_sessions` and minimal `calendar_resources` (`id/name/category/quantity/active` with Super Admin setup and staff/portal allowlisted read). Add least-privilege RPCs, independent invite/revoke/rotate, audit and branded emails. No event/occurrence/allocation tables yet. Test two grants to one plan, independent revocation/rotation/expiry, session isolation and closed-cycle races.
2. **Planning portal and submission:** append `calendar_events`, co-sponsor-only `calendar_event_ministries`, `calendar_event_schedules`, `calendar_schedule_dates`, `calendar_event_room_templates`, `calendar_event_resource_templates`, `calendar_event_submissions` and normalized submitted date/room/resource-template snapshots; add per-grant token exchange/session, draft CRUD/duplication, schedule inputs, multiple room/resource defaults, submission/revision and staff list. No materialized occurrence, allocation or conflict engine yet. Draft Privacy/Terms updates and obtain owner/legal review before release. Test ID tampering, contacts, legal gate, template persistence, immutable submission revisions, mobile and non-allocating requests. **Stop for owner review.**
3. **Occurrence engine:** append `calendar_event_occurrences`, `calendar_event_room_requests`, `calendar_event_resource_requests`, `calendar_occurrence_room_exceptions`, `calendar_occurrence_resource_exceptions` and submission-scoped occurrence/room/resource request materializations; extract generic bounded local-date primitives while retaining the existing 12-month/50 reservation wrapper. Materialize up to 1,200 cycle-bound instances and expand defaults with idempotent exceptions, stable identities, DST and setup/cleanup. Requests remain provisional; rerun existing recurrence tests.
4. **Resources:** extend the early catalog with full Super Admin edit/deactivate and safe quantity changes; add resource allocation state/locking and availability primitives against occurrence requests. Add real concurrent database tests. No event approval is exposed until Phase 6.
5. **Conflicts:** append `calendar_conflict_overrides` and required conflict/query support; implement operational versus planning resource/room/exclusive comparisons, revision-bound decisions and Conflict Center. Owner must decide exclusivity scope, time range and large-event threshold before this phase's policy is finalized. Test proposed/proposed and proposed/approved scenarios and invalidation.
6. **Approval:** append reservation source/linkage and database guards plus independently authorized policy exceptions; atomic approval, edit, cancellation, notices and audit. Test two concurrent approvals, resource races, all-or-nothing three-room failure, unauthorized bypass and all existing reservation flows. **Stop for owner functional review.**
7. **Master calendar:** Church Calendar and filters/layers; relabel existing `/admin/calendar` Room Schedule; year view/mobile agenda and accessible keyboard controls. No additional required schema unless a proven read-model index migration is needed.
8. **Planning dashboard/automation:** append `calendar_plan_reminders` and durable reminder jobs; add progress, conflict metrics and copy-prior-plans as drafts with explicit date review and idempotency.
9. **Public calendar and feeds:** append publication metadata and, if approved, privacy-safe prior-public cancellation tombstones; add allowlisted approved/public scheduled data, ICS/JSON, stable identity, cache/privacy tests and accessible mobile pages. Finalize cancellation policy before release.
10. **WordPress foundation:** after discovery, append `calendar_external_sync` and `calendar_sync_jobs`, implement staging fixtures, mapping, durable outbox, bounded retries and dry run. **Stop before live automatic publishing and obtain owner approval.**
11. **Migration/reconciliation:** after owner approval, append import/reconciliation metadata only if needed; preview future-event import, preserve external IDs, resolve duplicates and obtain review before any official overwrite.
12. **Reporting/hardening:** add necessary reporting indexes through append-only migration if measurements justify them; reusable exports, role/RLS/grant/security audit, real concurrent DB tests, accessibility, performance, PWA and full regression. Each implementation phase runs typecheck, lint, unit, DB and build; relevant browser checks run after the build. Full suite before release.

## 8. Phase 0 verification and open decisions

The local worktree passed `npm run check`: typecheck, lint, **40 unit files / 250 tests**, **13 database files / 152 tests**; `npm run build` passed. See the remediation checkpoint for the latest Playwright results. These results include local remediation code and do not prove the deployed commit was tested independently. No calendar migration or feature test was added in Phase 0; no hosted DB query, deploy or production smoke test was performed.

## 9. Open owner policy decisions

These are recommendations and phase-specific decisions, not newly approved policy. Independent planner grants and non-duplicated ministry ownership are architecture requirements; the **number** of planners is a separate policy choice.

1. **Cycle length:** owner approved a maximum of three years for Phase 1.
2. **Occurrences:** owner approved 1,200 per event as the architectural default for Phase 3.
3. **Exclusive scope and range:** initial policy is all on-site Church Calendar events across the property, using occupancy; offsite/virtual events are excluded. Church-wide alone is never automatically exclusive.
4. **Large-event warning:** configurable threshold, initially 100; shared-audience criteria remain a future decision.
5. **Overnight occupancy:** owner chose disabled by default; decide whether an authorized exception exists and how continuous holds work before Phase 6.
6. **Outside normal hours and non-grid times:** disabled by default; distinguish public booking hours from building access, and decide whether a separate override/actor/reason is required before Phase 6.
7. **Planner contacts:** owner approved independent primary, secondary and additional grants, up to five active planners per plan; revoked or expired grants do not count.
8. **Public cancellations:** owner approved privacy-safe ICS/JSON cancellation notices, including public-to-internal transitions, with the retention policy described in the Phase 9 review follow-up.
9. **Cycle reopening:** owner approved Super Admin only with a required reason and audit.
10. **Planner Privacy/Terms:** owner approved the per-grant/per-version first-access acknowledgment design; obtain legal review and approval of draft terms before Phase 2 release.
11. **Website sources:** `/events/` is the selected initial target. Verify plugin/API permissions and staging behavior before implementation; whether other website calendars share its source remains unknown.
12. **Security workstream sequencing:** review its independent branch and preview/migration requirements before adopting it as a deployed calendar dependency; no production deploy is implied by this proposal.

**Next action:** review the tested Phase 10 dry-run foundation on `codex/church-calendar-phase1` and obtain owner/reviewer approval. The [discovery checklist](CHURCH_CALENDAR_WORDPRESS_DISCOVERY.md) records the hosted-runtime gates to resolve before any future production work.
