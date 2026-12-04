<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reserve-A-Room agent handoff protocol

This file is the durable entry point for any agent continuing work on this repository. Keep it accurate whenever a work session changes the implementation state. Never remove or weaken the generated Next.js rules above.

## Mandatory pickup sequence

Before editing application code, every agent must:

1. Read this entire file.
2. Read `README.md`, `docs/ARCHITECTURE.md`, and `docs/ENHANCEMENTS_IMPLEMENTATION_PLAN.md`.
3. Run `git status --short --branch` and inspect all existing diffs. The worktree may contain valid work from a previous agent; never discard, overwrite, reset, or reformat unrelated changes.
4. Read the relevant Next.js 16.3.6 guides under `node_modules/next/dist/docs/` before changing Next.js code, as required by the generated rules above.
5. Confirm the current plan checkpoint and continue the first incomplete phase unless the user changes priorities.
6. Update the plan checkpoint and this file's live checkpoint before ending a substantial work session.

If `docs/ENHANCEMENTS_IMPLEMENTATION_PLAN.md` is missing, recreate it from the seven user requirements recorded below before implementing them.

## Writing for app users

- Write screens, instructions, errors, and emails for church visitors, ministry planners,
  and staff who may have no technical background. Name the action using the exact button
  label. When something goes wrong, explain what happened and give an available next step.
- Design for volunteers who use the app occasionally. Show the next action clearly,
  ask only for details that apply, and preserve entries when users go back.
- Keep infrastructure names, configuration variables, raw errors, and developer tools in
  maintainer documentation or diagnostics. Use plain status labels such as “Waiting to
  send.” Show a short help code when it is useful to the person providing support.

## Project and production context

- Application: Reserve-A-Room for Stonehill Seventh-day Adventist Church.
- Production URL: `https://reservearoom.stonehillchurch.org`.
- Git production branch: `main`; Vercel tracks and deploys `main`.
- Stack: Next.js 16 App Router, React 19, TypeScript, Supabase Auth/Postgres/RLS/Storage, Resend, Tailwind CSS, Vitest, PGlite database tests, and Playwright.
- Application timezone comes from `app_settings.timezone` (initially `America/Chicago`). Recurrence calculations and displayed reservation times must retain local wall-clock intent across DST changes and setting changes.
- Supabase migrations are append-only once applied remotely. Create new timestamped migrations; do not edit already-applied migrations to change production behavior.
- Browser code must never receive the Supabase service-role key, Resend API key, cron secrets, rate-limit secrets, or guest-link secrets.
- Authorization must be enforced server-side and in Postgres/RLS or SECURITY DEFINER RPCs where applicable. Hiding or disabling a button is not an authorization boundary.
- All application-managed email, including invitations, password setup/reset, and new-admin activation notices, uses branded Resend templates. Supabase may generate/verify auth tokens but must not send the application emails.

## Requested enhancement scope

The user requested the original seven items plus twenty-one follow-up expansions below. Treat `docs/ENHANCEMENTS_IMPLEMENTATION_PLAN.md` as the detailed specification and source of implementation status.

1. Admins and Super Admins can create recurring room reservations: weekly (for example every Saturday), monthly by ordinal weekday (for example first or second Saturday), and an optional end date.
2. Add a premium floating bottom navigation bar on mobile, with agent-selected high-value menu items and no regression to desktop navigation.
3. Add `Developed By TechiLounge` to the footer. Only `TechiLounge` is linked to `https://techilounge.com`, and it opens in a separate tab with safe `rel` attributes.
4. Audit Trail records Admin and Super Admin login events / last-login activity.
5. Prevent accidental disabling of the Super Admin account. The UI control must be disabled, and the server/database must enforce the invariant.
6. Notify Super Admins by email when an invited Admin accepts the invitation and signs in for the first time. Delivery must be idempotent.
7. Add a polished `#dea621` gold ring treatment to room-selection cards on `/reserve`, including selected, hover, keyboard-focus, dark-mode, and accessible-contrast states.
8. Expand recurring schedules to daily/every-X-days, weekdays, every-X-weeks on multiple weekdays, monthly day-of-month or ordinal-weekday intervals, and fixed-date or ordinal-weekday yearly rules. Expansion is capped at the earlier of one year or 50 instances.
9. Make the admin brand link return home and expose an Admin entry in the public top navigation for authenticated staff.
10. Implement `/privacy` and `/terms` from `privacy.md` and `terms-of-service.md`.
11. Require auditable Privacy Policy and Terms acceptance in the public reservation flow.
12. Allow Admins and Super Admins to export filtered reservations as Excel-compatible CSV and branded PDF.
13. Support complex monthly schedules such as second and fourth Saturday through an `Add week of month` control, show series start/end dates in the preview, and surface unapplied database migrations clearly.
14. Show the year on reservation preview and reservation-list dates.
15. Add live Audit Log search, preset/custom date filtering, and pagination across the complete result set.
16. Allow Super Admins to upload and automatically compress up to four supported room images, with a 2 MB per-image limit.
17. Add a focused public recurring-reservation request flow and staff review experience without expanding the standard reservation wizard.
18. Add a clickable Availability link to the `/reserve` introduction.
19. Diagnose the production Turnstile connection error and provide actionable failure/retry feedback without weakening verification.
20. Email opted-in Admins and Super Admins for every new reservation and every requester- or staff-initiated cancellation.
21. Use a branded, accessible confirmation dialog instead of native browser confirmation prompts across the app.
22. Make Audit Log search match copied human-readable entry titles such as `Amenity created · Chairs` across the full result set.
23. Restore the room edit page when the application runs briefly against a database where the gallery migration is not yet available.
24. Make every uploaded room image selectable from the public room detail page, with clear active state and keyboard accessibility.
25. Add an intuitive Admin/Super Admin recurring-reservations how-to guide covering every supported scenario, with sidebar and mobile navigation access.
26. Let Super Admins safely resend a fresh branded password-setup link for an active administrator whose invitation is still unaccepted.
27. Send the requester a branded acknowledgement whenever they submit a recurring-date request, while clearly stating that the dates are not yet confirmed.
28. Use the standard configured time dropdowns in the recurring-date request form and retain every entered value when validation fails.

## Live checkpoint — 2026-09-27

### Completed and deployed before this enhancement request

- The initial database migrations were pushed to the hosted Supabase project.
- Production is deployed from `main` and the custom domain is active.
- Resend-branded auth emails were implemented.
- Commit `1148568` (`Complete production authentication and email setup`) is on `origin/main`.

### Password-setup reliability fix

A password-setup reliability fix was committed and pushed as `13d9042` (`Protect password setup links from email scanners`) and is present on both local `main` and `origin/main`. It replaces token-consuming `GET /admin/auth/confirm` behavior with a non-consuming confirmation page plus a user-initiated Server Action. This prevents email security scanners from consuming one-time links and prevents expired-link failures from being silently masked by a redirect to `/admin`. On 2026-09-25, `gh api repos/techilounge/Reserve-A-Room/commits/13d9042/status` reported a successful Vercel deployment for this commit; local `main`, `origin/main`, and `origin/HEAD` all resolve to it.

Files in that fix include:

- `src/app/admin/(auth)/auth/confirm/page.tsx` (new)
- `src/app/admin/(auth)/auth/confirm/actions.ts` (new)
- `src/app/admin/(auth)/auth/confirm/route.ts` (deleted)
- `src/lib/auth/setup-link.ts`
- `e2e/admin-access.spec.ts`
- `e2e/support/mock-supabase.ts`
- `docs/ARCHITECTURE.md`

Verification completed for that fix before commit:

- `npm run typecheck` passed.
- `npm run lint` passed.
- `npm test` passed: 20 files / 141 tests.
- `npm run build` passed.
- `npx playwright test e2e/admin-access.spec.ts` passed: 6 tests, using the installed Chrome executable through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

