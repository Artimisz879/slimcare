# SlimCare — Project Status

**Rule for all agents:** OpenCode model = `deepseek/deepseek-flash` ONLY. Never deepseek pro, anywhere.

## Environment (verified 2026-12-03)
- Windows 11, git-bash terminal. Node v26.7.0, npm 11.19.0, git 2.53, opencode v2.4.2.
- No pnpm/bun/docker. PostgreSQL 17.12 installer via winget (StackBuilder, superpassword set, port 5432, service `postgresql-x64-17`).
- Project scaffolded at `~/slimcare` (create-next-app: TS, App Router, Tailwind, src/, alias `@/*`, npm).
- OpenCode pinned to `deepseek/deepseek-flash` in project `opencode.jsonc` (model + small_model + agents). Global config defaults to pro — ALWAYS run with project config active (cwd = ~/slimcare) or pass `-m deepseek/deepseek-flash`.
- Run pattern: `cd ~/slimcare && env -u PWD opencode run --auto -m deepseek/deepseek-flash '<task>'`

## Phase log
- [x] PHASE 0 — Environment inspection (done 2026-12-03)
- [x] Requirements copied to `REQUIREMENTS.md`
- [x] Scaffold Next.js app + `.env.example` + `opencode.jsonc`
- [x] PostgreSQL install + `slimcare` database + DATABASE_URL in `.env`
  - StackBuilder installer blocked (needs admin/UAC, prompt never appeared) → using **portable zonky PG 17.12 binaries** at `~/pg17` (initdb done, data dir `~/pg17/data`).
  - Server listens on **127.0.0.1:5433** (NOT 5432 — 5432 bind was denied). Start with: `powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\style\slimcare\scripts\start-pg.ps1` (idempotent, run at dev start; server does not persist across reboots).
  - DB `slimcare`, user `slimcare` / `slimcare_local_dev` (trust locally). Verified: `SELECT version()` → 17.12, DB_READY.
  - NOTE: 7 zombie `postgres.exe` procs from the aborted installer cannot be killed without admin; harmless (not listening). A reboot clears them.
- [ ] PHASE 1 — Technical foundation (Prisma schema, auth, design system, docs/)
  - [x] docs/ARCHITECTURE.md (294 lines) + docs/ROADMAP.md (187 lines) via OpenCode deepseek-flash
  - [x] PHASE 1A database foundation (2026-12-03): Prisma 7.10.1 (`prisma7.config.ts`, adapter-pg, client → `src/generated/prisma`), init migration applied, 43 tables live, `tsc --noEmit` clean. Verified by parent (migrate status + pg query + tsc).
  - [ ] PHASE 1B auth foundation; remaining 1A notes: seed roles/permissions, form immutability triggers, token utils (deferred to Phase 1B/3)
  - npm audit: 3 high in `effect` (Prisma CLI dep); `audit fix --force` would break Prisma 7 → leave, revisit before production.
  - [x] PHASE 1A — Database foundation (done 2026-12-03)
    - [x] Installed `prisma`/`@prisma/client` 7.10.1, `@prisma/adapter-pg`, `zod`, `bcryptjs`, plus dev `vitest`, `tsx`
    - [x] `prisma/schema.prisma`: 43 tables covering all §8 entities + `registration_tokens`, `patient_update_tokens`, `jobs`, `membership_permission_grants`, `support_access_grants`
    - [x] UUID PKs, `clinic_id` + indexes on every clinic-owned table, composite tenant FKs, soft deletes, enums, unique keys and per-clinic `next_patient_number` counter
    - [x] `prisma7.config.ts` reads `DATABASE_URL` (Prisma 7 config + `PrismaPg` adapter)
    - [x] Migration `20261202170610_init` created and applied
    - [x] `src/lib/database.ts` process-wide PrismaClient singleton
    - [x] Scripts: `db:migrate`, `db:studio`, `db:push`, `db:generate`, `db:migrate:deploy`, `test`, `test:watch`
    - [x] Verified: `prisma migrate status`, `tsc --noEmit`, live client query (43 tables, 0 clinics)
    - [ ] Seed/fixture data and schema-level immutability triggers (later Phase 1/3 work)
- [x] PHASE 2 — Core clinic system (2026-12-03, verified by parent: 68 tests/10 files, tsc clean, build ok). Notes: staff invite = MVP create-with-password (no email delivery yet); logo upload/branch UI deferred; GET-only HTTP smoke (Playwright e2e later); plans/subscriptions UI = Phase 7.
- [x] PHASE 3A — Patient intake submission (2026-12-03, verified by parent: 97 tests/14 files, tsc clean). Default form auto-published at clinic creation (deliberate deviation from ARCHITECTURE §9 drafts rule — registration works immediately; builder publish flow in 3B). Duplicate review stores strongest candidate only; consent attaches to patient after staff "link existing"; no upload fields yet; no extra public throttle beyond token max_uses; browser e2e pending Phase 8.
- [x] PHASE 3B — Form builder + versioning (2026-12-03, verified by parent: 108 tests/16 files, tsc clean, own build run OK 27 pages). Scenario E proven: v2 publish keeps v1 unchanged; DB trigger rejects direct history edits; disable→unavailable state; duplicate forms independent. Run ended early on DeepSeek "Insufficient Balance" AFTER tests/build passed (tail summary never printed).
- [x] PHASE 4 — Patient management (2026-12-03, verified by parent: 122 tests/17 files, tsc clean; ran on aras/deepseek-v4.1-flash after the old deepseek credit blocker was resolved)
- [x] PHASE 5 — Doctor workspace (merged a6ba8d6; parent-verified: 168 tests/23 files, tsc clean, merged build OK)
- [x] PHASE 6 — Monitoring and reporting (same merge; verified together with F5)
- [x] STAFF ROLES SIMPLIFICATION (2026-12-05) — tenant roles collapsed to `clinic_owner` + `clinic_member`; doctor/nurse/staff are job-title labels with identical permissions. Staff management, settings, subscription, branches and audit stay owner-only. Suspension archives the membership (data kept, account deactivated, sessions revoked) with reactivation by the owner. One user = one tenant: an existing email cannot join a second clinic. Migration `20261205110000_staff-single-role` re-points legacy memberships and backfills job titles.
- [ ] PHASE 7 — SaaS management
- [ ] PHASE 8 — Security and QA
- [ ] PHASE 9 — Final delivery

## Blockers
- (none currently)

## Conventions
- Synthetic data only. Never real patient data. No fabricated test results in reports.
- No `git push` / publish / deploy without explicit owner approval.
- Do not mark a feature done without actually running it.

---

## PHASE 1B — Auth foundation + base design system (done 2026-12-03)

### Delivered
- Migration `20261202171013_auth_foundation` (applied): `password_reset_tokens` (SHA-256 hash only, `expires_at`, single-use `used_at`), `login_attempts` (DB-backed email/IP failure counter), `users.mfa_last_used_step` (TOTP replay guard).
- `src/lib/auth/`: `password.ts` (bcrypt cost 12 + policy), `token.ts` (32-byte base64url tokens, SHA-256 hashes, constant-time compare), `session.ts` + `session-policy.ts` (server-side `user_sessions`, revocation, expiry, last-seen throttle), `cookies.ts` (HttpOnly, SameSite=Lax, Secure in production, TTL from `SESSION_TTL_HOURS`), `rate-limit.ts` (PostgreSQL counter, 5 failures/email and 25/IP per 15 min), `mfa.ts` (RFC 6238 TOTP, AES-256-GCM secret storage), `roles.ts` (full role matrix), `guards.ts` (`requireAuth`, `requireTenant`, `requireRole`, `requirePermission`, `ensureResourceClinic`; membership re-read from DB every request), `security-log.ts`, `request.ts`.
- `src/modules/authentication/`: Zod schemas, login/logout service, password reset request + single-use confirm (revokes all sessions), MFA enrolment/confirm, and server actions. Login form is wired to the real action; no mock auth.
- Routes: `(auth)/login`, `(auth)/forgot-password`, `(auth)/reset-password/[token]`, authenticated `/account/security` (MFA), and guarded `/c/[clinicSlug]` landing. Root layout uses Inter; `globals.css` defines teal `brand` scale, neutral surfaces, card radius/shadow, form/button primitives.
- Tests: 8 files / 54 tests. Unit coverage for token hashing, password hashing/policy, session expiry/revocation, TTL parsing + cookie flags, rate-limit policy, full role matrix, TOTP vectors/replay/encryption. Real-DB integration creates two clinics + owner/nurse/doctor, logs in, validates sessions, proves wrong-clinic resolution returns 404, checks permission/role denials, expired sessions, DB throttling, and reset-token hashing/single-use/expiry.

### Verification (actual command output)
- `npm test` → `Test Files 8 passed (8)`, `Tests 54 passed (54)`, duration 2.90s, exit 0.
- `npx tsc --noEmit` → no output, `TSC_EXIT=0`.
- `npm run build` → Next.js 16.5.0 compiled successfully, TypeScript finished, 9/9 static pages generated, exit 0. Routes: `/` (static), `/login` (partial), `/forgot-password` (static), `/reset-password/[token]` (partial), `/c/[clinicSlug]` (partial), `/account/security` (partial).
- `npm run lint` → no errors or warnings.
- Live HTTP smoke against `next start`: synthetic owner POST to `/login` returned `303`, `LOCATION=/c/<slug>`, `SET_COOKIE_HTTPONLY=true`, `SET_COOKIE_SAMESITE_LAX=true`, session cookie present. Synthetic smoke rows were deleted afterwards.

