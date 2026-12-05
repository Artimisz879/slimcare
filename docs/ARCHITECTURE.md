# SlimCare Architecture

**Status:** target design baseline for Phase 1. Source of truth: `REQUIREMENTS.md` §§4, 5, 8–10, 13, 14. Work status: `PROJECT_STATUS.md`.
**Shape:** modular monolith — one Next.js application, one PostgreSQL database, one deployable unit. No microservices, no required external queue, storage or email provider in local development.

**Palette decision (2026-12-05, owner):** every surface uses the patient portal's soft rose/blush
palette. `REQUIREMENTS.md` §3 originally asked for teal; that line is superseded — the rose
scale (`brand-*`), warm neutrals (`slate-*`) and sage positive states now live in the global
`@theme` block in `src/app/globals.css`, and `.portal-theme` re-declares the same values so the
patient surface is unchanged. Do not reintroduce teal utilities or hardcoded teal hex in new
components; use `brand-*` tokens.

## 1. Stack and runtime constraints

| Layer | Choice | Notes |
|---|---|---|
| App | Next.js 16 App Router, React 19, TypeScript strict | Route groups, Server Components, Server Actions and Route Handlers |
| UI | Tailwind CSS 4, shadcn/ui, Lucide, Recharts | Recharts only in client components |
| Data | PostgreSQL 17, Prisma | Migrations committed; UUID primary keys |
| Validation | Zod | Shared schemas at every trust boundary |
| Auth | Cookie sessions + `user_sessions` table | Argon2id/bcrypt hashing; TOTP MFA |
| Files | `lib/storage` driver: local or S3-compatible | Private only; no public URLs |
| Email | `lib/email` driver: console or SMTP | Minimal content, tokenised links |
| Jobs | `lib/jobs` queue backed by a `jobs` table | In-process runner, swappable later |
| Tests | Vitest (unit/integration), Playwright (e2e) | Two synthetic clinics in fixtures |

All routes touching Prisma, PDF, files or sessions run on the Node runtime. `src/proxy.ts` (Next 16 name for middleware) performs only optimistic cookie redirects; it is never the authorization layer.

## 2. Layering and dependency rules

| Layer | Location | May depend on | Must not |
|---|---|---|---|
| Routes/UI | `src/app`, `src/components` | modules, lib | contain business rules or raw Prisma |
| Modules | `src/modules/*` | `src/lib/*`, own module only | import another module's internals |
| Shared infrastructure | `src/lib/*` | Prisma, Node APIs | import modules |
| Data | `prisma/` | — | be edited outside migrations |

Request path: route/server action → session resolve → tenant resolve → permission check → module service (`TenantContext` first argument) → tenant-scoped query → audit/outbox in the same transaction → typed result. Modules expose services and DTOs; they never expose Prisma models to components. Cross-module reads go through a module's public service (for example reporting calls `patients.getSummary(ctx, id)`).

## 3. Multi-tenancy model

### 3.1 Invariants

1. Every clinic-owned table has `clinic_id UUID NOT NULL REFERENCES clinics(id)`.
2. A request may touch exactly one clinic. No endpoint aggregates patient data across clinics.
3. `clinic_id` always comes from the authenticated membership, never from a header, body field or query string.
4. Every parent table has `UNIQUE (id, clinic_id)` so child tables can use composite foreign keys, e.g. `consultations (patient_id, clinic_id) REFERENCES patients (id, clinic_id)`. This makes cross-tenant linkage a database error, not just an application bug.
5. Storage keys, job payloads, audit rows and PDF jobs carry the same `clinic_id`.
6. Platform administrators get no implicit clinical access (see §3.4).

### 3.2 Tenant resolution (server, per request)