### Enhancement implementation and rollout status

- All enhancement phases and the authorized production rollout are complete.
- `src/lib/recurrence/` supports daily intervals, weekdays, interval weekly rules on multiple days, monthly calendar-day and multi-ordinal-weekday intervals (such as second and fourth Saturday), yearly fixed-date and ordinal-weekday rules, inclusive boundaries, skipped/de-duplicated calendar dates, labels, validation, a one-year/50-instance cap, conflict grouping, and per-occurrence DST validation.
- New append-only migration `20260925100000_recurring_reservations.sql` adds typed series and exception tables, occurrence linkage, staff create/read/end RPCs, service-role lease claim/materialization RPCs, RLS/grants, audit entries, idempotency, and conflict/unavailable-room handling. `database.types.ts` was regenerated.
- All enhancement phases are complete locally: recurring UI/management and protected-cron materialization; multi-ordinal monthly rules and explicit preview boundaries; lifecycle audit/first-login email; Super Admin disable protection; mobile navigation and visual polish; legal pages and versioned required consent; bounded CSV/PDF exports; documentation; and integrated QA.
- Commit `a0d92f3` (`Add recurring reservations and admin enhancements`) is on local and remote `main`, and GitHub/Vercel reported a successful production deployment.
- The five append-only migrations from `20260925100000` through `20260925140000` were applied successfully to the linked hosted Supabase project. A follow-up migration listing confirmed local/remote alignment.
- Before migration, Supabase reported no available physical backup and no PITR; Docker logical dumping was unavailable because WSL is not installed. With explicit user authorization, a temporary local snapshot of all REST-exposed public application relations was created outside the repository and checksum-verified, then removed after deployment and smoke checks passed.
- Production smoke checks passed for the public/legal pages, the non-submitting consent flow, unauthenticated admin/export redirects, cron authorization rejection, and the presence of the new database tables/RPCs. No production test reservation or email was created.
- Latest verification: `npm run check` passed (typecheck, lint, 26 unit-test files / 176 tests, and 11 database-test files / 137 tests); `npm run build` passed; `npm run test:e2e` passed 85/85; `git diff --check` passed; the changed-file secret-pattern scan passed; and rendered multi-page PDF inspection passed.
- Remaining operational follow-up: monitor Vercel/Supabase/Resend during normal use and complete authenticated production recurrence-create/export and first-login-email delivery checks when a staff test login is available.

### Phase 14-16 follow-up rollout status

- The Phase 14-16 follow-up requirements were committed as `43dccd1` (`Add reservation operations and admin reliability`), pushed to `origin/main`, and deployed successfully by Vercel on 2026-09-26.
- New append-only migrations are `20260926100000_audit_log_date_filters.sql`, `20260926110000_room_image_gallery.sql`, and `20260926120000_recurring_reservation_requests.sql`; `database.types.ts` was regenerated.
- Phase 15 adds append-only migration `20260926130000_staff_reservation_email_notifications.sql`, which completes branded staff emails for confirmed reservations and staff cancellations without duplicating the existing pending-request and requester-cancellation alerts.
- The application now uses year-inclusive compact dates in recurrence previews and reservation lists; server-side Audit Log search/date filters/pagination; ordered four-image room galleries with JPEG/PNG/WebP validation, a 2 MB limit, and browser compression; a focused public recurring-request flow with legal consent, rate limiting, staff notifications, and staff read-only review; and clean Availability/recurring-request discovery from `/reserve`.
- Production inspection confirmed the Turnstile script and iframe are allowed and load under the application CSP. A later `110200` regression was traced to Cloudflare Hostname Management authorizing `reservearoom.stonehillchurch.com` instead of the live `.org` hostname. The widget was corrected to `reservearoom.stonehillchurch.org`, the production site key remained unchanged, and a live review-step smoke test reached Cloudflare's `Success!` state without submitting a reservation. The application retains actionable callback codes and retry behavior for future failures.
- A narrow public-catalog compatibility fallback retries without `image_paths` only for PostgreSQL missing-column error `42703`, so the local/pre-migration homepage remains available while unrelated database failures still surface.
- The four append-only migrations `20260926100000` through `20260926130000` were applied to the hosted Supabase project through the authenticated SQL editor because outbound PostgreSQL ports were blocked on the rollout host. Each migration ran in its own transaction and was recorded in `supabase_migrations.schema_migrations`; a follow-up query confirmed all four versions and the gallery column/RPC, recurring-request table/RPC, and staff-email trigger.
- After the compatibility fix, `npm run typecheck` and `npm run lint` passed, and `http://localhost:3000` returned HTTP 200 with the room catalog rendered against the pre-migration database.
- Final Phase 15 verification: typecheck and lint passed; 28 unit-test files / 184 tests passed; 11 database-test files / 140 tests passed; `npm run db:types` regenerated 15 tables / 55 functions / 6 enums; the production build passed; 14 focused Playwright reservation/approval/recurrence tests passed; the complete Playwright suite passed 92/92; and `git diff --check` passed.
- Phase 16 adds a reusable branded confirmation dialog and removes the final `window.confirm`; normalizes Audit Log punctuation and requires every search term to match the combined action/actor/entity/id/metadata text before pagination; and falls back to the legacy room image only for missing gallery-RPC errors during a rolling or pre-migration deployment.
- Phase 16 verification: typecheck and lint passed; 28 unit-test files / 185 tests passed; 11 database-test files / 141 tests passed; the production build passed; the custom-confirmation and exact-title Audit Log focused checks passed 2/2; room-detail light/dark accessibility checks passed 2/2; the complete Playwright suite passed 92/92; and `git diff --check` passed (with pre-existing line-ending notices only).
- Vercel reported `Deployment has completed` for `43dccd1`. Production smoke checks returned HTTP 200 for `/`, `/reserve`, `/recurring-request`, `/privacy`, `/terms`, and `/availability`.
- Remaining operational follow-up: monitor Supabase, Vercel, Resend, room-image uploads, recurring requests, and staff lifecycle emails during normal production use. No synthetic production reservation or cancellation was created during this rollout.

### Phase 17 local follow-up status

- Public room details now use a focused client-side gallery whose thumbnail buttons update the large preview, retain access to the primary image, expose `aria-pressed` state, and support native keyboard activation.
- The E2E Supabase mock serves two room images and the focused Playwright test verifies pointer and keyboard selection. Local private-IP image optimization is allowed only when `NEXT_PUBLIC_SUPABASE_URL` explicitly points to `localhost` or `127.0.0.1`; production remains limited to the public Supabase storage path.
- Verification: typecheck and lint passed; 28 unit-test files / 185 tests passed; 11 database-test files / 141 tests passed; the production build passed; the focused room-gallery Playwright test passed 1/1; and the complete Playwright suite passed 93/93.
- Phase 17 was committed as `f1a35d2` (`Make room galleries interactive`), pushed to `origin/main`, and deployed successfully by Vercel. A production HTTP check returned 200 with the gallery markup, and a live headless-browser check confirmed that selecting the second Main Sanctuary thumbnail updates the large preview and `aria-pressed` state.
- No migration was required. Next: monitor normal production use and investigate only if room-image or gallery telemetry reports a failure.

### Phase 18 rollout status

- `/admin/recurring-guide` documents all eight practical recurrence scenarios using the exact New reservation field labels, examples, edge cases, limits, conflict behavior, and post-creation actions.
- `Recurring Guide` is permission-filtered for both active staff roles in the desktop sidebar and mobile More sheet. Guide calls to action link to the new `#recurrence` scroll target in the create form.
- Verification: typecheck and lint passed; 28 unit-test files / 185 tests passed; 11 database-test files / 141 tests passed; the production build passed; focused guide tests passed 2/2; focused light/dark accessibility/responsive tests passed 2/2; and the complete Playwright suite passed 97/97.
- No migration was required. Phase 18 was committed as `0687c40` (`Add recurring reservations guide`), pushed to `origin/main`, and deployed successfully by Vercel on 2026-09-27.