### Notes / limitations (not silently skipped)
- MFA enforcement is per-user via `users.mfa_enabled`; mandatory MFA for `super_admin` / `clinic_owner` / `clinic_admin` remains later hardening per ARCHITECTURE §4.
- Email has only the `console` driver. Reset tokens are created, hashed, expiring and single-use, but the reset link is not delivered until SMTP is configured; the console driver logs masked recipient + template only (never the link/token).
- Current local `AUTH_SECRET` does not meet the 32-character minimum. Login still works because request fingerprinting degrades safely, but MFA secret encryption requires rotating `AUTH_SECRET` in `.env` (owner action; `.env` was not modified).
- Assignment-scoped reads (nurse assigned-patient, doctor own-patient reports) are withheld until Phase 4 assignment checks; nurses have no `MEDICAL_READ`/consultation permissions by default.
- Role/permission reference rows still need a seed script; the integration test upserts the five roles it needs.

---

## PHASE 2 — Core clinic system (done 2026-12-03)

### Route decision (documented)
- The clinic workspace lives at **`/c/[clinicSlug]`**, not `/dashboard`. This matches ARCHITECTURE §3.2 tenant resolution and the Phase 1 guarded landing route, keeps the clinic identity in the URL, and lets a user with several memberships resolve exactly one clinic per request.
- Platform administration lives at **`/platform`** with `/platform/login`, `/platform/clinics`.

### Database
- New migration `20261202172536_phase2_platform_sessions` adds `platform_sessions` (server-side, revocable platform-admin sessions, token hash only). `platform_users` remains the canonical platform identity; clinic staff remain in `users`.
- No existing table or column was altered, and `.env` was not touched.

### Clinics module (`src/modules/clinics/`)
- `createClinic`: one transaction creates the clinic (active for manual sandbox onboarding), the per-clinic `clinic_settings` rows (`branding`, `registration`), the owner `users` row with bcrypt hash, the `clinic_owner` membership, and a 256-bit registration token. The plaintext token is returned once; only its SHA-256 hash and an 8-character prefix are stored. Creates an audit row.
- `updateClinicProfile` / `getClinicProfile`: profile, contact, address, timezone and brand colour; Zod validation; owner-only mutation (`clinic:profile:manage`); audit row. Cross-clinic ids are rejected with 404, a `PERMISSION_DENIED` security event and a `security.cross_clinic_access_denied` audit row.
- Staff: `listStaff`, `createStaff`, `setStaffStatus`. Owner may create clinic admins, doctors and nurses; clinic admins may create doctors and nurses only; owners/admins cannot create owners or super admins. Suspending a membership revokes that user's clinic-scoped sessions immediately. Passwords are bcrypt hashes; no plaintext is stored or audited.
- Registration tokens/QR: `createRegistrationToken`, `revokeRegistrationToken`, `listRegistrationTokens`, `validateRegistrationToken`. QR PNG data URLs are rendered server-side with `qrcode`. Validation is a real hash lookup plus purpose, expiry, revocation, usage-limit and clinic-status checks.
- Overview: `getClinicOverview` reads real clinic-scoped counts (total patients, 30-day registrations, pending submissions, incomplete forms, upcoming appointments, active staff) and recent audit activity. Values unavailable to a role are shown as `—`, never as hardcoded numbers.

### Dashboard and routes
- Sidebar shell matches REQUIREMENTS §7.2: Overview, Patients, Patient Registration, Intake Forms, Consultations, Progress Monitoring, Appointments, Documents, Reports, Staff, Settings, Subscription.
- Implemented now: Overview, Patient Registration (QR/token management), Staff, Settings.
- Phase empty states (real routes, no dead links): Patients (Phase 4), Intake Forms (Phase 3), Consultations (Phase 5), Progress Monitoring (Phase 6), Appointments (Phase 6), Documents (Phase 4), Reports (Phase 6), Subscription (Phase 7).
- Staff nav is hidden for roles lacking `clinic:staff:read`; the service still enforces the denial server-side.
- `/register/[token]` is public, mobile-first, `noindex`, and validates the real token before showing the clinic name. The form itself is a documented Phase 3 placeholder; no patient data is collected yet.

### Platform administration
- `/platform/login` authenticates a `platform_users` row with bcrypt, DB-backed throttling and a server-side `platform_sessions` cookie.
- `/platform/clinics` lists clinics with owner, status, membership/patient counts and creation date; creates a clinic + owner + first registration QR; suspends and reactivates clinics. Suspension sets `clinics.status = suspended`, records a reason, revokes clinic-scoped sessions and writes platform audit rows. Platform pages expose no patient, consultation, document or form-answer records.
- `npx tsx scripts/create-platform-admin.ts --email <email> --name "<name>" --password "<password>"` provisions/updates a platform administrator (no default credentials committed).

### Tests added
- Unit (`tests/unit/clinics/schemas.test.ts`): slug rules, IANA timezone validation, optional profile fields, brand colour, role-option restrictions, staff role rejection for owner/platform roles, token setting coercion/defaults.
- Integration (`tests/integration/clinics.test.ts`, real PostgreSQL): clinic creation writes settings/owner/token hash; duplicate slug rejected; profile update persists branding; Clinic A owner cannot read/update Clinic B (404 + security event + audit row); nurse cannot list or create staff; admin cannot create another admin; owner suspends/reactivates staff and the clinic session is revoked; registration token hash/expiry/revocation/QR behaviour; platform login, clinic listing, suspension blocks tenant access, reactivation restores it.

### Verification (actual command output)
- `npm test` → `Test Files 10 passed (10)`, `Tests 68 passed (68)`, duration 7.73s, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no errors or warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, TypeScript finished, 24/24 static pages generated, exit 0. All 12 clinic routes plus `/platform`, `/platform/login`, `/platform/clinics` and `/register/[token]` are present.
- Live HTTP smoke against `next start` with synthetic rows (deleted afterwards): overview `200` contains "Total patients"; settings `200`; staff `200`; registration `200`; forms placeholder `200`; platform clinics `200`; valid registration `200` with "This link is valid"; invalid token `200` with rejection copy; unauthenticated clinic/platform requests rendered redirects to `/login` and `/platform/login` respectively. Smoke rows were removed.

### Notes / limitations
- Staff "invitation" is MVP account creation with an initial password set by the owner/admin; no email delivery yet (console email driver).
- Logo upload is not built; branding currently covers clinic name, contact, address, timezone and brand colour.
- Branch CRUD UI is deferred (schema and settings foundation exist).
- Platform plans, subscriptions and platform audit browser remain Phase 7; `/platform` intentionally exposes only clinic list/create/suspend/reactivate.
- `platform_sessions` was added because `user_sessions` is FK-bound to clinic `users`; platform admins must not receive a clinic membership.

---

## PHASE 3A — Patient intake submission workflow (done 2026-12-03)

### Delivered
- Migration `20261203091410_phase3a_intake_submission` (applied). Adds `form_submissions.duplicate_match_type`, `form_submissions.duplicate_candidate_patient_id` (FK to `patients`, `ON DELETE SET NULL`) and a duplicate-review index. The same migration backfills a default published intake form for every existing clinic that had none, using the clinic owner (or first active member) as publisher.
- Default form definition in `src/modules/intake/default-form.ts`: 5 sections (personal, measurements, medical, additional, consent) and 26 fields covering MyKid/NRIC/passport type + number, DOB, gender, phone, email, address, height/weight/waist, conditions, allergies, medications, family/previous history, previous treatment, nullable pregnancy/breastfeeding status, goals, previous attempts, other notes and a required privacy-consent checkbox. Version settings freeze section/field labels and the consent notice text/version (`2026-12-03-v1`); checksum is a SHA-256 of the canonical definition.
- Clinic creation now seeds `intake_forms` + `intake_form_versions` + `intake_form_fields` inside the same transaction as the clinic owner/membership/token, records an audit row `clinic.intake_form.seeded`, and sets `published_version_id`.
- Public registration at `/register/[token]`: token hash/purpose/expiry/revocation/usage/clinic-status validation, clinic name from the token, mobile-first 5-step flow (personal → measurements → medical → additional → review + consent + submit), progress bar, per-field inline Zod validation, server field errors mapped to the exact step, and `sessionStorage` draft persistence keyed by form version. Draft is cleared after success. The confirmation page shows the clinic reference for a newly created patient and explains duplicate review without making medical claims.
- Server pipeline `src/modules/intake/service.ts`: locks the registration token row (`FOR UPDATE`), resolves clinic/form/version server-side, validates answers against the frozen version (unknown field id, wrong type, invalid option/date/number, missing required, duplicate answers all rejected), detects duplicates clinic-scoped, allocates patient codes atomically from `clinics.next_patient_number` (`SC-000001`), creates `form_submissions` as DRAFT then SUBMITTED, stores `form_answers` with frozen `field_id` + `field_key`, stores the consent snapshot, records `patient_consents` for new patients, increments token usage and writes `intake.submission.draft_created` + `intake.submission.submitted` audit rows in one transaction.
- Duplicate policy (`src/modules/intake/duplicate.ts`): normalised exact ID → `id_exact` hard block (no second patient; submission linked to existing candidate); exact normalised phone → `phone_exact` soft flag; normalised name + DOB → `name_dob` soft flag. Exact ID wins over phone over name+DOB. No automatic merge and no overwrite of the candidate patient. Hard/soft matches set `duplicate_review_required`, `duplicate_match_type` and `duplicate_candidate_patient_id`.
- Staff queue at `/c/[clinicSlug]/registration`: real submission list with patient name/code/phone, form version, submitted time, status badge and duplicate-review flag. Detail page `/c/[clinicSlug]/registration/[submissionId]` renders answers grouped by the pinned version's sections, shows the consent snapshot/checksum and duplicate candidate, and exposes review actions (under review, reviewed, requires additional info). Clinic admins can resolve duplicates by linking the existing patient or explicitly creating a new patient; an exact ID match cannot create a second patient. `INTAKE_SUBMISSION_REVIEW` is enforced server-side; owners remain read-only by default per the role matrix.
- `/c/[clinicSlug]/forms` now shows the real default form, published version, field/section counts, consent version and checksum instead of a Phase 3 placeholder. It clearly marks custom building/publishing as the next step.

