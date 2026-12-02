# SlimCare Roadmap

**Purpose:** execution plan for Phases 0–9 of `REQUIREMENTS.md` §12, with acceptance evidence from §14/§15/§18.
**Rule:** a milestone is complete only when its acceptance checks have actually run and the result is recorded in `PROJECT_STATUS.md`. Documentation alone does not close a phase.
**Current position:** Phase 0 inspection done; database provisioning and every application milestone are pending. See `PROJECT_STATUS.md`.

## 1. Milestone overview

| ID | Phase | Outcome | Depends on | Status |
|---|---|---|---|---|
| M0 | 0 | Environment inspected, scaffold runs, DB reachable | — | inspection done; DB pending |
| M1 | 1 | Technical foundation: schema, auth, tenancy, design system, tests | M0 | pending |
| M2 | 2 | Clinic workspace, staff, roles, settings | M1 | pending |
| M3 | 3 | Patient intake: QR, builder, versioning, submissions, duplicates | M2 | pending |
| M4 | 4 | Patient directory, profiles, medical history, documents | M3 | pending |
| M5 | 5 | Doctor workspace and auditable consultations | M4 | pending |
| M6 | 6 | Progress tracking, follow-ups, PDF reports | M5 | pending |
| M7 | 7 | Platform admin, plans, subscriptions, usage limits | M2, M4 | pending |
| M8 | 8 | Security/QA hardening and full regression | M3–M7 | pending |
| M9 | 9 | Delivery docs, clean-install proof, final report | M8 | pending |

Sequencing: M0 → M1 → M2 → M3 is the critical path. M7 may start after M2/M4 where convenient but must not displace M3. M8 starts only when the end-to-end intake → consultation → report path works.

## 2. Milestone detail

### M0 — Environment inspection (Phase 0)

**Deliverables:** verified tool versions; project scaffold (Next.js 16, TS strict, Tailwind 4, `src/`, `@/*`); `REQUIREMENTS.md`, `.env.example`, `opencode.jsonc`, `PROJECT_STATUS.md`; PostgreSQL 17 service installed; `slimcare` database created; `DATABASE_URL` set in untracked `.env`.

**Acceptance evidence:** `node -v`, `npm -v`, `git --version` and PostgreSQL service status captured; `npm run dev` serves the scaffold; `npm run build` succeeds; a DB connection check (`SELECT 1`) succeeds using `DATABASE_URL`; no secrets committed.

**Gate:** database reachable and the app builds before M1 starts.

### M1 — Technical foundation (Phase 1)

**Deliverables:**
- Prisma schema for platform, users/memberships/roles/permissions/sessions, clinics/settings/branches, audit/access/security events; initial migration and synthetic seed.
- Env validation, typed config, error envelope, structured logging with redaction, request IDs.
- Session auth: login, logout, password hashing, reset tokens, activation/suspension, session expiry, TOTP MFA enrolment/verification, login throttling.
- `TenantContext` resolution, permission guards, composite-FK tenancy rules, 404-for-cross-tenant policy.
- Design tokens and shadcn/ui base components, app shells for clinic/platform/auth/marketing, loading/empty/error states.
- Vitest + Playwright setup, test factories for two clinics, README with local setup.

**Acceptance evidence:** empty DB migrates and seeds reproducibly; login/logout/reset work with real HTTP tests; unauthenticated and expired sessions are rejected; a service-level test proves Clinic A cannot read Clinic B data; build, lint, typecheck and unit tests pass; a smoke Playwright test runs.

**Gate:** no raw Prisma outside approved layers; tenant guard tests green.

### M2 — Core clinic system (Phase 2)

**Deliverables:** clinic onboarding (clinic + owner + defaults in one transaction); owner login; clinic profile/branding/timezone/branch records; staff invite, activate, suspend, remove; role assignment and permission grants; clinic settings; clinic dashboard navigation and overview cards backed by real queries; per-clinic registration token/QR generation.

**Acceptance evidence — Scenario A:**
1. New clinic registers and a workspace is created.
2. Owner logs in and edits clinic information.
3. Owner adds staff; each receives the intended role/permissions.
4. Clinic-specific registration QR resolves to its registration URL.
5. Two-clinic test proves staff, settings and tokens are isolated; a crafted URL to the other clinic returns 404/403 and writes a security event.

**Gate:** Scenario A passes end-to-end; tenant separation is tested before intake work begins.

### M3 — Patient intake (Phase 3, highest priority)