### Phase 19 rollout status

- Users & Roles marks active invited profiles with no acceptance timestamp as `Invitation pending` and offers a confirmation-protected `Resend invite` action.
- The Server Action reasserts Super Admin permission and reloads the profile before generating a fresh recovery/setup token and sending the existing branded invitation template. Ineligible profiles fail closed. Password setup now invokes the idempotent invitation lifecycle RPC for invite and recovery setup sessions so a resent link preserves the one-time acceptance audit and notification.
- No migration is required. Verification: typecheck and lint passed; 28 unit-test files / 185 tests passed; 11 database-test files / 141 tests passed; the production build passed; the focused resend check passed 1/1; the focused Admin access file passed 10/10; and the complete Playwright suite passed 98/98.
- Phase 19 shipped with Phases 20–21 in commit `1c2e55d` (`Improve invitations and recurring requests`), which was pushed to `origin/main` and deployed successfully by Vercel on 2026-09-27.

### Phase 20 rollout status

- Recurring-date request inserts now queue one idempotent branded acknowledgement to the requester
  through the existing durable system-email outbox. The request Server Action schedules an immediate
  post-response attempt, and the existing cron continues to retry queued or failed delivery.
- New append-only migration `20260927100000_recurring_requester_confirmation_email.sql` adds the
  transactional queue trigger and extends service-role email context with the recurring request and
  room. The user confirmed it was applied to the hosted project on 2026-09-27.
- Verification: typecheck and lint passed; 28 unit-test files / 186 tests passed; 11 database-test
  files / 141 tests passed; the production build passed; the focused recurring-request browser test
  passed 1/1; and the complete Playwright suite passed 98/98.
- Phase 20 shipped with Phases 19 and 21 in commit `1c2e55d`; Vercel reported a successful production deployment after the migration was applied.

### Phase 21 rollout status

- The recurring-date request form now uses the same configured booking grid and native-select styling
  as the one-time reservation flow. End times unlock after a start selection and include only later
  boundaries; the Server Action rejects off-grid times independently.
- All visible inputs use one controlled client draft. Hydrated submission dispatches the Server Action
  without the framework's automatic form reset, and every error response carries the submitted values
  as a progressive-enhancement fallback.
- Verification: typecheck and lint passed; 28 unit-test files / 186 tests passed; 11 database-test
  files / 141 tests passed; the production build passed; the focused browser regression passed 1/1;
  and the complete Playwright suite passed 98/98.
- No migration is required for Phase 21. Phases 19–21 shipped in commit `1c2e55d`; production smoke checks returned HTTP 200 for `/`, `/reserve`, `/recurring-request`, and `/admin/login`.

### Phase 22 local follow-up status

- **Duplicate staff emails:** root cause documented as ADR-42. Series occurrences no longer queue per-reservation staff emails; creating a series queues one `recurring_series_staff_created` summary per staff recipient. Append-only migration `20261003100000_series_staff_email_summary.sql` also deletes still-queued per-occurrence staff emails. **Applied to the hosted project on 2026-10-03** with `supabase db push`; a follow-up query confirmed no per-occurrence staff emails remain queued.
- **Primary image:** the room editor's image list has a `Make primary` button on every non-primary image (reorder only; the first path is the primary). No schema change.
- **10 MB source images:** accepted source size is 10 MB; the browser compresses stepwise to under 1.5 MB and rejects an image that cannot fit under the unchanged 2 MB storage cap. Browsers that cannot encode WebP fall back to JPEG.
- Verification: typecheck and lint passed; 28 unit-test files / 192 tests passed; 11 database-test files / 142 tests passed; the production build passed; the complete Playwright suite passed 99/99.
- Rollout: the code was deployed from `45de824` first, then the migration was applied. `20260927100000_recurring_requester_confirmation_email.sql` had been run earlier through the SQL editor without a ledger entry, so it was marked applied with `supabase migration repair --status applied 20260927100000` before the push.
- Still to observe: the next recurring series created should send each opted-in staff member one "New recurring reservation" email.

### Phase 23 local follow-up status

- **Export limits removed:** reservation CSV/PDF exports no longer require dates, no longer default to the current year, and no longer stop at one year or 1,000 rows. No dates means every matching reservation ("All dates" in the PDF header); `from`/`to` are optional bounds. Details are in ADR-33.
- Append-only migration `20261004100000_unbounded_reservation_export.sql` replaces `admin_export_reservations` with optional `p_from`/`p_to` and a new `p_offset`. **Applied to the hosted project on 2026-10-04** with `supabase db push`, after the code deployed from `1c42b81`. The owner confirmed an undated CSV export includes every reservation. It accepts every call the previous version did, so the order did not matter.
- The server reads pages of 1,000 until a short page ends the result. A safety ceiling of 20,000 rows fails with HTTP 413 and a clear message rather than returning a truncated file. `database.types.ts` was regenerated.
- Verification: typecheck and lint passed; 29 unit-test files / 198 tests passed; 12 database-test files / 147 tests passed (including a 1,100-row paging test); the production build passed; the complete Playwright suite passed 99/99.

### Phase 24 local follow-up status

- **Turnstile on the recurring-date request form:** the form now renders `TurnstileWidget`, sends a hidden `turnstileToken`, and the Server Action verifies it (after the honeypot, fill-time and field validation, before rate-limit counters or any database write). Rejection is recoverable and keeps the visitor's input. Off when Turnstile isn't configured. See ADR-43.
- Each form's token is bound to its own Cloudflare action (`reserve`, `recurring-request`) via `src/lib/security/turnstile-actions.ts`, and `verifyTurnstile` takes the expected action, so a token minted on one form can't be used on the other.
- No migration, environment-variable or Cloudflare-dashboard change is required: the same widget and keys protect both forms.
- Verification: typecheck and lint passed; 31 unit-test files / 208 tests passed (new verifier and action tests); 12 database-test files / 147 tests passed; the production build passed; the complete Playwright suite passed 99/99. A real-browser check against Cloudflare's test keys showed the widget rendering in the form, a token reaching the server, the server's siteverify rejection of the test token's `example.com` hostname, preserved input and no CSP violations. The accepted path is covered by unit tests, since test tokens can't carry this site's hostname.
- Status: committed locally; not yet pushed or deployed.

### Phase 25 local follow-up status

- **Draft kept across a refresh:** the recurring-date request form saves what the visitor typed in `sessionStorage` (this browser tab only, discarded when the tab closes) and restores it after a reload, with a "Start over" button. Logic lives in `src/lib/drafts/recurring-request-draft.ts`. The Privacy/Terms acceptance is deliberately never saved, so consent is given again for each submission. Restored values are re-checked against the current rooms, time grid and dates. The draft is cleared when a request is sent. See ADR-44.
- **Capacity warning:** once a room is chosen, the attendance field shows "<room> is set up for up to N people" and the shared `CapacityWarning` appears live when attendance exceeds the room's capacity. It is a warning only and never blocks sending (ADR-4). The page now passes each room's capacity to the form.
- No migration or environment change. The one lint exception (`react-hooks/set-state-in-effect`, around the one-time sessionStorage restore) is documented in the code.
- Verification: typecheck and lint passed; 32 unit-test files / 214 tests passed; 12 database-test files / 147 tests passed; the production build passed; the complete Playwright suite passed 101/101. Screenshots at 1000px, 320px and dark mode showed no horizontal overflow.
- Status: committed locally; not yet pushed or deployed.

### Phase 26 local follow-up status