### Tests added
- Unit (`tests/unit/intake/duplicate.test.ts`): ID/phone/name normalisation, hard vs soft match, precedence, no-match.
- Unit (`tests/unit/intake/validation.test.ts`): unknown field id, wrong number type, missing required, unconfirmed consent, ranges, invalid options/dates/future dates, duplicate answers, multi-select, optional blanks, default-form completeness/version fields.
- Unit (`tests/unit/intake/client-validation.test.ts`): inline Zod field validation and typed payload conversion.
- Integration (`tests/integration/intake.test.ts`, real PostgreSQL): seeded published form; happy path creates `SC-000001`, pinned `form_version_id`, answer rows, consent snapshot + `patient_consents`, token usage and both audit rows; exact MyKid duplicate creates no second patient and flags `id_exact`; two clinics/tokens stay isolated and cross-version field ids are rejected; tampered payloads write nothing; staff queue/detail/status actions; soft phone match resolved by staff into a new patient (`SC-000002`, linked as duplicate-of) without auto-merge; hard ID duplicate blocks staff create-new but allows link-existing.

### Verification (actual command output)
- `npm test` → `Test Files 14 passed (14)`, `Tests 97 passed (97)`, duration 21.66s, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no errors or warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, TypeScript finished, 25/25 static pages generated, exit 0. New routes present: `/register/[token]`, `/c/[clinicSlug]/registration/[submissionId]`; registration and forms routes built as partial-render dynamic pages.
- Live HTTP smoke against `next start` with one synthetic clinic/token (rows removed afterwards):
  - `/register/<valid token>` → `200`, contains the token's clinic name, "About you", "Continue" and the consent notice text.
  - `/register/not-a-real-token-value-1234` → `200`, contains the invalid-link copy.
  - Authenticated `/c/<slug>/registration` → `200`, contains "Intake submissions" and the submitted patient.
  - Authenticated submission detail → `200`, contains "About you", the patient name, "Consent snapshot", version 1 and the read-only-owner message.
  - Authenticated `/c/<slug>/forms` → `200`, shows "Clinic default", "Published version 1", 26 fields, 5 sections and consent `2026-12-03-v1`.

### Notes / limitations (not silently skipped)
- `ARCHITECTURE.md` §9 says seeded templates are drafts, never auto-published. The default intake form is published during clinic creation because Phase 3A requires a working public form immediately. The owner is recorded as publisher; clinic review of the default template is still an owner task. This is a deliberate, documented deviation for this phase.
- Duplicate review stores the strongest candidate only (`duplicate_candidate_patient_id`) rather than a candidate list. Further candidates are re-evaluated by the review UI later if needed.
- For duplicate-linked submissions, no `patient_consents` row is attributed to the candidate until staff confirm "link existing"; the consent snapshot is always stored on the submission. Staff "create new" records consent on the new patient.
- The public form has no file-upload fields in the default version; file upload handling remains a later form-field task.
- Public submission throttling beyond token `max_uses` is not implemented yet (Phase 8 hardening); token use is row-locked so concurrent submissions cannot exceed the use limit.
- The form builder (create/duplicate/reorder/publish custom versions) is not part of 3A; the default version and its immutability/pinning are live, and the forms page is read-only.
- SMS/email notification of new submissions via the outbox is not wired yet; staff see the queue immediately and the audit rows are written in the submission transaction.

---

## PHASE 3B — Intake form builder + immutable versioning (done 2026-12-03)

### Delivered
- Migration `20261203120000_phase3b_form_builder` (applied):
  - `clinics.default_intake_form_id` FK → `intake_forms(id)` (`ON DELETE SET NULL`) with an index and a backfill that prefers the seeded template. This is the explicit form selection used by public registration (the original schema had no token → form FK).
  - Immutability triggers `intake_form_versions_immutable` and `intake_form_fields_immutable`. Any UPDATE/DELETE on a row belonging to a published version raises SQLSTATE `23514`, and fields cannot be inserted into a published version either. A session GUC, `slimcare.form_history_maintenance=on`, is reserved for migration/test teardown only; application code never sets it.
- Forms list at `/c/[clinicSlug]/forms` (replaces the 3A read-only card): name, published version, status, submission count, updated date, draft-in-progress badge, consent version, checksum prefix, and actions create / edit builder / preview / duplicate / disable / “use for registration”.
- Builder at `/c/[clinicSlug]/forms/[formId]`: add/remove/reorder sections and fields; field types short_text, long_text, number, date, dropdown, radio, checkbox_group, yes_no, checkbox (needed for the consent field), and file; required toggle, help text, placeholder, sensitive flag, numeric min/max, text length, email/phone format, date bounds, dropdown/radio/checkbox-group option editor. Zod validates the full payload server-side (`builderFormPayloadSchema`), with publish-only rules (`full_name` short text field, required consent checkbox, file fields optional until Phase 8).
- **Explicit save is the chosen model (not autosave).** Edits stay in the browser until “Save draft” or “Publish version”. Saving creates/updates a draft version and replaces only draft field rows. Publishing persists the current editor state, flips the draft to `published`, computes the SHA-256 checksum, and repoints `intake_forms.published_version_id`. Opening the builder after a publish starts from the published version and the next save/publish creates a fresh draft v+1. No prior published version is updated or retired.
- Preview at `/c/[clinicSlug]/forms/[formId]/preview`: reuses the public registration component so the saved draft renders exactly as patients see it; submission and draft persistence are disabled and a preview banner is shown. If no draft is saved, the preview shows the current published version with a note.
- Public registration `/register/[token]` now resolves the clinic’s `default_intake_form_id` explicitly and renders that form’s latest published version. Resolution rule for legacy clinics with a null pointer: oldest template form with a published version, then oldest form with any published version. Once a default pointer exists it is authoritative — disabling it closes registration rather than silently switching forms.
- Disable sets `intake_forms.status = retired`; public registration returns the new `form_disabled` reason and renders “Registration is closed”. Published history and existing submissions remain unchanged. Publishing a new version re-enables the form.
- Duplicate creates a new form in `draft` with an independent v1 draft and copied field rows/options/settings. Create starts a new draft from the standard questionnaire. Both are clinic-scoped and audit-logged. The registration page now names the form/version that links will use and links to Intake Forms.
- File fields are persisted in form definitions and rendered as unavailable on the patient form; upload/storage collection is deliberately not wired (Phase 8). Draft payloads permit incomplete forms; publish blocks incomplete required rules.

### Tests added
- Unit `tests/unit/intake/builder.test.ts` (7 tests): client-safe builder serialization, key slugging/uniqueness, option normalization and duplicate rejection, numeric/length validation conversion, section/field round-trip from stored versions, publish-only readiness rules.
- Integration `tests/integration/form-builder.test.ts` (4 tests, real PostgreSQL, Scenario E): v1 submit → publish v2 with changed labels/new field → v2 submit; submission 1 still resolves v1 answers/labels and submission 2 resolves v2; direct UPDATE/DELETE on published v1 fields and UPDATE on the published version are rejected by the trigger and the rows remain intact; disable returns `form_disabled` and submission fails with `form_unavailable`; save creates draft v2 while public stays on v1 and preview shows the saved draft; duplicate/create produce independent field rows and copies do not mutate the source.
- Existing integration teardown enables the maintenance GUC inside a transaction before deleting form history.

### Verification (actual command output)
- `npx tsc --noEmit` → no output, `TSC_EXIT=0`.
- `npm run lint` → no errors or warnings, exit 0.
- `npm test` → `Test Files 16 passed (16)`, `Tests 108 passed (108)`, duration 27.31s, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, TypeScript finished, 27/27 static pages generated, exit 0. New routes: `/c/[clinicSlug]/forms/[formId]` and `/c/[clinicSlug]/forms/[formId]/preview`; forms list/registration/preview built as partial-render dynamic pages.
- Live HTTP smoke against `next start` with one synthetic clinic (rows removed afterwards):
  - `/c/<slug>/forms` → `200`, contains the form name and “Registration form”.
  - `/c/<slug>/forms/<formId>` → `200`, contains “Explicit save” and “Publish version v2”.
  - `/c/<slug>/forms/<formId>/preview` → `200`, contains “Preview mode” and the patient field labels.
  - `/register/<token>` → `200` with the form; after disabling the default form → `200` with “Registration is closed”.