1. Read session cookie; load `user_sessions` by token hash; reject expired/revoked sessions and suspended users.
2. Resolve clinic from the route segment `/c/[clinicSlug]`; look up `clinics.slug`.
3. Verify an active `clinic_memberships` row for `(userId, clinicId)`; load role and explicit grants.
4. Build `TenantContext { userId, clinicId, clinicSlug, membershipId, role, permissions, requestId }`.
5. Call `requirePermission(ctx, permission)` before any read/write. Missing membership or resource from another clinic returns `404` to avoid existence leaks; a known route with insufficient permission returns `403`.
6. Pass `ctx` into module services; every query includes `clinic_id: ctx.clinicId`. Repositories reject a missing context at the type level.
7. Write `audit_logs` (mutations) and `access_logs` (sensitive reads) with `clinic_id`, actor, entity, request ID and IP hash.

`sessions` are server-side and revocable. A user belonging to several clinics must select one; the selected clinic is revalidated on every request rather than trusted from a cookie alone.

### 3.3 Enforcement layers

| Layer | Control |
|---|---|
| UI | Hides unavailable actions; cosmetic only |
| Route guard | Session + membership + permission check |
| Service | `TenantContext` required; no unscoped queries |
| Database | `clinic_id` NOT NULL, composite FKs, unique constraints |
| Files | Keys prefixed `clinic/{clinicId}/…`; download re-checks permission |
| Jobs | Payload carries `clinic_id`; worker re-verifies entity ownership |
| Tests | Cross-clinic read/write attempts must fail for every module |

An ESLint boundary rule forbids importing Prisma clients outside `src/lib/database` and module data-access files.

### 3.4 Platform administrator boundary

`super_admin` operates platform tables (clinics, plans, subscriptions, platform settings) and platform audit. It cannot open patient, consultation, document or form-answer records. Exceptional support access uses `support_access_grants`: explicit reason, clinic-owner or security approval, read-only scope, maximum 60-minute expiry, visible banner and full audit. The grant is checked like any other permission; it is not a backdoor role.

### 3.5 Row-Level Security (later hardening)

RLS is **not** in the MVP path; it is scheduled after Phase 8 if time allows. The schema is already compatible:

- Tenant tables carry non-null `clinic_id` and no cross-tenant joins.
- Production uses a non-owner `slimcare_app` role; migrations use a separate role.
- Each transaction runs `SET LOCAL app.clinic_id = '<uuid>'`; policies apply `USING` and `WITH CHECK` on that setting.
- Prisma wraps tenant work in `withTenant(clinicId, fn)` so pooling stays safe (transaction-scoped setting).
- The isolation test suite runs twice: with application checks only, and with RLS enabled.
- RLS is defense-in-depth, not a replacement for §3.2; platform tables use separate policies/roles.

## 4. Role and permission model

Roles are `super_admin`, `clinic_owner` and `clinic_member`. Patients are **not** users in the MVP: they act through hashed, expiring registration/access tokens scoped to one clinic and one purpose (patient portal accounts are a separate credential table).

`clinic_member` is the single staff capability set: a doctor, a nurse and reception staff hold identical permissions; the difference between them is the free-text `job_title` label shown in the UI, which grants nothing. One user belongs to exactly one tenant, so every account an owner creates is strictly scoped to that clinic.

Permissions are granular strings grouped as `platform:*`, `clinic:*`, `patient:*`, `medical:*`, `intake:*`, `consultation:*`, `progress:*`, `document:*`, `appointment:*`, `report:*`, `audit:*`. A membership has one primary role plus optional explicit grants (`membership_permission_grants`), so an owner who also practises can be granted clinical permissions without weakening the default owner role. Grants are owner-managed and audited.

| Capability | super_admin | clinic_owner | clinic_member | patient portal account |
|---|---|---|---|---|
| Platform clinics, plans, platform audit | yes | — | — | — |
| Clinic profile, branding, settings | — | yes | — | — |
| Staff directory, add/suspend/reactivate staff | — | yes | — | — |
| Subscription and billing | platform plans | yes | — | — |
| Patient demographics | — | create/read/update/delete | create/read/update/delete | own record |
| Medical history, allergies, medications | — | read/write | read/write | own submitted |
| Intake builder, publish, retire | — | yes | yes | — |
| Submission review | — | yes | yes | own |
| Consultations, assessments, plans | — | read/create/amend | read/create/amend | — |
| Progress measurements | — | read/write | read/write | own |
| Documents | — | upload/download/delete | upload/download/delete | upload own |
| Reports and PDF export | — | yes | yes | own report |
| Audit logs | platform only | clinic | — | — |