- **Draft kept across a refresh in the 3-step reservation form:** `/reserve` now saves its answers and the current step in `sessionStorage` and restores them after a reload, with the same "We restored what you had entered" notice and "Start over" button as the recurring-request form. Logic lives in `src/lib/drafts/reservation-draft.ts`; the storage accessor is shared in `src/lib/drafts/storage.ts`. See ADR-45.
- The Privacy/Terms acceptance is never saved. Restored data is re-validated: a room that is gone, a past or beyond-horizon date, a removed ministry, or answers that no longer pass validation send the visitor back to the first step that needs attention. A draft belongs to the link it was started from: a different pre-filled URL ignores and clears it. The original form-shown time is saved too, so the 3-second minimum-fill check still counts from when the form was first shown (a refresh cannot restart or skip it). The confirmation page clears the draft.
- No migration or environment change. The one lint exception (`react-hooks/set-state-in-effect`, around the one-time restore) is documented in the code.
- Verification: typecheck and lint passed with no warnings; 33 unit-test files / 227 tests passed; 12 database-test files / 147 tests passed; the production build passed; the complete Playwright suite passed 103/103. A restored-state check at 1000px, 320px and in dark mode showed no axe violations and no horizontal overflow.
- Status: committed locally; not yet pushed or deployed.

## Church Calendar Phase 10 checkpoint — current

- Phase 9 is **APPROVED** at `70470867d9b6560839457a5fe34bde93e2e2fdde`.
  Accepted exact-SHA checks: typecheck, lint, 250 unit tests, 216 database tests,
  production build, 121/121 Playwright tests with no skips, and all nine real
  PostgreSQL public-approval races. Vercel reported success.
- Phase 10 is authorized **for WordPress foundation only**. First verify the actual
  church website's calendar source, installed plugin/version, API and authentication,
  event model, write/cancel semantics, recurrence and whether calendars share a source.
  Only after discovery justifies the design, implement isolated staging/dry-run mapping,
  durable idempotent outbox, bounded retries, visibility and audit. No live WordPress
  writes or automatic publishing. Stop for owner/reviewer approval before Phase 11.
  The owner authorized the live Supabase migration on 2026-11-29. Production
  application deployment and merge remain separate release decisions. Real
  calendar-client and email delivery checks, conflict-scale profiling and hosted-runtime
  checks beyond the smoke tests below remain release gates.
- The owner subsequently approved the Reserve-A-Room calendar and planning
  rollout with external subscriptions disabled. The website and planning form
  launch separately from the Google Calendar subscription validation.
  `PUBLIC_CALENDAR_SUBSCRIPTIONS_ENABLED` must remain unset or false in Production
  until the separate subscription rollout. Verify both feed routes are disabled
  before enabling the approved planner policy.
- **Production split launch — 2026-12-01 Central:** PR #1 merged as `df5153b`,
  and Vercel successfully deployed it to the live domain. Typecheck, lint, 260
  unit tests, 217 database tests, and all 125 browser tests passed on `0d35f17`.
  The live calendar, reservations, availability, and approved legal pages loaded.
  Both subscription feeds returned 404 and the subscription help article was
  unavailable. The planner policy is enabled with both versions set to
  `2026-11-29`. The 2027 Church Calendar is the one active open cycle. Live
  Calendar Setup, Conflict Center, and Calendar Plans were verified in the staff
  session. Next: validate Google Calendar refresh and cancellation independently
  before enabling external subscriptions.
- **Planner and Calendar Setup follow-up — 2026-12-02:** The `codex/planner-workflow` review branch gives
  planners a three-step editor with contextual help, draft saving and field
  visibility based on location, schedule and public sharing. The save action
  drops inactive form fields and fills in the end date for one-day events.
  Calendar Setup splits cycle creation, cycle management and resources into
  separate views, with a cycle selector and searchable ministry groups.
  The shared toast component styles short-lived feedback across the app.
  Help Center instructions use the new navigation. No database migration is
  needed for these changes. Typecheck, lint, 260 unit tests, and 18 focused
  Chromium tests against an isolated production build passed before preview.
- The owner authorized merging the planner workflow after the invitation toast
  correction. Calendar Setup gives the existing email worker a brief window to
  confirm sending and continues the same attempt if it takes longer. The toast
  reflects the observed result. The existing retry job backs up delivery.
- **Planner workflow release — 2026-12-02 Central:** PR #2 merged to `main`
  as `cc0c3f7` after typecheck, lint, unit tests, database tests, and all 125
  browser tests passed on `a6832e6`. Vercel reported Production ready. The
  live calendar and reservation pages returned 200. Both subscription feed
  routes returned 404. There was no database migration.
- **Google Calendar subscription verification — 2026-12-02 Central:** The same
  anonymous QA feed and existing Google subscription showed the December 6
  fictional event once at 1–2 PM Central instead of noon–1 PM. Google removed
  the December 7 fictional event after the feed marked it cancelled. Both
  originals had been visible in this subscription before Google refreshed it.
  The refresh had not completed at the earlier check about 48 minutes after
  publication. The exact refresh time is unknown. Production still serves the
  public calendar with both feed routes disabled. A separate release decision
  is needed to enable subscriptions.
- **Public Calendar Month view:** The public Church Calendar opens in Month
  view and offers List. Switching layouts, navigating months, and returning from an
  event detail preserve the selected date and view. Multi-day events appear on
  each occupied date. The same allowlisted public data source serves both views.
  No database migration is needed. Typecheck, lint, 267 unit tests, and nine
  focused Chromium tests passed for the preview. The owner approved merging
  after making Month the default on December 2, 2026 Central Time.
- **Staff Church Calendar CSV import:** The review branch
  `codex/church-calendar-import` adds the Excel-compatible template and
  staff-only upload, validation, conflict preview, and confirmation receipt.
  The append-only migration `20261202190000_church_calendar_import.sql` keeps
  import batches private, creates immutable staff submissions and leaves
  publication and room approval to the existing Church Calendar workflow.
  Local verification covered 271 unit tests, 222 database tests and 10 focused
  Chromium tests against an isolated build. A synthetic 100-event import
  completed successfully in the local database. Hosted migration and release
  remain pending.
- The hosted import preview depends on that same migration. When it is
  missing, the import page identifies the required database update. Manual QA
  can use the loopback-only E2E mock and a fictional 2027 cycle instead. The
  room-conflict test derives both the CSV date and the booking date in church
  time, including when CI and the church are on different calendar dates.
- Read-only discovery is recorded in `docs/CHURCH_CALENDAR_WORDPRESS_DISCOVERY.md`.
  The `/events/` archive uses The Events Calendar; `/our-events/` embeds an Elementor
  calendar with an unverified source. Their November results differ, and a recurring
  event's displayed time differs from its API time. The public REST index advertises
  event routes, but write/authentication behavior and an isolated staging
  environment remain unverified. Follow the discovery checklist and verify isolation
  and provider behavior before building the dry-run foundation. Do not put existing
  public meeting-access details in fixtures or logs.
- Owner selected `/events/` as the current target and requires a provider-neutral
  `CalendarPublisher` boundary: Reserve-A-Room is authoritative, The Events Calendar
  is one replaceable adapter, and the public JSON/ICS feeds never depend on external
  synchronization. The discovery document now records the approved contract, generic
  identity/outbox model, safety invariants and test matrix. The staging URL, isolation,
  provider authentication and mutation/idempotency behavior remain unverified; complete
  the discovery gate before provider-specific schema, mapping or network dispatch.
- The owner confirmed the HostGator plan lacks staging space. On 2026-11-28 the
  owner reported WordPress `7.1.5`, The Events Calendar `6.18.5`, Events Calendar
  Pro (since upgraded to `7.8.5`), and supplied screenshots confirming fixed
  WordPress `UTC−5` and site-wide timezone display. The owner supplied the Pro
  archive, and its plugin header confirms `7.8.5`. A private WordPress Playground
  run with these versions reproduced winter/summer display behavior and verified
  single-event create, update, draft withdrawal, and duplicate on repeated create.
  A loopback HTTP run verified application passwords, spring-DST all-day storage,
  independent occurrence changes, and positive reconciliation by matching slug,
  author and payload. Hosted authentication remains separate and production writes
  remain outside Phase 10.