### Notes / limitations
- The explicit-save model was chosen over autosave so publishing always snapshots a deliberate, fully validated document and two tabs cannot race partial drafts. The builder notes this in the UI.
- Immutability is enforced by triggers, not by Prisma middleware. The GUC escape hatch is intentionally documented for teardown/maintenance; it is never referenced by application code.
- Publishing a draft freezes that `intake_form_version` row (created when the draft was first saved, or at publish if the user publishes directly). This is the v+1 snapshot relative to the prior published version.
- File upload collection/storage, antivirus scanning and document linkage remain Phase 8. A required file field is rejected at publish so patients are never blocked by an unusable upload question.
- `full_name` (short text) and a required consent checkbox are publish requirements because the patient registration pipeline depends on them; drafts may omit them.
- The default form seeded at clinic creation is still auto-published (documented 3A deviation from ARCHITECTURE §9) so registration works immediately; owners can now edit it through the builder and publish v2+.
- No form deletion UI; disable is the supported off-switch so published history is never destroyed. Form names remain unique per clinic, including after any future soft delete.

---

## PHASE 4 — Patient management directory + profile (done 2026-12-03)

### Delivered
- Migration `20261203150000_phase4_patients` (applied): `patients.archived_at`, `patients.archived_by_id` (FK → `users`, `ON DELETE SET NULL`), `patients.archived_reason`, and indexes on `(clinic_id, deleted_at)` and `(clinic_id, archived_at)`. Archive uses `deleted_at` as the existing visibility flag and keeps the reason/actor on the patient row. No hard delete path was added.
- Patients module `src/modules/patients/`:
  - Directory service with server-side search (name, phone, patient code), registration-status filter, active/archived filter, sortable code/name/phone/registered/status columns and server-side pagination. Every query includes `clinic_id: ctx.clinicId`.
  - Profile service with overview, personal information, structured medical history (conditions, allergies, medications), pinned questionnaire submissions, consultations, latest measurements, flags and per-patient activity history.
  - Manual walk-in creation source is stored as `registration_source = 'staff_created'`; patient codes are allocated transactionally from `clinics.next_patient_number` (e.g. `SC-000001`). The staff form runs the same frozen-field validator as public intake (`validateAnswersAgainstVersion`) plus Zod at the action boundary.
  - Personal-information edits are Zod-validated, normalise name/phone/ID, and write audit rows containing changed field names only (no phone, ID or address values). Medical/allergy/medication writes and removals are audited and soft-removed.
- Directory at `/c/[clinicSlug]/patients`: search/filter form, sortable table, last consultation, active/archived filter, pagination and empty states. Create link only appears for roles with `patient:create`.
- Create form at `/c/[clinicSlug]/patients/new` for administrators/nurses, with inline field errors and a link to the new profile.
- Profile at `/c/[clinicSlug]/patients/[patientId]` with all eight tabs: Overview, Personal Information, Medical History, Questionnaires, Consultations, Progress, Documents, Activity History. Consultations/Progress/Documents show explicit Phase 5/6 empty states; Overview reads real database summaries only.
- Questionnaire rows link to the existing pinned-version `/registration/[submissionId]` answer view when the role has intake-submission read; otherwise the row states that access is restricted.
- Permissions aligned to the explicit Phase 4 requirement: owner/admin/doctor full patient-profile read; admin/doctor medical writes; nurse read + personal-information intake edits with no medical writes; owner/admin archive; `super_admin` remains platform-only with no patient permission.
- Role matrix unit/integration expectations were updated for the Phase 4 read/write split (owner/admin medical read, admin medical write, nurse medical read-only).

### Tests added
- Integration `tests/integration/patients.test.ts` (14 tests, real PostgreSQL, synthetic clinics only): per-clinic patient code allocation and `staff_created` source; intake-validation reuse (future DOB, duplicate ID); Clinic A directory never returns Clinic B rows; name/phone/code search; status filter; latest consultation in the directory/profile; name sort + server pagination; nurse edits phone with audited field names; nurse blocked from medical history/allergy/medication writes; doctor adds structured records and soft-archives one; super-admin direct service call denied; cross-clinic profile read denied with a security event; owner archive hides the patient from the default directory and keeps it in the archived filter; create/edit/archive audit rows and newest-first activity history.
- Existing role/unit and auth integration assertions were updated to the Phase 4 permission matrix.

### Verification (actual command output)
- `npm test` → `Test Files 17 passed (17)`, `Tests 122 passed (122)`, duration 23.00s, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no errors or warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, TypeScript finished, 29/29 static pages generated, exit 0. New routes present: `/c/[clinicSlug]/patients`, `/c/[clinicSlug]/patients/[patientId]`, `/c/[clinicSlug]/patients/new`.

### Notes / limitations
- Archive is a visibility change only: the patient, submissions, medical history and audit rows remain in the database. There is no restore/unarchive UI yet; the archived filter exposes retained records for read-only review.
- The Phase 4 requirement for owner/admin full read and admin medical editing intentionally extends the earlier ARCHITECTURE §4 default matrix (which withheld clinical reads from owners/admins). The role tests and this status entry document that change; explicit membership grants remain additive on top.
- Consultations, progress monitoring and documents remain Phase 5/6; their profile tabs are deliberate empty states, while Overview still reads any real consultation/measurement rows already present.
- No browser click-through/E2E test was added this phase. Page rendering is covered by the production build; server behaviour is covered by real-database integration tests.

---

## PHASE 5 — Doctor workspace: consultations + amendment history (done 2026-12-03)

### Delivered
- Migration `20261204000000_phase5_consultations` (applied): adds `consultations.follow_up_recommendation`, `consultations.amendment_reason`, an index on `amended_from_id`, and trigger `consultations_finalised_immutable`. The trigger rejects any UPDATE of a non-draft consultation row with SQLSTATE `23514`; corrections must be written as a new revision row. Existing phase 0-4 migrations were not edited.
- Consultations module `src/modules/consultations/`:
  - Zod schemas for create/amend forms (date, notes, structured observations, assessment, plan, follow-up recommendation/date, mandatory amendment reason).
  - Service records a finalised base consultation inside one transaction: `consultations` row (`status=FINALISED`, `version=1`, `finalised_at`), `clinical_observations` rows, one `clinical_assessments` row, one `treatment_plans` row and a `consultation.created` audit row. `consultationDate` defaults to the current moment when the date field is blank.
  - Amendments load the revision chain, require the amending doctor to be the authoring doctor or the patient's active `PRIMARY_DOCTOR` assignment, then append a NEW row with `amended_from_id` pointing at the original root, `status=AMENDED`, incremented version and `amendment_reason`. Earlier clinical columns are never updated.
  - Audit rows contain ids, version, observation count, amendment reason and changed section names only — no free-text notes, assessment or plan content.
  - Clinic-wide and per-patient listing includes patient code/name, consultation date, doctor, status and version. Detail returns the full record plus every revision with doctor, timestamp, reason and changed sections. Cross-clinic patient/consultation ids return 404 and write a security event through `recordTenantViolation`.
- UI:
  - Patient profile Consultations tab now renders the real consultation history and, for doctors, a create form with read-only patient context (personal information, conditions, active allergies, current medications, latest submitted questionnaire answers, recent progress measurements).
  - `/c/[clinicSlug]/consultations` now has the clinic-wide list with patient code/name + date + doctor, search, patient selector, create form with context, and `?view=<id>` read view with revision history and an amendment form when permitted. No new route files were added outside the file contract; the read view is a query parameter on the existing top-level page.
  - UI uses existing `card`, `field-*` and `btn-*` tokens; no medical advice or diagnosis text is generated.
- Permissions: only `DOCTOR` + `consultation:create` may create, only `DOCTOR` + `consultation:amend` plus authorship/doctor-of-record may amend, and nurses have no consultation read/write. Clinic owners/admins keep their phase-4 read-only consultation access per the existing role matrix.

### Tests added
- Integration `tests/integration/consultations.test.ts` (12 tests, real PostgreSQL, synthetic clinics only): doctor creates finalised base record with observations/assessment/plan/follow-up/audit; record appears in patient history, patient profile and clinic list; context loads personal info, conditions, allergies, medications, latest questionnaire answer and measurements; amendment appends v2 and leaves the v1 row and timestamp unchanged; read view returns who/when/what changed; direct SQL/Prisma UPDATE of a finalised row is rejected by the trigger; a second doctor cannot amend another doctor's record; the active doctor of record can amend; nurse create/amend/read denied with no row changes; cross-clinic patient id denied with security event; cross-clinic consultation read denied with security event and clinic lists stay scoped; create/amend audit rows present.
- Unit `tests/unit/consultations/schemas.test.ts` (4 tests): required clinical fields, date validation, observation cap, patient uuid and meaningful amendment reason.

### Verification (actual command output)
- `npm test` → `Test Files 19 passed (19)`, `Tests 138 passed (138)`, duration 50.25s, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no errors or warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully in 34.2s, TypeScript finished in 31.9s, 29/29 static pages generated, exit 0. `/c/[clinicSlug]/consultations` remains a partial-render dynamic route; no new route files.
- `npx prisma migrate status` → `7 migrations found`, `Database schema is up to date!`.