Rules:

- Staff management is owner-only. A member cannot create, suspend or reactivate anyone, including themselves.
- Suspension is archival: the membership and all clinic data stay in place, the account is deactivated, that clinic's sessions are revoked, and the member appears under "Archived" until the owner reactivates them.
- One user belongs to one tenant. An email that already exists cannot be added to a second clinic; the owner is told to use a different email instead.
- MFA is mandatory for `super_admin` and `clinic_owner`; members follow clinic policy.
- Permission checks live in services/routes, never in components. Tokens are stored as SHA-256 hashes, expire, are purpose-bound and are never logged.

## 5. Module map (REQUIREMENTS §13, adapted to `src/`)

```text
src/
├─ app/
│  ├─ (marketing)/            home, features, pricing, about, contact
│  ├─ (auth)/                 login, forgot-password, reset-password, activate
│  ├─ (clinic)/c/[clinicSlug]/ overview, patients, registration, forms,
│  │                          consultations, progress, appointments,
│  │                          documents, reports, staff, settings, subscription
│  ├─ (platform-admin)/platform/ clinics, plans, subscriptions, audit, settings
│  ├─ register/[token]/       public mobile intake
│  ├─ access/[token]/         scoped patient update/document link
│  └─ api/                    downloads, internal jobs, health, webhooks
├─ components/                ui, dashboard, patients, forms, consultations, shared
├─ modules/                   authentication, clinics, patients, intake,
│                             consultations, progress, activities, documents, appointments,
│                             notifications, jobs, subscriptions, reporting
├─ lib/                       auth, database, security, validation, storage,
│                             email, jobs, utilities
├─ prisma/                    schema.prisma, migrations/, seed.ts
├─ tests/                     unit, integration, e2e
├─ scripts/                   job runner, synthetic seed, QR generation
docs/                         ARCHITECTURE, DATABASE, SECURITY, API, DEPLOYMENT, ROADMAP
```

| Module | Owns |
|---|---|
| `authentication` | Users, sessions, passwords, reset, MFA, activation/suspension, login throttling |
| `clinics` | Clinic profile, branches, settings, branding, registration tokens/QR, memberships, roles |
| `patients` | Directory, patient codes, demographics, assignments, medical history, allergies, medications, consents, duplicate review |
| `intake` | Forms, versions, fields, publishing, public submission, answers, review queue |
| `consultations` | Consultations, assessments, plans, amendments, clinical audit |
| `progress` | Measurements, BMI, charts data, follow-ups |
| `activities` | General activity catalogue (code), patient daily plan, completion history, consistency summaries |
| `documents` | Upload metadata, access policy, download grants, scan status |
| `appointments` | Appointments, follow-up dates, reminder scheduling |
| `subscriptions` | Plans, subscriptions, usage limits, billing abstraction and sandbox |
| `reporting` | Report queries, PDF rendering, export audit |