- Phase 10 adds `20261129100000_calendar_sync_dry_run.sql` and the staff
  publication preview. The separate producer, leased jobs, bounded retries and
  transition audit operate on public history. Super Admins can run a batch. The
  adapter uses the verified occurrence contract, blocks ambiguous fall-back times,
  and prepares requests without a transport or WordPress credentials.
- Verification on the Phase 10 code: typecheck, lint, 258 unit tests, 217 database
  tests, production-mode build and all 121 Playwright tests passed. Native PostgreSQL
  read-committed public room approval and competing sync claims passed. Phase 10
  is ready for owner/reviewer approval on the calendar review branch.
- **Live database rollout — 2026-11-29:** Applied all 29 Church Calendar migrations
  through `20261129100000` from `9f8749c` via the authenticated Supabase SQL editor
  after the CLI returned 403. The exact atomic batch passed a native PostgreSQL
  rehearsal. The hosted ledger now has 53 entries, and a post-commit checksum matched
  all 53 existing bookings. The live admin calendar rendered reservations. The Vercel
  preview Church Calendar rendered its empty state and its public JSON returned
  version 1 with zero events. The migration created zero calendar-linked bookings and
  queued zero calendar emails. Production still serves `main` at `1f287ee`.
- Preview and Production share this database. Calendar approvals and planner invitations
  in Preview can affect live room availability and queue live emails. The production
  email worker on `1f287ee` does not recognize the new calendar email types, so verify
  the complete workflow in isolation before testing with live approvals or invitations.
- **Production app preflight — 2026-11-29:** Vercel Preview succeeded for `9f8749c`.
  Typecheck, lint, 258 unit tests, 217 database tests, the production-mode build and
  six focused Chromium checks passed. An isolated PostgreSQL benchmark evaluated
  2,880 synthetic submitted occurrences and returned 5,472 conflict records in
  2.96–3.48 seconds. The conflicts page requests one unpaginated RPC result, so
  check completeness under the Data API row limit before release.
- The owner confirmed both planner Privacy Policy and Terms additions are approved
  effective November 29, 2026. The review branch uses `2026-11-29` for both documents
  and checks that the planner acknowledgment matches the published versions. The
  Conflict Center pages the existing staff read and retains the page after decisions.
- Vercel lists no `CALENDAR_PLAN_LINK_SECRET` in the project or shared variables.
  The calendar branch stays in Preview pending release review, configuration and
  the remaining runtime verifications. The approved planner version still needs
  live activation after the matching legal pages are deployed using the procedure
  in `docs/CHURCH_CALENDAR_IMPLEMENTATION_PLAN.md#planner-policy-rollout`.
- **Public calendar experience follow-up — 2026-11-29:** The user requested a
  review of the public `/calendar` flow and direct access to the subscription URL.
  The calendar review branch adds a responsive month agenda,
  consistent event details, and a subscription dialog with clipboard feedback,
  a Google Calendar shortcut, and a separate one-time download. The feed contracts
  and database are unaffected. The next release verification for subscriptions
  is a Google Calendar update and cancellation check with a public synthetic feed.
  Typecheck, lint, the isolated production-mode build, 258 unit tests, 217 database
  tests and all 123 Chromium tests passed. The owner requested a Vercel Preview
  from `codex/church-calendar-phase1` for this follow-up.
- **Plain-language follow-up — 2026-11-29:** The owner asked for nontechnical
  instructions throughout the app. The calendar dialog uses ordinary action labels and
  describes Preview limitations in terms of automatic updates and downloads. The audit
  also simplified security checks, sign-in and email errors, booking guidance, planner
  instructions, and staff calendar operations. The existing review branch is the next
  Preview target.
- **Help Center follow-up:** The owner requested role-based, illustrated guides and
  asked how to publish events. Reserve-A-Room publishes approved public events from
  ministry plans. Google Calendar followers receive those events through a subscription.
  Visitor help is at `/help`, staff help is at `/admin/help`, and planners open help
  from their private plan. Guide text and screenshots are selected server-side using
  the existing staff and planner access checks. Capture examples against the local mock
  only. Future support tools should use the same article IDs and access checks.
  The production-mode local build, typecheck, lint, 258 unit tests, and nine
  focused browser tests passed. Desktop light and mobile dark checks found no
  automated accessibility violations or horizontal overflow on the Help Center.
- **Planner invitation follow-up — 2026-11-29:** Draft cycles can send invitations
  but only open cycles within their planning window can grant access. Calendar Setup,
  invitation emails, and the Help Center explain that boundary. New links keep the
  private key in a browser fragment until the planner selects **Continue**. Legacy
  complete links are supported and incomplete links show recovery steps. System email
  uses the public origin for its logo. No migration or change to live cycle or policy
  settings is needed for this fix. Typecheck, lint, 258 unit tests, 217 database tests,
  and a production-mode build with seven focused Chromium tests passed. The next
  release check is an isolated email-to-browser test on
  the hosted review build, including request and analytics log redaction.
- **Planner experience follow-up:** The private planner route now uses a branded
  invitation page with a named action and separate states for confirmed access, an
  unavailable form, and the agreement. Signed-in planners can check for availability
  again without replacing an invitation. The workspace groups events, review and
  submission, and shows the deadline separately from the event dates. The existing
  invitation exchange and versioned policy checks still govern access. No migration
  is required. Typecheck, lint, 258 unit tests, 217 database tests, an isolated
  production-mode build, and all eight targeted Chromium tests passed. The waiting
  state passed an accessibility scan with no horizontal overflow at 320px in dark
  mode. Use the existing review branch for the preview deployment.

## Church Calendar Phase 9 checkpoint — historical

- The reviewer technically approved Phase 9 at `9b3989ceb78567acaa7dfbb3a127acb0a49b040d`
  with 249 unit / 216 DB / 121 browser tests, and the owner approved the recommended
  cancellation and unpublishing policy. Final approval and Phase 10 authorization were
  subsequently granted at `70470867`, as recorded above.
- Phase 9 follow-up implements append-only content-free publication history in
  `20261115100000_calendar_publication_history.sql`. Previously public occurrences
  get a minimal same-UID, higher-sequence cancellation in ICS and synchronization JSON
  after cancellation, public-to-internal replacement, or removal from a later revision;
  never-public occurrences get none. Retention is until the later of 90 days after
  withdrawal or 30 days after the last public occurrence end. Republishing an identity
  advances its sequence and supersedes the cancellation. The web calendar hides them.
  Approval and withdrawal reconciliation is deferred to the end of the existing atomic
  transaction, after replacement and copied cancellations settle. Historical data predating
  migration is seeded only for currently public commitments; earlier visibility is unknown.
  Run all gates on the final committed SHA, push only this review branch and stop for
  review. The reviewer approved this follow-up at `70470867`. No hosted migration or
  production deployment is authorized.

- Phase 8 is **APPROVED** at `f1af1276cd34896d90eab71d8b9426d14d296e86`.
  Exact-SHA verification passed typecheck, lint, 245 unit tests, 215 database tests,
  production build and 119/119 Playwright tests without skips; Vercel passed.
- Phase 9 is **authorized** for an accessible public calendar and privacy-safe ICS
  and JSON feeds from approved immutable commitments, stable occurrence identity,
  timezone/all-day correctness and caching. The owner subsequently authorized the
  cancellation policy stated above. Phase 9 is now approved. Do not
  merge to main, deploy production or apply hosted migrations. Real
  provider delivery verification and realistic-scale conflict profiling remain release gates.