### Notes / limitations
- The amendment author rule follows the documented role matrix: clinic owners/admins are read-only for consultations (they do not hold `consultation:amend`). “Doctor of record” is implemented as an active `patient_assignments.assignment_type = PRIMARY_DOCTOR` row for the acting doctor.
- The UI read view is served from the existing consultations route via `?view=<id>` because the strict file contract only allowed editing the top-level page; no nested consultation route was created.
- Progress charts and measurement capture remain Phase 6. The consultation form only displays measurements already present.
- The trigger blocks application-level UPDATEs on finalised/amended consultations but still permits row deletion for test/teardown maintenance. Retention deletion policy remains a later operational task.
- Amendments never change `consultation_date`; a correction documents the same encounter. Version numbers are per revision chain rooted at the original consultation.



---

## PHASE 6 — Progress monitoring + PDF reports (done 2026-12-03)

### Delivered
- Migration `20261204000000_phase6-progress` (applied): clinic-wide `(clinic_id, measured_at)` index, physical plausibility CHECK constraints on `progress_records` (weight 20-400 kg, height 50-250 cm, waist 30-300 cm, systolic 50-260, diastolic 30-160, systolic > diastolic when both present, derived BMI 5-200), and an append-only trigger that rejects any UPDATE or DELETE with SQLSTATE `23514`. A session GUC `slimcare.progress_history_maintenance=on` is reserved for migration/test teardown only; application code never sets it.
- Progress module `src/modules/progress/`:
  - Unit-aware validation (kg/lb and cm/m converted to metric before range checks). Nonsense ranges are rejected server-side; the same CHECK constraints backstop the database.
  - Server-side BMI = kg / m², rounded to 2 decimals and stored on the row. Charts/reports use a display-only recompute from weight/height (with the stored value as fallback).
  - Measurement history is append-only. Recording always inserts a new `progress_records` row; there is no edit/delete service path, and `updateMeasurement`/`deleteMeasurement` explicitly reject with `ForbiddenError`.
  - Access policy: owner, administrator, doctor and nurse can record and view measurements (nurses may record blood pressure); report export is owner/administrator/doctor only. Every query is clinic-scoped; a foreign patient id returns 404 and writes a security event + audit row.
  - Audit action `progress.measurement.recorded` stores field names/source only, never clinical values.
- Patient Progress tab now renders `<ProgressTab>` (separate from the Consultations tab): measurement form, weight-over-time and BMI-over-time recharts (empty state below two points), full newest-first history table, and a PDF download link when the role can export.
- `/c/[clinicSlug]/progress` shows a clinic-wide recording form, summary counts, and the newest 30 measurements with per-patient links to the Progress tab.
- Reporting module `src/modules/reporting/`:
  - Patient progress PDF: clinic brand colour/name/legal details/contact, optional logo read from `storage/` or `public/`, patient code/name/demographics, generation date, complete measurement table, BMI trend line, medical-safety disclaimer.
  - Clinic activity PDF: registrations in an inclusive UTC date range (patient code/name/registered time/status) plus total.
  - Consultation history is included only when `src/modules/consultations/service.ts` exists; on this branch that module is absent, so the report omits it without failing.
  - `report_generated` audit row is written after each successful generation.
  - PDF route `GET /c/[clinicSlug]/reports/download?type=patient|activity` requires an authenticated clinic membership, enforces REPORT_READ + REPORT_EXPORT, returns `200 application/pdf` with `Content-Disposition: attachment` and `Cache-Control: private, no-store`, and streams bytes from memory. It is not a public file.
  - `/c/[clinicSlug]/reports` provides real download forms (patient selector / date range) and a medical-safety note.
- **PDF library choice:** `pdf-lib` rather than `@react-pdf/renderer`. pdf-lib is pure JS, small, has no React reconciler/bundler configuration, and allows explicit A4 pagination and header/footer control inside the Route Handler. Recharts 3.11 is used for the client charts.

### File-contract note
- One additional Route Handler file was required under `src/app/(clinic)/c/[clinicSlug]/reports/download/route.ts` because Next.js only supports Route Handlers inside `app/`. It is isolated to the reports feature (no Phase 5 paths touched); all logic lives in `src/modules/reporting/`. The allowed patient profile, `/progress` and `/reports` pages were edited; no globals, layouts, other modules/tests or older migrations were changed.

### Tests added
- Unit `tests/unit/progress/measurement.test.ts` (8): BMI kg/m², lb/m conversion, display recompute, range rejection, unpaired/reversed BP, empty measurement, future date, schema coercion.
- Unit `tests/unit/reporting/schemas.test.ts` (3): default 30-day range, invalid/reversed ranges, half-open UTC interval.
- Integration `tests/integration/progress.test.ts` (9, real PostgreSQL): two visits kept as separate rows with correct BMI and first row unchanged; lb/m conversion; chronological chart series + clinic recent list; nonsense ranges rejected with no row written; owner/admin/doctor/nurse recording (including BP); nurse service edit/delete denied; raw UPDATE/DELETE rejected by the trigger; cross-clinic patient denied with security event; audit row contains field names but no clinical values.
- Integration `tests/integration/reports.test.ts` (9, real PostgreSQL + mocked `next/headers` cookie store): patient report data/PDF magic bytes/audit; activity report range count/PDF/audit; wrong-clinic 404 + security event; nurse export denied while measurement recording succeeds; route 200 `application/pdf` + `%PDF` for admin and doctor; wrong-clinic 404; unauthenticated 401; nurse hidden 404.

### Verification (actual command output)
- `npm test` → `Test Files 21 passed (21)`, `Tests 152 passed (152)`, duration 38.44s, exit 0.
- `npx tsc --noEmit` → `TSC_EXIT=0`.
- `npm run lint` → no errors or warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, `BUILD_EXIT=0`, 29/29 static pages generated. New routes present: `/c/[clinicSlug]/reports/download` (dynamic) plus the existing `/progress` and `/reports` pages. Route handlers cannot be combined with `cacheComponents` route-segment `runtime`, so the handler relies on the default Node.js runtime.

### Notes / limitations
- PDF text uses pdf-lib standard Helvetica fonts (WinAnsi); characters outside that encoding (e.g. some CJK names) are rendered as `?`. Embedding a Unicode TTF is a later enhancement.
- Logo support reads PNG/JPEG from `storage/` or `public/` by `clinics.logo_key`; clinic logo upload UI is still not built, so most clinics will render text-only headers.
- Activity report date ranges use UTC calendar days; per-clinic timezone display is applied to timestamps, not to range boundaries.
- The append-only trigger blocks all updates/deletes, including soft deletion. There is no UI or service to amend a historical measurement by design; correction is a new measurement row.
- Consultation history in reports is guarded by file existence and omitted on this branch. When Phase 5 lands and the module file exists, the report queries real clinic-scoped consultations directly.
- No browser/E2E click-through for charts or PDF download; server behaviour is covered by the production build and real-database integration tests.

---

## PHASE 10 — Patient accounts + portal + doctor daily-report hub (done 2026-12-04)

### Delivered
- Migration `20261205_phase10-patient-portal` (applied): new enum `PatientAccountStatus`, new `patient_login_accounts` (one per patient, unique `(clinic_id, phone_normalized)`, bcrypt password hash, failed-login counters/lock window) and `patient_sessions` (revocable server-side sessions). `progress_records.recorded_by_id` becomes nullable and gains `recorded_by_patient_account_id`; `MeasurementSource` gains `patient_self`; `audit_logs` gains `actor_patient_account_id`. A partial unique index enforces one non-deleted patient-self row per patient per stored day, and the Phase 6 append-only trigger is replaced so the only permitted mutation is a same-day patient-self refresh of the same patient/day/account; staff rows stay immutable and deletes stay blocked.
- **Credential-token decision:** `patient_update_tokens` already exists but models one-time scoped update links (hash, max uses, expiry), not passwords or long-lived sessions, so it was deliberately NOT reused. `patient_login_accounts` + `patient_sessions` model the new credential flow without overloading that token.
- **Session design decision:** patient sessions use their own `patient_sessions` table and `slimcare_patient_session` cookie rather than a discriminator on `user_sessions`. A patient token therefore cannot satisfy `findValidSession`/`requireTenant`, so the two halves cannot cross the `/c/**` boundary by construction. Cookie is HttpOnly, SameSite=Lax, Secure in production, with expiry and logout revocation. Patient login is DB rate-limited through the existing `login_attempts` ledger plus per-account failed counters/lock. Wrong phone/password returns the same generic credentials message as staff sign-in; ambiguous phone identities (same phone at two clinics) also fail generically instead of guessing a clinic.
- Public QR flow: after a submitted registration the confirmation screen renders a create-account step (phone used in the registration, password + confirmation). `createPatientAccount` only accepts a real SUBMITTED/non-draft submission whose linked patient phone matches the normalised phone entered; duplicates are refused (one account per patient, one per clinic+phone). Creation writes explicit DATA_PROCESSING consent and an audit row, then signs the patient into `/portal`.
- Portal module `src/modules/portal/` with pure `daily.ts` helpers (clinic date, day bounds, same-day merge plan, quiet-streak classification) and service functions that always take `clinicId` AND `patientId` from the validated patient session. No clinic list endpoint and no patient id input from the browser. A tampered patient id is denied by `assertPortalPatientScope`.
- Mobile-first `/portal` (own layout, design tokens): Today card with required kg weight plus optional waist/BP/note, one row per calendar day (same-day re-submit updates and audits the row), My progress (recharts weight/BMI + own history only), My clinic (clinic name, doctor, next follow-up), Profile (read-only latest submitted intake answers, own details, password change that revokes other patient sessions). `/portal/login` is separate from staff `/login`.
- Doctor hub: `/c/[clinicSlug]` is re-focused to three primary cards — Today reports (reported/active accounts), No update 3+ days, Weekly weight trend — plus a quiet-patient nudge list. Clinic operations (including pending intake submissions) are collapsed below. New `/c/[clinicSlug]/daily` server-rendered table per patient: code/name, last report, today weight, delta vs last week, source badge, status chip (reported today / quiet 3d / long gap 14d); row links to the patient Progress tab. Data loading is a fixed set of aggregate/grouped queries (account roster + grouped last report + short recent window), not N+1.
- Sidebar order now starts Overview, Daily reports, then the existing modules. Doctor remains the default persona; all clinic roles see the same hub.
- `scripts/seed-demo.ts` extended: patient accounts for Ahmad (`0123456701`) and Siti (`0123456702`), ten days of realistic downward PATIENT_SELF rows, and Rajesh's QR-created patient gets an account with one update 4 days ago so he appears in the quiet list. Demo password remains `Slimcare2026!`; the existing idempotent clinic guard is unchanged. Seed also picked up pre-existing type fixes (`jobTitle`, `isCurrent`).