**Deliverables:** form builder (text, long text, number, date, dropdown, single/multi select, yes/no, checkbox, file, sections, descriptions, required/optional, basic conditional visibility); reorder, duplicate, preview, publish, retire; immutable versions; mobile-first multi-step `/register/[token]`; server validation, progress preservation, field-level errors; versioned privacy notice and consent; submission transaction; duplicate candidates and staff review; submission statuses `draft/submitted/under_review/reviewed/needs_info`; submission inbox; notification job.

**Acceptance evidence — Scenarios B and E:**
- QR opens branded registration, patient submits, record is created or flagged for duplicate review, clinic sees the submission, and no staff re-entry is needed.
- Invalid input preserves entered data and shows field-level errors; expired/reused/revoked tokens and cross-clinic tokens are rejected.
- Form v1 submission remains unchanged after v2 is published and submitted; answers render with v1 labels.
- Unknown fields and client-side bypass attempts are rejected server-side.
- Drafts expire; publish requires an authorised user; publish audit and checksum are recorded.

**Gate:** Scenarios B and E pass with automated integration/e2e tests; this gate blocks M4.

### M4 — Patient management (Phase 4)

**Deliverables:** patient directory with server-side search/filter/sort/pagination; per-clinic patient code allocation; profile tabs (overview, personal, medical history, questionnaires, consultations, progress, documents, activity); history/allergy/medication records; consent history; document upload/download with MIME/size limits, private storage, scan hook and audit; duplicate review/link workflow; edit history and soft-delete policy.

**Acceptance evidence:** searches never cross clinics; patient code is unique per clinic under concurrency; profile shows pinned form versions; upload rejects disallowed types; downloading another clinic's document or guessing a storage key fails and is audited; duplicate linking never auto-merges weak matches; list/empty/loading/error states work.

**Gate:** document access tests and directory isolation tests green.

### M5 — Doctor workspace (Phase 5)

**Deliverables:** doctor dashboard; patient review with demographics, history, allergies, medications, questionnaire answers and measurement history; consultation create/save with notes, observations, assessment, plan, follow-up recommendation; amendment history rather than overwrite; patient assignment/access rules; consultation audit trail.

**Acceptance evidence — Scenario C:**
1. Doctor logs in, finds a patient, reviews submitted information.
2. Doctor records and saves a consultation.
3. Consultation appears in patient history, bound to the correct patient, clinic and doctor.
4. Editing creates a visible revision with actor/time; nursing role cannot create or amend consultations; cross-clinic consultation IDs return 404.
5. Historical consultations remain readable.

**Gate:** Scenario C passes; clinical writes produce audit rows.

### M6 — Monitoring and reporting (Phase 6)

**Deliverables:** progress records (weight, height, BMI, waist, blood pressure, clinic-configured measurements); append-only measurement history; unit validation and BMI = kg/m²; Recharts progress views with non-diagnostic labels; follow-up/appointment records and statuses; minimal-content reminders through the email/job abstraction; server-side PDF reports (patient information, consultation history, measurement/progress, clinic activity) with logo, clinic details, patient ID and generation date; export permissions and audit.

**Acceptance evidence — Scenario F:**
1. Doctor records weight, then a later measurement.
2. Both remain available; the chart shows both points.
3. BMI matches the formula and invalid units are rejected.
4. PDF contains required branding/date/patient identification, is access-controlled, and generation is audited.
5. Reminder content contains no clinical detail and links to a tokenised/authenticated destination.

**Gate:** Scenario F passes; no report uses diagnostic wording.

### M7 — SaaS management (Phase 7)

**Deliverables:** platform admin console (clinics list/create/suspend/reactivate, usage, system health, platform audit); plan CRUD (Starter/Professional/Enterprise as configurable records); subscription lifecycle (trial, renewal date, upgrade/downgrade/cancel/suspend/reactivate); billing history; provider abstraction with manual/sandbox activation and clearly labelled non-payment states; server-enforced staff/usage limits; suspension behaviour (access blocked, data retained).

**Acceptance evidence — Scenario G:**
1. Super admin creates a plan.
2. Clinic selects a plan and status is recorded.
3. Usage limits are enforced on the server at the write path.
4. Authorised admin changes subscription status; history reflects it.
5. No payment is shown as captured without a real provider result.
6. Super admin cannot open patient/clinical records; suspended clinic staff are denied; reactivation restores access.

**Gate:** Scenario G passes; platform/tenant boundary tests green.

### M8 — Security and quality assurance (Phase 8)