- Phase 9 implementation for review: `20261114100000_calendar_public_feed.sql`
  exposes only current approved, public, uncancelled occurrence snapshots through
  allowlisted anonymous RPCs. `/calendar` provides a responsive monthly agenda and
  stable occurrence details; `/api/calendar/public.json` and `/api/calendar/public.ics`
  provide bounded feeds. UIDs combine event and logical occurrence identities.
  Responses revalidate against the database with ETags, and the ICS feed fails rather
  than silently truncating beyond 5,000 entries. Cancellation tombstones were added
  in the follow-up above. Run all quality
  gates on the final commit and review were completed as recorded above. No
  hosted migration, production deployment, merge, or live WordPress publishing.

- Historical: Phase 7 is **APPROVED** at `7b46d46a97e0cb262adf578db72fd581e70e7fd2`.
  The reviewer accepted exact-SHA typecheck, lint, 243 unit tests, 210 database
  tests, production build, and 117/117 Playwright tests with no skips; Vercel passed.
  **Phase 8 is authorized** for the planning dashboard, durable idempotent reminders,
  and prior-plan copies as drafts with mandatory date review. Do not merge to main,
  deploy production or apply hosted migrations; Phase 9 has since been authorized.
  Profile the existing full-set conflict engine at realistic scale before release.

- Phase 8 was reviewed at `e58768a93f69a398c323c11f7d30c5e0380259a3`; the reviewer
  accepted exact-SHA typecheck, lint, 245 unit tests, 213 database tests, production
  build and 119/119 Playwright tests with no skips. The initial review required one
  reminder fix, subsequently approved at `f1af1276`. Old queued milestones must not
  be delivered after the current milestone or the seven-day overdue window changes.
- Phase 8 implementation on `codex/church-calendar-phase1`: the planning dashboard
  and staff-only aggregate RPC are in `20261112100000_calendar_planning_dashboard.sql`;
  reminders, deadline revisions and a service-only idempotent outbox queue are in
  `20261112110000_calendar_plan_reminders.sql`; safe prior-plan draft copies and a
  database-enforced date-review gate are in `20261112120000_calendar_copy_prior_drafts.sql`.
  Copies start without dates, rooms or resources; duplication also preserves the review
  requirement. The cron queues due reminders before its existing email sweep and
  continues the sweep even if the reminder queue fails. Planner emails use Resend.
  No hosted migrations or production rollout is authorized.
- Remediation migration `20261113100000_calendar_reminder_milestones.sql` uses one
  private milestone helper for queueing and delivery. The context rejects stale
  milestones and overdue messages at or beyond seven days, including first attempts.
  The exact-SHA checks and review were subsequently completed as recorded above.

- Phase 6 is **approved** at `38d7ca381d2cd30bea9b55a68e089b10e135b3ad`.
  The reviewer accepted exact-SHA typecheck, lint, 241 unit tests, 208 database
  tests, production build, 114/114 Playwright tests with no skips, and the complete
  real PostgreSQL approval, submission/approval, resource allocation, room,
  resource and exclusivity race matrices. Vercel reported success.
- The former Phase 7 authorization covered the Church Calendar view with filters/layers,
  year view, mobile agenda and accessible keyboard controls; relabel the existing
  `/admin/calendar` as Room Schedule. Avoid schema additions unless a measured
  read-model/index requirement justifies an append-only migration. Stop for review
  after Phase 7. That review is complete; do not merge, deploy production or apply hosted migrations.
- Phase 7 implementation: the staff master view is `/admin/church-calendar` and
  the existing `/admin/calendar` is labelled Room Schedule. Super Admin cycle and
  resource configuration moved to `/admin/church-calendar/setup`; its actions and
  redirects use the new path. The master view includes year, month, week, day and
  agenda modes, keyboard-accessible date links, mobile agenda, filters and layers.
  Calendar-created room holds are omitted from the separate room overlay.
- A local measurement showed that the existing staff occurrence RPC returned 1,200
  rows / 615,601 JSON bytes for one event when only 30 days (30 rows) were requested.
  Therefore append-only migration `20261110100000_calendar_master_read_model.sql`
  provides bounded, staff-authorized calendar and conflict-indicator reads plus
  filter choices; no tables or indexes were added. Conflict indicators still invoke
  the existing whole-active-set conflict engine; profile realistic scale before release.
- Phase 7 was reviewed at `ef86261593a24c51b2d9ad349340f82ab77ee0dd`; exact-SHA
  verification passed typecheck, lint, 241 unit tests, 210 database tests, production
  build and 116/116 Playwright tests with no skips. The reviewer required one fix:
  associate conflict indicators and filters using each immutable occurrence's full
  setup/event/cleanup occupancy, not its displayed event times. That review gate is resolved.
- The remediation was approved at `7b46d46a97e0cb262adf578db72fd581e70e7fd2`.
  Append-only migration `20261111100000_calendar_master_occupancy.sql`
  exposes immutable occupancy in a staff-only bounded read, retains the earlier RPC,
  and expands the conflict lookup for setup/cleanup across date boundaries. The
  calendar continues displaying event times. Profile the existing whole-set conflict
  engine at realistic scale before release.
- The first full browser run exposed an existing dark-mode unread notification badge
  contrast failure once the new fixture raised the count to ten. The badge now uses a
  dark text color in dark mode; the full suite must pass with that fixture present.
- The complete gates passed on the approved Phase 7 remediation. For Phase 8, run
  typecheck, lint, unit and DB suites, production build and full Playwright on the
  final commit. Push only `codex/church-calendar-phase1` and stop for
  review. Never report earlier-iteration checks as exact-SHA evidence.

## Church Calendar Phase 6 review remediation — historical

- Phase 5 was approved at `ebe480dffd627c948b9408147fac2689dd562add`.
  Phase 6 was implemented and pushed at `2c020f1a60a5caf128f7b30cd29e6251bce09c2b`.
  The reviewer approved its core architecture but requires two narrow fixes before
  final Phase 6 approval: room-contact fields only for effective future room holds,
  and accurate recording of actual advance-horizon bypass use. Phase 7 is blocked
  only pending the reviewer's final approval of this remediation, which has since
  been granted at `38d7ca3`. Do not merge to
  main, deploy production, or apply hosted migrations.
- Exact-SHA verification of `2c020f1`: typecheck and lint passed; 241 unit tests,
  204 database tests, the production build and 114/114 Playwright tests passed with
  no browser skips. Real PostgreSQL room, resource and roomless-exclusive approval
  races passed under READ COMMITTED, REPEATABLE READ and SERIALIZABLE; submission
  versus approval passed in both orderings at all three levels; the existing resource
  allocation race passed at all three levels. Vercel reported success for that SHA.
- Remediation uses append-only migration `20261109100000_calendar_approval_contact_and_audit.sql`.
  Verify conditional contacts against immutable occurrence room requests and carried
  cancellation history; enforce the requirement again in the approval transaction.
  Track horizon use against the same church-local date and per-room booking horizon
  used by the reservation validator. Staff UI requirements are only a display hint.
  Run all quality gates, the complete browser suite and all native PostgreSQL race
  matrices on the exact remediation commit; push only this branch and stop for review.
  Draft planner legal language remains subject to church/legal approval before release.

## Church Calendar Phase 6 implementation checkpoint — historical

- Phase 5 approved at `ebe480dffd627c948b9408147fac2689dd562add`. Phase 6 is
  authorized on `codex/church-calendar-phase1`; stop for functional review before
  Phase 7. Do not merge, deploy, or apply hosted migrations.
- The owner permits only a narrow authenticated calendar-transaction bypass of the
  advance-booking horizon. Existing hour, grid, overnight, room, food, overlap,
  resource and authorization rules remain mandatory. Use database-enforced,
  transaction-bound capabilities; never trust caller-provided source or session
  variables. Protect calendar-managed holds from ordinary mutation paths.