### Tests added
- Unit `tests/unit/portal/daily.test.ts` (5): quiet-streak classification at today/1–2d/3d/13d/14d/never and the one-per-day merge plan (same UTC day updates; other day or absent creates).
- Integration `tests/integration/patient-portal.test.ts` (8, real PostgreSQL, synthetic clinics only): phone+password login and audit; wrong password returns the generic message; same-day double submit keeps exactly one PATIENT_SELF row, updates weight and writes an update audit; doctor hub counts (5 active accounts, 1 reported today, 4 quiet 3+, 3 long gaps) and per-row statuses; patient A cannot read patient B rows and a tampered patient id is rejected; patient token cannot become a staff session; public account creation from a submitted registration is audited and a duplicate is refused.

### Verification (actual command output)
- `npm test` → `Test Files 25 passed (25)`, `Tests 181 passed (181)`, duration 59.68s, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run build` → Next.js 16.5.0, compiled successfully, TypeScript finished, 32/32 static pages generated, exit 0. New routes present: `/portal`, `/portal/login`, `/c/[clinicSlug]/daily`.
- `npx prisma migrate status` → `9 migrations found`, `Database schema is up to date!`.
- `npm run lint` → exit 0 after removing unused imports (no errors/warnings in the final run).
- `npx tsx scripts/seed-demo.ts` → `Demo clinics already exist - seed aborted.` (guard unchanged; the extended seed is typechecked by `tsc` but was not re-run against the existing demo dataset).

### Notes / limitations
- The same phone registered at two clinics is intentionally ambiguous for phone-only login and fails generically; a clinic selector/account switcher is a later enhancement. Account creation remains per clinic+phone.
- Patient self rows use the new `patient_self` enum value. Staff/doctor rows keep the pre-existing `staff_measured` value (the schema already had a source column; adding a second staff value would have required rewriting existing rows and tests). The doctor hub/portal label it simply "Staff". Patient self rows coexist with staff rows on the same calendar day; the hub prefers the PATIENT_SELF row for "today" while staff measurements remain in history. Same-day merging only applies to PATIENT_SELF rows.
- The portal shows the latest submitted intake answers read-only; there is no patient-initiated profile correction or appointment booking yet.
- "Weekly weight trend" on the overview is the average per-patient delta between today and the latest weight on/before seven days ago where a baseline exists; patients without a baseline are excluded from the average.
- No browser click-through/E2E was added; server behaviour is covered by real-database integration tests and page availability by the production build.

---

## PHASE 10b — Patient motivation UX + performance pass (done 2026-12-04)

### Delivered (PART A — motivation layer)
- Migration `20261206_phase10b-motivation` (applied): `patient_login_accounts.goal_weight_kg DECIMAL(5,2) NULL`. The intake form only stores free-text `goals`, so a numeric target belongs to the portal account, not the clinical record.
- New pure helper module `src/modules/portal/motivation.ts` (unit-tested, no DB):
  - `computeStreakDays` — distinct consecutive reported days; a run ending yesterday stays alive until today ends; a missed whole day resets it; duplicates count once.
  - `computeWeeklyDelta` — latest weight in the last 7 days minus latest weight in the 7 days before; null unless both sides exist.
  - `computeGoalProgress` — journey percent clamped 0–100, `X kg to go`, reached flag.
  - `computeMilestones` — first report, -2 kg, -5 kg, -10 kg, 7-day streak, 30-day streak; each badge carries an honest remaining target; `buildMotivation` combines them.
- Portal Today: flame streak card, goal journey bar (start → now → goal, “X kg to go”), this-week vs last-week card with arrow, milestone medal grid with next target, and the existing daily form.
- Portal Profile: `PatientGoalForm` sets/updates/clears the goal through `setPatientGoal` + `patientGoalSchema`; the action is audited with field name and set/cleared state only (no value copied into the audit log).
- Portal My progress: chart upgraded to a smooth teal area with gradient, per-point dots, month-grouped x-axis ticks (full date in tooltip), milestone markers at -2/-5/-10 kg, and a CSS-only empty-state illustration with motivating copy. Milestones are computed from recorded weights only.
- Celebration: `PatientDailyUpdateForm` compares the submitted value with the latest earlier weight. Only a lower value renders an 18-piece CSS confetti burst (~1s, keyframes) plus a “Down X kg from last time” line; gains/equal show “Logged. Every week counts.” `prefers-reduced-motion: reduce` hides the animation entirely. No confetti library or new dependency.
- Doctor encouragement echo: `getPortalClinicInfo` now also reads the latest FINALISED/AMENDED consultation `followUpRecommendation` (existing field only, no messaging system). Today and My clinic render a “From your doctor” quote with doctor name/date and a “contact the clinic for new symptoms” safety line. No diagnosis copy was added.
- Demo seed: Ahmad/Siti portal accounts now receive demo goal weights (88 kg / 72 kg) when the seed is run from scratch.

### Delivered (PART B — performance)
- `scripts/perf-check.mjs`: production-only fetch harness, 3 runs per route, creates short-lived staff/patient sessions directly in PostgreSQL (no token output), warms each route once, prints TTFB samples/median/p-max plus full-body max.
- `loadTenantContext` is wrapped in React `cache()` so the clinic layout and page share one session + clinic + membership + permission resolution per request. This is per-request only; authorization is still re-evaluated on every navigation, so session revocation, membership suspension, role changes and permission edits take effect immediately. It is deliberately NOT `unstable_cache`, which would risk cross-request authz reuse.
- Portal loading is tab-scoped and de-duplicated: the progress rows are fetched once and the dashboard/journey/streak/weekly cards are derived from that same list. Today no longer loads the intake-answer join; My progress no longer loads clinic/appointment/doctor lookups. My progress is now a single progress query.
- Daily hub remains a fixed 3-query aggregate (roster, grouped max report, recent window). An integration test wraps the Prisma delegate and asserts exactly 3 queries regardless of patient count.
- Added `loading.tsx` skeletons for `/portal` and `/c/[clinicSlug]/daily` so navigation paints structure immediately while the streamed data resolves.
- No N+1 was found in the patients directory (one paginated query with a `take: 1` consultation include) or the overview (parallel counts, not per-row queries). No new runtime dependency was needed.

### Performance (real `next start` on port 3100, same machine)
Baseline was taken before code changes; “after” is the warm second run after the final build. Full body max is the number closest to perceived page completion; TTFB is dominated by the partial-prerender shell.

| Route | Baseline TTFB p-max | After TTFB p-max | Baseline body max | After body max |
|---|---:|---:|---:|---:|
| `/login` | 7 ms | 7 ms | 36 ms | 31 ms |
| `/c/halo-wellness` | 6 ms | 5 ms | 68 ms | 56 ms |
| `/c/halo-wellness/daily` | 6 ms | 6 ms | 54 ms | 44 ms |
| `/c/halo-wellness/patients` | 5 ms | 5 ms | 50 ms | 46 ms |
| `/portal` | 6 ms | 4 ms | 55 ms | 46 ms |
| `/portal/login` | 5 ms | 4 ms | 31 ms | 16 ms |

All measured routes are below the 400 ms p-max target. Perf script: `node scripts/perf-check.mjs` against `npm run start -- -p 3100`.

### Tests added
- Unit `tests/unit/portal/motivation.test.ts` (19): streak consecutive/gap/yesterday-only/duplicates, weekly delta boundaries/no-data/one-side/old rows, goal percent 0/50/100 clamps/no-goal/non-loss goal, milestone exact thresholds and remaining copy, combined motivation, day arithmetic.
- Integration `tests/integration/patient-portal.test.ts` extended (now 10): goal set/audit/clear (audit does not contain the value), plus the daily-hub ≤3-query budget assertion using a real-query-counting Prisma proxy.

### Verification (actual command output)
- `npm test` → `Test Files 26 passed (26)`, `Tests 202 passed (202)`, exit 0.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no errors/warnings, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully, `BUILD_EXIT=0`, all routes generated.
- `npx prisma migrate deploy` → 10 migrations found, `20261206_phase10b-motivation` applied, schema up to date.
- `node scripts/perf-check.mjs` (twice) → all routes <400 ms p-max, table above.

### Notes / limitations
- Weekly delta is latest-this-week minus latest-last-week, not an average; with sparse rows it intentionally stays null rather than guessing.
- The streak is based on calendar days with any recorded progress row, including clinic entries, because those are the patient's own record days.
- Goal weight is a patient-owned tracking preference and is labelled as not medical advice. No clinical target, diagnosis or alert is generated from it.
- The “From your doctor” card is a read-only echo of the latest consultation follow-up text; there is still no patient↔clinic messaging system.
- Charts remain client-side Recharts (already a dependency). The new gradient/markers/empty state use existing Recharts and CSS only.
- The perf numbers are local, small-dataset measurements; they prove the harness and the fixed query budgets, not production latency under WAN/database load.

## PHASE 10C — General Activity Library + patient-scope theme (branch `feat/activity-library`, 2026-12-04)

### Delivered
- **Patient-scope token layer** (merged to `main`, commit `6215707`): `.portal-theme` in
  `src/app/globals.css` remaps the Tailwind `--color-*` scale (rose/blush brand, warm
  neutrals, sage positives) inside the patient layout only; clinic (teal) and platform
  surfaces are untouched because they never match the ancestor. Adds serif display
  headings, pill CTAs, hairline cards, CSS-only sprig/petal motifs and a
  progress-reactive `data-mood` (`bloom` / `steady` / `quiet`) derived from recorded
  streak, weekly delta and quiet status — no invented values. All motion is CSS and
  respects `prefers-reduced-motion`.
- **Activity catalogue** (`src/modules/activities/catalog.ts`): 45 curated, low-impact,
  beginner-friendly activities across five categories (walking, stretching, low-impact,
  mobility, everyday movement). Original copy: every entry has a summary, 3+ steps,
  equipment list and a safety note; no calorie, diagnosis, treatment or guarantee claims
  (asserted in a unit test). The catalogue lives in code and is versioned with the app.
- **Data model** (`20261207_activity-library`): one table `patient_activities`
  (`clinic_id`, `patient_id`, `activity_key`, snapshot `activity_name` / `category` /
  `difficulty` / `duration_minutes`, `activity_date` = UTC midnight of the clinic day,
  `status` PLANNED/COMPLETED/SKIPPED, `completed_at`, timestamps). `UNIQUE
  (clinic_id, patient_id, activity_key, activity_date)` prevents duplicate rows per day;
  composite FK `(patient_id, clinic_id) → patients(id, clinic_id)` prevents cross-tenant
  pairing at the database level. No existing table was altered or dropped.
- **Service + actions** (`src/modules/activities/service.ts`, `actions.ts`): every read
  and write takes `PortalContext` (session-derived clinic/patient ids). Add is
  idempotent, never un-completes a completed activity, revives a skipped one; status
  changes are audited (`activity.plan.added` / `activity.plan.readded` /
  `activity.status.changed`) with the key and state only — no health values.
- **UI**: `/portal/activities` (search, category + effort filters, original inline SVG
  illustration per category, add-to-today) and `/portal/activities/[key]` (steps,
  equipment, safety, mark done / undo). Today tab gains a "Today's movement" card with
  completion bar, done/skip/undo controls, weekly count and zero-guilt copy. All controls
  are plain forms + server actions (no client JS bundle added).

### Tests added
- Unit `tests/unit/activities/catalogue.test.ts` (13): ≥40 activities, unique keys,
  allowed categories, complete fields, banned health-claim words, browse/search/filter,
  unknown-key handling.
- Unit `tests/unit/activities/progress.test.ts` (10): trailing-day windows across month
  boundaries, daily counts, percentage clamping, skipped-rows-ignored rule, weekly/
  monthly windows, 14-day series.
- Integration `tests/integration/activities.test.ts` (15): empty start, add + snapshot,
  idempotent re-add, unknown key, completion and percentage, undo correction with audit,
  skipped revival, no-un-complete-on-readd, complete-from-library, history window, stored
  day alignment, cross-clinic invisibility, per-session scoping for the same key,
  database unique enforcement, cross-tenant pair rejection.

### Verification (actual command output)
- `npm test` → `Test Files 29 passed (29)`, `Tests 240 passed (240)`.
- `npx tsc --noEmit` → no output, exit 0.
- `npm run lint` → no output, exit 0.
- `npm run build` → Next.js 16.5.0 compiled successfully; `/portal/activities` and
  `/portal/activities/[key]` present in the route manifest.
- `npx prisma validate` → valid; `npx prisma migrate deploy` → 11 migrations,
  `20261207_activity-library` applied; `npx prisma migrate status` → up to date.
- Headless Chromium (Playwright-core, local production build, real patient session),
  6 viewports (360/375/390/430/768/1280) × 6 patient routes: every page 200, zero
  horizontal overflow, zero console errors, no control under 44px tap height.
- Contrast probe over 445 text nodes on Today / library / detail: 0 WCAG AA failures.

### Notes / limitations
- Not deployed: the live demo still runs the previous build. The branch is for the
  owner's phone review before merge (queue rule).
- Activity tracking is self-reported and labelled as such; no calorie or outcome claims.
- No doctor-assigned plans and no reminders/notifications for activities in this phase.
- The catalogue is code, not a table: changing copy ships with a deploy, and existing
  patient rows keep their snapshot.
- `20261205_phase10-patient-portal` had a stale checksum in `_prisma_migrations`
  (file edited after it was applied, schema identical). The checksum row was updated to
  match the committed file so `migrate dev` stops reporting drift; the diff between the
  live schema and the committed schema was empty apart from the new activity table.

## PHASE 10D — Patient IA (Today / Progress / Plan / Profile) + appointments + in-app notifications (branch `feature/slimcare-patient-wellness`, 2026-12-04)

### What shipped
- **Navigation rebuilt** around the four patient destinations from the brief: Today,
  My Progress, My Plan, Profile. Bottom navigation on mobile (44px targets), pill nav
  from `sm` up. Legacy `/portal?tab=progress|clinic|profile` links redirect to the new
  routes so old bookmarks keep working.
- **Today** rebuilt as a decision screen: time-aware greeting in clinic timezone,
  weight hero with goal ring (`% of goal`, honest empty state), weekly-average and
  streak cards, check-in form, today's activities, next appointment, milestones,
  doctor note, recent updates.
- **My Progress** is its own route: real `progress_records` only, chart + full history.
- **My Plan** is the appointment calendar: month grid in clinic timezone, day details,
  upcoming/past lists, appointment detail page. Follow-up *recommendations* stay
  labelled as recommendations, never as bookings.
- **Profile** now owns My Clinic: details, goal, clinic + doctor, timezone, the
  recommendation note, registration answers (read-only), password form.
- **Appointments module** (`src/modules/appointments`): staff create/reschedule/cancel
  with permission checks, tenant-scoped reads, audit rows, UTC storage + wall-clock
  conversion (`Asia/Kuala_Lumpur` default, DST-safe helper).
- **In-app notifications** (`src/modules/notifications`): created on booking, move and
  cancellation; unread counter on Today; inbox at `/portal/notifications` with
  read tracking. No WhatsApp/SMS/email, per the owner's decision.
- **Reminder jobs** (`src/modules/jobs`): `appointment.reminder` scheduled 24h ahead,
  dedupe key per appointment + start instant, idempotent claim/complete, executed by
  `POST /api/internal/jobs/run` (bearer `INTERNAL_JOB_SECRET`) or
  `npx tsx scripts/run-jobs.ts` locally.
- **Clinic appointments page** replaces the PhasePage placeholder: 90-day list,
  booking form, move/cancel controls.
- Migration `20261208_appointments-notifications`: notification inbox index only
  (existing `notifications` and `jobs` tables were reused, no new tables).

### Verification (local)
- `npx vitest run`: **255 passed / 31 files**.
- `tsc --noEmit`, `eslint`, `next build`: clean.
- Browser sweep (Playwright, real patient session): `/portal`, `/portal/progress`,
  `/portal/plan`, `/portal/notifications`, `/portal/profile`, `/portal/activities`
  return 200 at 360/375/390/430/768/1280 with zero horizontal overflow and no console
  errors. All interactive controls measure ≥44px tall; calendar day cells are 43–52px
  wide by ≥44px tall (7-column mobile grid).

### Notes / limitations
- Reminders need the host to call the job endpoint on a schedule; the deployment
  checklist documents the cron entry. Until that exists, no reminder fires (the code
  never pretends it did).
- Not deployed yet. Branch only.

## PHASE 10E — My Plan tabs, simplified registration, Google sign-in (branch `feature/slimcare-patient-wellness`, 2026-12-05)

### What shipped
- **Activity library moved inside My Plan**: `/portal/plan` (Appointments) and
  `/portal/plan/activities` (library + detail) share one segmented control, so the
  four-destination IA now matches the brief exactly. Old `/portal/activities` URLs
  redirect, so bookmarks and notifications keep working.
- **Public registration simplified** to full name, IC, phone and a required privacy
  consent (`/register/<token>`). It creates or matches the patient record, records
  consent, consumes one use of the token and hands the browser a 30-minute encrypted
  claim that Google sign-in converts into a real account. Clinical intake is untouched
  and still reachable for staff workflows at `?form=clinical`.
- **Malaysian IC validation** (`modules/patients/ic.ts`): shape + real calendar date,
  normalisation, formatting and masking; never logged, never in URLs.
- **Google-only patient sign-in** (OIDC authorization code + PKCE, `jose`):
  `/portal/auth/google/start` and `/portal/auth/google/callback`, encrypted state/nonce/
  verifier cookie, JWKS verification with issuer/audience/expiry/nonce checks, verified
  email required, identity keyed on `sub`, one identity per patient per clinic, cross-
  clinic sign-in impossible. Legacy patients link from Profile (`?mode=link`).
- Migration `20261209_patient-identities` (`patient_identities` + provider enum).
- `docs/SECURITY.md` (new), `docs/DEPLOYMENT.md` (cron + preview rules), rewritten
  README, `npm run e2e` browser smoke.

### Verification
- `npx vitest run`: see the final gate run below — unit tests cover IC validation, PKCE,
  authorization URL, ID-token verification (wrong nonce / audience / issuer / expiry /
  unverified email / foreign key), code exchange, sealed state cookies, and Google
  account linking against the real database (cross-clinic, duplicate, suspended).
- `npm run e2e`: 22 checks — staff, platform admin and patient sign-in, all six portal
  routes at 390px, 360px overflow check, calendar grid, plan tabs, library, zero console
  errors.
- `tsc --noEmit`, `eslint`, `next build`: clean.

### Blocked / external
- **Real Google login cannot be verified here**: no `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET` in this environment. The code path is tested against a locally
  generated key set; the owner must create an OAuth client with redirect URI
  `<APP_BASE_URL>/portal/auth/google/callback` before this is called production-ready.
- Clinic-issued single-use linking codes (second migration option) are not built; the
  in-session link flow is.


## PHASE 10F — Journal interface live + QA fixes (2026-12-05)

Independent QA (two agents: live read-only, preview authenticated) found four defects, all fixed and re-verified:

- Sign-in HTML was postponed by the journal layout, so `/portal/login` was blank without
  JavaScript. The authenticated shell now lives in the `portal/(journal)` route group and
  the portal layout is session-free. Measured: full form text + phone input present with JS off.
- Login card had no width cap (710 px input at 768, 1382 px at 1440). Now capped at 448 px.
- Staff sign-in button was 3.74:1 (brand-600 on white). Now brand-700 (#0f766e) = 4.9:1.
- Keyboard focus was a 1 px border change. Global `:focus-visible` outline added.
- Activity library list was one column at every width; now `sm:grid-cols-2 xl:grid-cols-3`.

Waist persistence was re-tested end to end on the preview build: `77.5 kg / 94 cm / patient_self`
written and read back, so the earlier "unconfirmed" note was a test artefact.

## OPS — domain migration to slimcare.my (2026-12-05)

The product moved off `slimcare.artimisz.my`; SlimCare is a separate company from Artimisz,
so no link between the two domains remains.

- `slimcare.my` (apex) serves the app: staff `/login`, patient `/portal`, clinic `/c/<slug>`.
- `www.slimcare.my` 301 → apex; `admin.slimcare.my` serves the same app (`/platform`) from its
  own vhost so it can be IP-restricted later.
- `slimcare.artimisz.my` retired: HTTP 410, HTTPS handshake rejected, old LE cert deleted.
- One LE certificate covers apex + www + admin (expires 2027-03-05, certbot webroot renewal).
- `/etc/slimcare/slimcare.env`: `APP_URL` and `APP_BASE_URL` both `https://slimcare.my`.
  Verified live: `/`, `/login`, `/portal/login`, `/platform/login`, `/manifest.webmanifest`,
  `/sw.js`, `/offline` all 200; `www` returns 301 with the correct `Location`; HSTS present.