Extensions justified by the requirements: `modules/platform` (super-admin use cases),
`modules/jobs` (durable, database-backed queue executed by `POST /api/internal/jobs/run`
or `scripts/run-jobs.ts`) and `modules/notifications` (in-app inbox only — no WhatsApp,
SMS or email, per the owner's decision). `audit_logs`, `access_logs` and `security_events` are written by `lib/security/audit.ts`.

## 6. Data model overview

Grouped per §8: platform (`platform_users`, `clinics`, `clinic_branches`, `subscription_plans`, `subscriptions`, `billing_transactions`, `platform_settings`); clinic users (`users`, `clinic_memberships`, `roles`, `permissions`, `user_sessions`); patient records (`patients`, `patient_assignments`, `medical_histories`, `patient_medications`, `patient_allergies`, `patient_consents`, `patient_documents`); forms (`intake_forms`, `intake_form_versions`, `intake_form_fields`, `form_submissions`, `form_answers`); clinical (`consultations`, `clinical_assessments`, `treatment_plans`, `progress_records`, `clinical_observations`); patient self-care (`patient_activities`); operations (`appointments`, `notifications`, `notification_templates`, `clinic_settings`); security (`audit_logs`, `access_logs`, `security_events`). Additions: `registration_tokens`, `jobs`, `membership_permission_grants`, `support_access_grants`.

Conventions:

- UUID identifiers (v7 preferred where supported, v4 fallback); `created_at`/`updated_at`; `deleted_at` only where retention allows.
- Patient code (`SC-000001`) unique per clinic, allocated transactionally from a clinic counter; never client-supplied.
- Clinical history is append-only: amendments create revisions, not in-place overwrites.
- Money in integer sen; timestamps stored UTC, rendered in clinic timezone.
- Soft deletion is a visibility flag, not a retention policy; purge workflows are explicit and audited.
- Migrations only; no manual production schema edits.

## 7. Form-versioning design

### 7.1 Entities

| Table | Key fields | Rules |
|---|---|---|
| `intake_forms` | `clinic_id`, `name`, `status`, `draft_version_id`, `published_version_id` | Identity only; never stores question text |
| `intake_form_versions` | `form_id`, `clinic_id`, `version_no`, `status`, `title`, `description`, `settings`, `checksum`, `published_at/by` | `UNIQUE (form_id, version_no)`; immutable once published |
| `intake_form_fields` | `version_id`, `clinic_id`, `field_key`, `type`, `label`, `required`, `order`, `validation`, `visibility` | `UNIQUE (version_id, field_key)`; canonical source of question definitions |
| `form_submissions` | `clinic_id`, `patient_id?`, `form_id`, `form_version_id`, `status`, `source`, `token_id`, `consent_snapshot`, `submitted_at` | Pins the exact version used |
| `form_answers` | `clinic_id`, `submission_id`, `field_id`, `field_key`, `value JSONB`, `document_id?` | `UNIQUE (submission_id, field_id)`; immutable after submit |

Relationship: `intake_forms 1─n intake_form_versions 1─n intake_form_fields`; `intake_form_versions 1─n form_submissions 1─n form_answers`. Composite FKs guarantee form, version and submission belong to the same clinic.

### 7.2 Lifecycle

1. Creating or editing a form writes only a **draft** version and its fields.
2. Publishing validates: unique field keys, supported types, required labels, valid option sets, no dangling visibility references, at least one field. It computes a canonical checksum and atomically sets `intake_forms.published_version_id`.
3. A published version cannot be edited. Any change creates a new draft copied from the published version; the previous version remains pinnable.
4. Retiring a version blocks new submissions but keeps existing submissions readable.
5. The public registration form renders `published_version_id`; an open draft is visible only in preview with an explicit "not live" banner.

### 7.3 Immutability and historical accuracy

- Application services reject updates/deletes against published versions and their fields.
- Database triggers reject `UPDATE`/`DELETE` on published versions/fields (status transition to `retired` allowed).
- Submissions store `form_version_id`, `form_id` and a copy of the consent notice version; answers store `field_key` plus `field_id`.
- Historical submissions render labels, option text, types and visibility from the pinned version, so renaming a question never rewrites history.
- Corrections are new submissions linked by `supersedes_submission_id`; the original remains.

### 7.4 Submission transaction

One transaction: validate token (hash, clinic, purpose, expiry, uses) → validate payload server-side against the frozen version with Zod, rejecting unknown fields → evaluate visibility → create `form_submissions` (`draft` or `submitted`) → insert answers → link or create patient, or flag duplicate review → insert `patient_consents` → write audit → enqueue notification via outbox. A failure rolls back everything; no partial patient is created.

Drafts are token-bound, expire (default 30 days), are invisible to the patient directory, and are pinned to their version; retiring that version discards the draft with a clear message.

### 7.5 Duplicate detection

Normalise phone (E.164 MY), ID number (uppercase, separators removed), name (case/whitespace collapsed) and date of birth. Exact ID match, or exact phone plus name, produces a duplicate candidate; weaker name/DOB similarity only queues review. No automatic merge in any case: staff confirm link/merge, which is audited and preserves both source identifiers. A submission is always stored even when held for duplicate review.

### 7.6 Acceptance mapping

Scenario E is satisfied by pinned `form_version_id`, immutable published versions and answer rows referencing frozen fields. Scenario B is satisfied by the single submission transaction plus duplicate review state.

## 8. Storage, email and job abstractions

Environment is validated at boot (`lib/validation/env.ts`) from `.env.example`; invalid/missing values fail fast with a readable error. Only `NODE_ENV=production` requires S3/SMTP; local defaults are `local` and `console`. `AUTH_SECRET` signs session/reset/MFA material, `SESSION_TTL_HOURS` caps session lifetime, and `APP_URL` builds registration/email links; all three are required outside tests. `APP_BASE_URL` is the public origin used to derive the Google OAuth redirect URI — it is not interchangeable with `APP_URL`, and when it is missing Google sign-in reports itself unconfigured.

### 8.1 Storage (`STORAGE_DRIVER=local|s3`)

```ts
interface StorageDriver {
  put(key, body, contentType): Promise<{ key; size; checksum }>;
  getSignedUrl(key, ttlSeconds): Promise<string>; // s3
  openRead(key): Promise<ReadableStream>;          // local
  delete(key): Promise<void>;
  stat(key): Promise<{ size; contentType } | null>;
}
```

- Local driver writes under `LOCAL_STORAGE_DIR` (outside `public/`, git-ignored) with UUID names; S3 driver uses `S3_ENDPOINT/BUCKET/ACCESS_KEY/SECRET_KEY/REGION`, private ACL and SSE.
- Key layout: `clinic/{clinicId}/patients/{patientId}/{documentId}/{uuid}`. The database row stores the key, MIME, size, checksum, uploader and scan status — never a public URL.
- Upload limits and MIME allowlist enforced server-side; extension/MIME mismatch rejected; `scan()` hook is a no-op until a malware provider is approved.
- Download flow: authenticated staff permission check → tenant check → 60-second signed URL (S3) or authenticated stream (local) → `access_logs` row. Patient links use scoped tokens, not storage keys.
- Tenant-aware permissions mean a key from another clinic is unusable even if guessed.

### 8.2 Email (`EMAIL_DRIVER=console|smtp`)

`sendEmail({ to, template, data, clinicId })` returns a delivery result. `console` logs recipient/template/ID only (never clinical content) for development. SMTP uses `SMTP_*`, `EMAIL_FROM`; credentials stay server-side. Templates contain minimal information and a secure link; no diagnoses, medications, results or form answers. Sends are rate-limited, idempotent per notification and recorded in `notifications`.

### 8.3 Jobs and notifications

`JobQueue.enqueue(type, payload, { runAt, idempotencyKey })` persists to `jobs`. The MVP runner is `scripts/jobs.ts` or `POST /api/internal/jobs/run` (secret-protected), claiming rows with `FOR UPDATE SKIP LOCKED`, exponential retry, attempt cap and dead-letter status. Notification creation uses a transactional outbox so a submission cannot be committed without its job.

Payloads include `clinicId`; handlers reload and re-check ownership. Handlers must be idempotent. The interface allows replacing the driver with SQS/Redis later without touching callers; no Redis is required now.

## 9. Medical-safety boundaries (REQUIREMENTS §10)

| Allowed | Prohibited |
|---|---|
| Collect and display patient-reported information | Diagnosing or suggesting a diagnosis |
| Calculate BMI = kg / m² with unit validation | Determining treatment eligibility |
| Show historical measurements and trends | Recommending medication, brand or dosage |
| Organise history, allergies, medications | Auto-prescribing or auto-approving treatment |
| Flag incomplete forms and notify staff | Replacing clinician assessment |
| Record reported symptoms/side effects verbatim | Presenting automated flags as diagnoses |

Implementation rules:

- Patient status stops at `reviewed`; there is no automatic "medically approved" state.
- BMI, BMI category labels and weight-change percentages are arithmetic/descriptive only and labelled as patient-reported data.
- Clinic-configured escalation rules may match reported symptoms and display an urgent-care instruction; they must never dismiss, downgrade or silently close a report. A matching answer creates a priority notification for staff.
- Form publication requires an authorised clinic user; the publish record stores who/when/version checksum as the clinic's approval trail. Seeded templates are drafts, never auto-published.
- Generated PDFs state they summarise recorded information and are not a diagnosis. UI copy avoids diagnostic verbs.
- No third-party AI receives patient data; any future clinical content assistance requires explicit approval and a privacy assessment.

## 10. PDPA-aware security checklist (REQUIREMENTS §9)

This is an engineering checklist, **not** a claim of legal compliance. Legal review, DPIA, retention schedule approval and breach-notification duties under PDPA 2010 / Amendment Act 2024 remain outstanding.

| # | Control | Design | Phase |
|---|---|---|---|
| 1 | Privacy notice | Versioned notice shown before submit; version stored | 3 |
| 2 | Consent | Purpose-specific, versioned `patient_consents`; withdrawal supported | 3 |
| 3 | Minimisation | Every field configurable with a stated purpose; no default collection of unnecessary ID data | 3 |
| 4 | Auth security | Argon2id/bcrypt, HttpOnly/Secure/SameSite cookies, server-side sessions, rotation, CSRF/origin checks, rate limits, MFA | 1 |
| 5 | Tenant isolation | §3 controls plus automated cross-clinic tests | 2–8 |
| 6 | Encryption | HTTPS/HSTS in transit; DB/volume/S3 encryption at rest; encrypted backups | 1, 9 |
| 7 | Secrets | Environment only, never committed; `.env*` ignored; rotation runbook | 1 |
| 8 | Auditability | Append-only `audit_logs`, `access_logs`, `security_events`; no app-role update/delete | 1–5 |
| 9 | Access/correction/export | Authenticated DSAR workflows; JSON/PDF export; correction with audit trail | 4, 6 |
| 10 | Retention/deletion | Per-entity retention schedule; deletion subject to legal hold; soft delete is not deletion | 9 |
| 11 | Breach response | Documented runbook, severity triage, notification assessment, evidence preservation | 9 |
| 12 | Hosting/residency | Pre-production record of region, subprocessors, backups, cross-border transfers | 9 |
| 13 | Logging hygiene | No ID numbers, clinical values, tokens or passwords in logs; request IDs only | 1 |
| 14 | Data handling | Synthetic data only in dev/test/demo; no real patient data before approval | all |
| 15 | Vendor review | DPAs and security review before enabling SMTP/S3/scanner/payment providers | 7–9 |

## 11. Deferred decisions and known gaps

- RLS rollout, branch-level scoping, patient portal accounts, external job queue and malware scanning are post-MVP.
- Payment gateway is not selected; Phase 7 ships a provider interface plus a labelled manual/sandbox activation flow. Card data is never stored.
- PDF library choice is deferred to Phase 6 behind `renderReport()`; output must be server-rendered and audited.
- Email/S3 credentials and a production host are not available; console/local drivers are the supported development path.
- Rate limiting is per-instance in the MVP behind an interface; shared-store limiting is required before multi-instance production.
- Observability, backup/restore drills, on-call and incident tooling are production-readiness work, not MVP features.