- Required work: atomic current-revision approval with current conflict decisions,
  approved-event exclusivity, ordered locks, complete room/resource commitments,
  audit and idempotent branded notices; dedicated safe edits/cancellations that retain
  history; real concurrent approval and capacity tests, rollback/guard tests, and
  complete quality gates. Record actual implementation and verification below before
  handing off. The previous Phase 5 stop instruction is historical.
- Historical implementation: `20261108100000_calendar_reservation_guards.sql`
  adds a private transaction/reservation/occurrence/operation capability, links a hold
  to a submitted occurrence, checks room, occupancy and food against the immutable
  snapshot, and blocks ordinary mutation/deletion. The existing reservation validator
  permits only a capability-backed insert to bypass the horizon. No API role can
  write capabilities. The guard test in
  `church-calendar-conflicts.test.ts` uses a test-only owner-written capability; it is
  not an approval implementation. A real calendar transaction must create and remove
  its capabilities in the same transaction. `20261108110000_calendar_commitment_ledger.sql`
  adds an unexposed commitment ledger tied to the correct event/submission, at most
  one active commitment per event, historical closure guards, and a linked-hold key.
  The reviewer has since assessed the complete Phase 6 implementation; see the
  current review-remediation checkpoint above.
- `20261108120000_calendar_approval_core.sql` adds private, ungranted primitives
  for first approval, replacement and event cancellation. They lock and check the
  submitted revision, current conflicts and decisions, approved on-site exclusivity,
  room/resource rows, and create or release linked holds and allocations atomically;
  replacement preserves past commitments. Calendar holds suppress ordinary reservation
  email. A private singleton revision is updated under the global advisory lock in
  approval and both cancellation paths so transactions using an older Repeatable Read
  snapshot fail with a serialization error. Native PostgreSQL races exercised this.
  `20261108130000_calendar_approved_conflicts.sql` updates conflict and resource
  calculations for approved and cancelled snapshots and excludes an edited event's own
  prior commitments. `20261108125000` / `20261108160000` add private occurrence-level
  cancellation and carry cancelled logical dates forward across replacement revisions.
  `20261108140000` queues versioned branded event and plan notices transactionally;
  the worker uses stable provider keys and refuses uncertain late retries. The local
  tests exercise first approval, replacement, past history, event and occurrence
  cancellation, stale decisions, privacy, multi-room rollback, outbox rollback and notice
  deduplication. `20261108170000` serializes planner submission with approval before
  taking cycle locks, closing a proposal-phantom race. `20261108180000` grants only
  authenticated callers the staff mutation wrappers; the staff UI is enabled locally.
  Database checks remain authoritative. Neither migration is applied to a hosted project.
- On the uncommitted iteration, the native PostgreSQL room, resource and roomless
  exclusive approval races passed at READ COMMITTED, REPEATABLE READ and SERIALIZABLE;
  the earlier resource-allocation race also passed all three. The submission/approval
  races passed in both orders at all three isolation levels. Their harnesses accept
  only empty localhost `calendar_race_*` databases. Repeat every race on the final SHA.
- During the first complete Phase 6 browser run, the new approval workflow exposed an
  ambiguous "Request changes" selector in an older calendar test because both tests
  share a database. The selector is scoped to the intended plan. Re-run the complete
  suite on the final commit; the complete run subsequently passed 114/114 on `2c020f1`.

## Church Calendar Phase 5 checkpoint — 2026-11-03 (historical)

- Reviewer requested Phase 5 decision-model remediation at `ecda643`: append
  `20261107100000_calendar_conflict_decision_context.sql`, separate `advance`
  (selected participant required) from `acknowledge` (no selected event), and
  keep hard conflicts non-overridable. Warning UI has no winner selector.
  Decisions are append-only; PostgreSQL snapshots the fingerprint facts, policy
  revision, related entity, affected ranges, and each submitted participant's
  event, revision and occurrence identities into the decision and audit record.
  Older preview decisions retain explicitly incomplete legacy history and cannot
  satisfy a current typed decision; they must be reviewed again. The current
  fingerprint remains the validity authority.
- Run the complete checks and PostgreSQL concurrency tests on the final remediation
  commit, push only `codex/church-calendar-phase1`, and stop for review; Phase 6 is
  not authorized. Report exact results and the final SHA in the handoff response.

- Phase 4 was approved at `47985dbe40c2d10499d6a69e502e5ea9a304ae12`; Phase 5
  conflicts are authorized on `codex/church-calendar-phase1`. Use the reviewer's
  initial policy: exclusive on-site church events cover the property for the full
  setup/event/cleanup occupancy; offsite and virtual events are excluded. Scope
  `church_wide` is not itself exclusive. The large-event warning defaults to 100
  attendees and is configurable by a Super Admin; room-capacity warnings are separate.
- Phase 5 appends `20261106100000_church_calendar_conflicts.sql`, adds the staff
  Conflict Center and non-identifying planner guidance. Operational/policy hard blocks,
  provisional planning conflicts and warnings are distinct; staff decisions identify
  a selected event and reason, are fingerprinted to current inputs, and cannot override
  hard blocks. No approval or room-reservation creation is exposed. Existing schema has
  no approved Church Calendar event state; Phase 6 must extend and recheck operational
  approved-event/exclusivity handling inside its atomic approval transaction.
- Conflict queries currently compute all active submitted occurrences and the staff
  screen is not paginated. Profile representative full-cycle workloads and add bounded
  querying/pagination as needed before production release; small test fixtures do not
  establish production-scale performance.
- Verify all checks and the complete browser suite on the final commit, push only the
  existing review branch, and stop for review before Phase 6. No production deployment,
  hosted migration, policy publication, or external notification is authorized.

- The reviewer withheld Phase 4 approval at `6953d3a6f0da06b83bf4dee05eee19e3466846c5`
  because removed ministries still counted as provisional resource demand. Follow-up
  migration `20261105100000_calendar_active_plan_resource_demand.sql` filters inactive
  plans, retains the last submitted snapshot while an active plan awaits changes, and
  uses a revision floor so restoring a removed plan cannot revive stale demand or
  allocate its old requests until a fresh revision is submitted. Confirmed allocations
  remain counted and historical snapshots are unchanged. Run the full gates and the
  real PostgreSQL races on the final review commit, push this branch, and stop for the
  narrow Phase 4 re-review. That re-review approved Phase 4 and authorized Phase 5
  using the initial exclusivity and warning policies described above.
- Phase 3 was approved at `ba4428d07227034d1e36254806f1726b44ce3524`; Phase 4
  resources are authorized on `codex/church-calendar-phase1`. Stop for review before
  Phase 6; do not merge, deploy, run hosted migrations, expose event approval, create
  room reservations, or build the Conflict Center.
- Phase 4 appends `20261104100000_church_calendar_resources.sql`: Super Admin
  configuration locks a resource and prevents quantity reductions below peak confirmed
  concurrent use. A private allocation ledger and private, ungranted allocation/release
  primitives serialize mutations on the resource row; row-version updates protect
  stricter PostgreSQL isolation levels. Staff availability reports confirmed and
  provisional demand separately using half-open interval endpoint sweeps and the most
  recent immutable submitted snapshot. The Super Admin resource page supports editing,
  deactivation, and aggregate demand lookup. Planner requests stay provisional.
- The real PostgreSQL race harness is `scripts/test-calendar-resource-concurrency.mjs`.
  It requires an empty local `calendar_race_*` database and refuses non-loopback hosts.
  The portable PostgreSQL binaries and isolated test cluster are in ignored `.next`;
  they are local test tools, not deployed dependencies. Before claiming Phase 4 complete,
  run the race on the final committed SHA and the complete typecheck/lint/unit/DB/build/
  Playwright gates; report exact totals to the reviewer. Confirmed allocations are not
  user-accessible: Phase 6 must revalidate current event/cycle state, lock resources in
  stable order, and coordinate reservations and approval atomically.