- Session cookies are host-only, so every existing session ended at the switch — expected, no
  accounts exist outside demo data yet.
- Google OAuth has NOT been registered yet; register redirect URIs for `slimcare.my` only.

## DESIGN — one rose palette for every surface (2026-12-05)

Owner decision: staff clinic, platform admin, auth and public screens adopt the patient
portal's soft rose/blush theme; no teal or green remains.

- `src/app/globals.css` `@theme`: rose `brand-*` scale (#fdf1ec … #33131e), warm `slate-*`
  neutrals, sage `emerald-*` for positive states, canvas #fdf7f2, ink #33222a. The `.portal-theme`
  block re-declares the same values, so the patient surface renders identically.
- Hardcoded teal removed from the staff progress charts and the PDF report default brand colour.
- Brand mark is one five-petal bloom (`src/components/brand/bloom.tsx`) drawn to match the app
  icon; `BrandMark` and the patient journal rail both use it.
- Measured contrast (already validated by the portal): ink 14.1:1, body 5.5:1, white on
  brand-700 #8c3248 7.4:1.

## PHASE 10G — Google sign-in for accounts registered before Google (2026-12-05)

The two live patients had no `patient_identities` row, so "Continue with Google" answered
`account_not_found` — by design, because `mode: "signin"` never created a link.

- `signInWithGoogle` now accepts a first sign-in when Google returns a **verified** email that
  matches exactly ONE live patient record (`deletedAt`/`archivedAt` null, clinic ACTIVE) which
  already owns a **portal account**; it creates the identity, audits
  `patient.google_linked` with `changes {mode:"signin", match:"verified_email"}` and issues a
  normal clinic-scoped session.
- Refusals keep their own codes: `email_conflict` (same email on 2+ records, message names the
  clinics), `unverified_email`, `account_not_found`, `account_suspended`.
- Integration tests: `tests/integration/google-link.test.ts` now 13 checks (5 new).
- Verified locally: tsc, eslint, next build, 13/13. Deployed (`build_id -sqzkNTtP1xoPTIhdixTy`),
  live `/portal/login` 200.

Open design question (owner): whether one email may hold accounts at two clinics. Current
schema allows it (`patient_identities` unique on provider+subject+clinicId, sessions scoped by
clinic); today a second match produces `email_conflict`.

## PHASE 10G.1 — clinic chooser + registration notice (2026-12-05)

Rule (owner decision): one email = one patient record **per clinic**. The same Google
account may hold records at several clinics, each with its own record and session. No clinic
can veto another clinic's registration.

- `signInWithGoogle` now separates two cases it used to lump together: the same email on two
  records **inside one clinic** (`email_conflict`, a data-entry error the clinic must fix) and
  the same email at **different clinics** (`clinic_choice_required`, with the clinic list).
- `/portal/choose-clinic` (sealed 10-minute token) serves both `choose` (pick a clinic to open)
  and `registered_elsewhere` (a new registration whose Google email already exists elsewhere:
  "Open my journal at X" or "Continue registering here"). Clinic names only — no patient data.
- `/portal/auth/google/start` accepts `?clinic=<id>` (ACTIVE clinics only) and
  `?accept_existing=1`; both travel in the sealed OAuth state.
- Tests: unit `portal-oauth` 3 new (round-trip, registration shape, tampered token), integration
  `google-link` 14 (chooser instead of error, scoped retry links the chosen clinic, same-clinic
  duplicate refused). tsc, eslint, next build clean.
- Live: build `haWa2xeDeWQ31wwQmCdiy`; `/portal/choose-clinic` 200 with and without a token.
  Measured 0 horizontal overflow at 360/390/430 with Playwright.

## PHASE 11 — repair pass after the first real patient attempt (2026-12-06)

Four read-only audits ran over auth, registration, staff/platform and ops. What they found
and what changed:

1. **QR registration was broken for every patient.** `initialIdentityFormState` was exported
   from a `"use server"` module, so Next shipped it as a server reference and the form read
   `state.fieldErrors` off an async proxy → `TypeError ... 'fullName'`, 75 hits/24h, a bare
   error page after the QR scan. State moved to `src/modules/intake/identity-form-state.ts`.
2. **Google sign-in could only ever work for records that already had an email.** QR
   registration wrote `email: null` and `randomBytes(32)` as the password, so neither Google
   nor phone+password could find the account. The identity form now takes an optional email,
   and a verified Google address is written onto the record on first claim when it is empty.
3. **Every OAuth failure looked identical.** `/portal/login` discarded the error code and
   printed "Sign-in failed" for all of them. The page now renders the per-code copy.
4. **No password recovery existed.** Added change-password (`/account/security`, revokes other
   sessions) and owner-side temporary password reset in Staff; `forgot-password` no longer
   claims mail was sent when `EMAIL_DRIVER=console`.
5. **No error boundary anywhere** — any thrown service error replaced the app with Next's white
   page. Added branded `error.tsx` and `not-found.tsx`.
6. **`nginx -t` was failing**: the leftover preview vhost pointed at the deleted
   `slimcare.artimisz.my` certificate, so any reload/restart would have been refused (or taken
   the other sites down on restart). Preview vhost and unit removed; RAM freed (~610 MB
   available, was ~309 MB).
7. **Reminder/job runner was dead**: no `INTERNAL_JOB_SECRET`, no cron. Secret added, cron every
   5 minutes via `/opt/slimcare/run-jobs.sh`, verified 200.
8. **Backups** now verify with `gzip -t` and include `/etc/slimcare` + `LOCAL_STORAGE_DIR`.

Still open (deliberate): 50-row cap in the booking patient picker, `admin.slimcare.my` has no IP
allowlist, single-copy backups on the same disk, no CSP, Google consent screen publishing state.