**Deliverables:** full §15 test matrix; tenant-isolation suite for every module (read, write, file, job, PDF, API); auth/session/CSRF/rate-limit tests; permission matrix tests per role; form submission and versioning regression; DB integrity and constraint tests; XSS/injection/upload tests; responsive UI and accessibility checks; dependency audit; security notes; fixes for all critical/high findings.

**Acceptance evidence — Scenario D:**
1. Clinic A logs in and attempts a Clinic B patient ID/URL/API call.
2. Server rejects it, no data leaks in errors or responses.
3. Clinic A cannot fetch Clinic B documents, reports or job outputs.
4. Security events/audit rows are written.
5. Cross-clinic attempts across all modules fail in automated tests.
6. No critical/high findings remain open; test commands and results are recorded.

**Gate:** Scenario D automated and passing; critical/high fixes verified by re-run.

### M9 — Final delivery (Phase 9)

**Deliverables:** README (setup, scripts, architecture summary); `docs/ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `API.md`, `DEPLOYMENT.md`, `ROADMAP.md`; environment guide; local development and test instructions; deployment runbook (hosting, backups, migrations, secrets, data residency, subprocessors); known limitations; final implementation report; updated `PROJECT_STATUS.md`.

**Acceptance evidence — §18 Definition of Done:**
- Fresh clone installs, migrates, seeds and starts using documented steps.
- Login, multi-clinic registration, isolation, staff permissions, QR intake, submissions, patient management, consultations, historical records, progress, PDFs, subscriptions and audit all work.
- Scenarios A–G pass in the final regression run; responsive UI verified.
- Critical/high security findings closed; no fabricated payment/test results; synthetic data only.
- Remaining limitations and production prerequisites are stated explicitly.

**Gate:** final report published with real command output; no unresolved critical/high defect.

## 3. Acceptance traceability

| Requirement scenario | Primary milestone | Supporting tests |
|---|---|---|
| A — Clinic onboarding | M2 | e2e onboarding, role checks, token isolation |
| B — Patient registration | M3 | e2e QR intake, validation, duplicate review, consent |
| C — Doctor consultation | M5 | e2e consultation, amendment history, clinic/doctor binding |
| D — Tenant isolation | M2 + M8 | cross-clinic integration suite for every module |
| E — Form versioning | M3 | publish/edit/submit regression, immutable-version DB tests |
| F — Patient progress | M6 | measurement history, BMI unit tests, chart/PDF checks |
| G — Subscription | M7 | plan/status/limit tests with sandbox activation |

## 4. Tests required per milestone

| Level | Tool | Minimum |
|---|---|---|
| Unit | Vitest | Validation, permissions, BMI, token hashing, normalisation |
| Integration | Vitest + test DB | Services, tenant guards, transactions, constraints, jobs |
| E2E | Playwright | Login, onboarding, QR intake, consultation, progress, PDF, subscription |
| Security | Vitest/Playwright | Cross-tenant access, document keys, session expiry, CSRF, injection, upload |
| Manual/visual | Browser | Mobile intake, responsive dashboard, empty/loading/error states |

Fixtures must include two clinics, one owner and admin per clinic, at least one doctor and patient per clinic, and published form versions. All data synthetic.

## 5. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| PostgreSQL not yet provisioned | Blocks M1 | Complete M0 DB setup first; verify with `SELECT 1` |
| Auth/PDF/payment library choices drift | Rework | Decide in the owning milestone, isolate behind interfaces, document the choice |
| No SMTP/S3/payment credentials | Integrations unproven | Console/local/sandbox drivers; label as unverified; add config docs |
| Scope pressure skips versioning/tenancy | Data integrity failure | M2/M3 gates are hard blockers; no phase bypass |
| Next.js 16 API differences | Broken patterns | Follow installed `node_modules/next/dist/docs`; `proxy.ts`, async request APIs |
| RLS left until late | Weaker defense-in-depth | Schema stays RLS-ready; schedule after M8 only if it does not delay delivery |
| Branch/multi-location complexity | Over-engineering | Model `clinic_branches` now; advanced branch permissions post-MVP |

## 6. Explicitly out of scope for the MVP

Microservices, patient portal accounts, real payment capture/FPX integration, WhatsApp/SMS delivery, telemedicine, prescribing/dosing logic, AI features, malware-scanning vendor, advanced branch permissions, multi-region hosting, and public document URLs. These may appear in a future roadmap but must not delay Scenarios A–G.