- The Phase 3 reviewer reviewed `b7e5e745a3d7eea10ff529212c3db01aa9c0ca86` and
  required one narrow recurrence-interval correction, approved at `ba4428d`. The follow-up hides the interval for weekdays and both yearly rules,
  rejects tampered non-1 intervals, and adds append-only migration
  `20261103100000_calendar_fixed_recurrence_intervals.sql` to enforce the invariant on
  draft writes and submission inserts. Existing inconsistent historical rows are not
  rewritten; their drafts must be corrected before a new submission. Run all checks on
  the exact Phase 4 commit and push this branch for the reviewer's re-review.
- The reviewer approved Phase 2 at `a7d58865193e9cea021b229a38bc11794f07367b`
  and authorized Phase 3, which has since been approved. No production merge, deployment, hosted
  migration, production resource allocation, actual reservation, approval, conflict
  resolution, or booking-horizon bypass is authorized. Preserve legal/notification
  release gates and the existing reservation recurrence 12-month/50-instance limit.
- Phase 3 appends `20261102100000_church_calendar_occurrences.sql` with provisional
  occurrences, room/resource exceptions and immutable submission materializations.
  Complete draft schedules also materialize a revision-checked mutable projection,
  allowing date-specific exceptions before submission; staff read immutable snapshots.
  The materializer runs in the submission transaction, caps events at 1,200 dates,
  preserves logical IDs, detects DST gaps and retains superseded history. No production
  rollout or hosted migration occurred.

- Historical review at `a7ea458` required soft withdrawal, stable specific-date
  identities/per-date times and all-day events. Those fixes were approved at `a7d5886`.
  Stop before Phase 6; do not merge or deploy. Branded submission and
  change-request emails are a production release blocker, and legal approval is still
  required before enabling the planner policy gate. Primary/Secondary uniqueness is
  an open, non-blocking owner decision.
- The remediation uses append-only migration `20261031100000_calendar_phase2_review_fixes.sql`.
  Specific-date IDs survive edits; removals are tombstoned; snapshots retain date IDs,
  local date/time details and all-day status. Previously submitted events may be
  withdrawn only when changes are requested, with a draft-version check, preserving
  prior snapshots and audit.
  The full exact-SHA verification results belong in the handoff response; do not amend
  the reviewed commit after testing without repeating verification on the new SHA.

- The owner approved corrected Phase 0 and Phase 1 and authorized Phase 2. The detailed
  specification is `docs/CHURCH_CALENDAR_IMPLEMENTATION_PLAN.md`.
- Work on `codex/church-calendar-phase1`, based on verified main `1f287ee`; keep the
  unrelated `03b721c` security remediation on its separate branch. No production writes.
- A cycle spans at most three years. Each ministry plan supports at most five active,
  unexpired planner grants; revocations and rotations affect only that planner. Only a
  Super Admin may reopen a cycle, with an audited reason.
- Phase 1 covers cycles, plans, independent grants/sessions, minimal resource catalog,
  safe RLS/RPCs, branded invitations, audit and tests. Later phases use the same review
  branch; Phases 1 through 3 have since been approved.
- Phase 1 is implemented on the review branch for owner review. Migration
  `20261029100000_church_calendar_phase1.sql` is not applied to a hosted project.
  `/admin/church-calendar` manages cycles, ministries, invitations and resources;
  `/calendar-plan/[reference]` is the scoped invitation/access page. The full security,
  limitations and isolated rollout/rollback notes are in `docs/CHURCH_CALENDAR_PHASE1_REVIEW.md`.
- Historical Phase 1 verification at that checkpoint: typecheck and lint passed; unit tests 34 files / 231
  tests; database tests 13 files / 155 tests; isolated `npm run build` passed; full
  Playwright 107/107, plus the final focused calendar file 2/2. No tests skipped. The
  first browser run found two unrelated test-fixture timing/date collisions that were
  fixed before the successful rerun. Real Resend delivery, real multi-connection
  PostgreSQL concurrency, and hosting-log redaction still need isolated release checks.
- Required server-only `CALENDAR_PLAN_LINK_SECRET` must be generated independently per
  environment; changing it requires replacing and resending outstanding invitations.
  Next: verify Phase 5, then request owner/reviewer review. Do not
  start Phase 6, push a migration to production, deploy, merge, enable planner policies,
  or publish legal updates without the owner's subsequent authorization. Proposed legal
  wording is in `docs/CHURCH_CALENDAR_LEGAL_DRAFT.md`; Primary/Secondary uniqueness is
  undecided and labels retain their existing descriptive behavior.
- Phase 2 adds local migration `20261030100000_calendar_planning_portal.sql`, the
  planner form and `/admin/calendar-submissions`, and a policy gate that starts disabled.
  Drafts can be incomplete; submission snapshots are immutable and create no operational
  reservations. Staff may request changes while the cycle is open. The branch must stop
  for review; no hosted migration or production deployment has been performed.
- Phase 2 verification: `npm run check` passed typecheck, lint, 35 unit files / 233
  tests and 14 database files / 167 tests. The isolated production build passed with
  hosted Supabase and Resend credentials disabled; the focused database file passed
  8/8 after the build. The full Playwright suite passed 108/108 on the preceding
  iteration, and the final mobile planner and light/dark submissions accessibility
  checks passed 3/3 after the targeted changes. The subsequent exact-SHA remediation
  was approved; Phase 3 is now underway, with production rollout still unauthorized.

### Phase 1 review fixes — 2026-10-30

- The reviewer withheld final Phase 1 approval pending two fixes. Cycle input, display
  and planner deadlines now use `app_settings.timezone`; stale rendered forms and a
  concurrent timezone change are rejected rather than silently shifting times.
- Super Admins can remove a participating ministry from a draft/open cycle after
  confirmation. The transaction preserves its plan/history, revokes its grants and
  sessions, and records the actor, ministry and time. Re-adding it restores participation
  without restoring credentials. Existing other-ministry access is unaffected.
- The Phase 1 migration was edited because the owner/reviewer confirmed it has not been
  applied to a hosted database. Once applied anywhere, subsequent schema changes must be
  append-only. No hosted data or production settings were changed during these fixes.
- Verification: typecheck and lint passed; unit tests 35 files / 233 tests; database tests
  13 files / 159 tests; isolated production build passed; full Playwright 108/108, with
  the final audit/error-message refinements separately passing the focused 3/3 browser tests.
  No tests were skipped. Real provider delivery, real multi-connection PostgreSQL
  contention, and hosting-log redaction remain pre-release checks.
- Phase 1 was approved at `dbee565098f583d5462ed6edfe99f6460aae17ce`; Phase 2 was
  subsequently approved, and Phase 3 is authorized on this branch. Follow-ups:
  owner decision on uniqueness of Primary/Secondary labels and a planner Sign Out action.
  Draft planner legal updates for owner/legal review; do not publish or release the
  Phase 2 portal without that approval. Push review branches and leave them unmerged.

## Required quality gates

Run checks proportionate to each phase and run the complete relevant suite before production handoff:

```powershell
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build
npm run test:e2e
```

On this Windows machine, Playwright can use the installed browser without downloading another copy:

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:e2e
```

Never claim a check passed unless it was run successfully in the current worktree. Record infrastructure-caused skips or failures explicitly.

## Handoff discipline

- Implement in small, reviewable phases matching the implementation plan.
- Add or update tests in the same phase as behavior changes.
- Update `README.md` and `docs/ARCHITECTURE.md` when setup, schema, security boundaries, routes, or operator workflows change.
- Mark completed plan tasks and record the exact next task, unresolved decisions, migration names, and latest verification results in the plan's checkpoint section.
- Do not place credentials, token hashes, private URLs, or `.env.local` values in tracked files, commits, logs, screenshots, or handoff notes.
- Do not deploy, mutate production data, or push schema changes merely to test an idea. Validate locally first, then provide the user with an explicit production rollout and rollback checklist.
