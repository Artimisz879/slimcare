# Security

SlimCare holds health data under Malaysia's PDPA. This file records the guarantees the
code actually enforces — not aspirations. Anything not yet implemented is marked as such.

## Session boundaries

| Actor | Cookie | Module | Notes |
| --- | --- | --- | --- |
| Staff | `slimcare_session` | `lib/auth/session.ts` | password + optional TOTP, rate-limited, HttpOnly, SameSite=Lax |
| Patient | `slimcare_patient_session` | `lib/auth/patient-session.ts` | separate table, separate secret path, cannot authenticate staff routes |
| Platform admin | staff session + platform role | `modules/platform` | unchanged by the patient redesign |

Both cookies are HttpOnly and `Secure` when `NODE_ENV=production`. Logout revokes the
session row, so a captured cookie stops working immediately. Suspending an account or
revoking a Google identity also revokes sessions.

## Tenant isolation

- Every patient query starts from `PatientContext` resolved by
  `loadPatientPageContext()` (session → account → patient → clinic). The browser never
  supplies `patient_id` or `clinic_id`.
- Writes are tenant-scoped in the `WHERE` clause, not checked after the fact.
- `patient_activities`, `appointments`, `notifications`, `jobs` and `patient_identities`
  all carry `clinic_id` with composite FKs.
- Cross-tenant access is covered by integration tests (`tests/integration/*`): clinic A
  cannot read clinic B patients, appointments, activities, notifications or identities.

## Patient identity (IC numbers)

- Validated server-side (`modules/patients/ic.ts`): 12 digits + a real calendar date.
- Never put in URLs, never logged, never in audit `changes`, never in notification text.
- `maskIcNumber()` exists for any UI that must acknowledge the field.
- Stored as recorded by the clinic (`id_number` + normalised digits). **Not encrypted at
  rest yet** — protection currently relies on the database host and access controls.
  Column-level encryption is a pending item and needs a migration plan that preserves
  historical rows; it is deliberately not improvised here.

## Google sign-in (patient portal)

- Standard authorization-code flow with PKCE (S256), initiated server-side.
- `state`, `nonce` and the PKCE verifier travel in one encrypted (A256GCM), HttpOnly,
  10-minute cookie; they never appear in a URL or a log.
- The ID token is verified with `jose` against Google's JWKS: signature, issuer,
  audience, expiry and nonce. Email must be present and verified. No JWT is ever decoded
  and trusted without verification.
- Identity is keyed on Google `sub`. Email, phone and IC are **not** identity proof:
  nothing auto-links on a match.
- One Google identity per patient per clinic; the same Google account may serve patients
  at different clinics (unique key includes `clinic_id`), and a clinic-scoped sign-in
  cannot reach another clinic's patient.
- Access tokens and refresh tokens are not requested (`access_type=online`) and not
  stored. Only `sub`, verified email and link timestamps are kept.
- Accounts created through Google hold a random, unusable password hash — the credential
  really is Google, and the legacy column still satisfies the schema.
- When `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are absent the portal shows the
  phone+password form and says so. It never fakes a Google sign-in.

### Not implemented yet (honest gaps)

- Clinic-issued, single-use **identity-linking codes** for patients who cannot open their
  legacy session. The supported migration path today is: sign in with the old password →
  Profile → “Link Google account”.
- Revoking an identity from the staff console (`revoked_at` exists, no UI yet).

## Audit

`audit_logs` records: patient registration, Google link and sign-in, appointment
create/move/cancel, notification generation, activity completion changes, profile and
goal updates. Rows carry clinic, actor, entity, a short summary and non-sensitive
metadata only — no weights, no IC numbers, no tokens.

## Notifications

In-app only, per the owner's decision. Notification bodies never include clinical values
(no weights, no diagnoses) — they name the event and the appointment time.

## Reminders

Scheduled as database rows (`jobs`) with a unique idempotency key, claimed by a single
worker. No in-process timers, so a restart cannot duplicate or lose a reminder. The
endpoint is protected by a bearer secret (`INTERNAL_JOB_SECRET`) compared in constant
time; without the secret it returns 503 rather than running open.

## Known limitations to keep in mind

- `npm audit` findings that predate this work are documented in the release notes rather
  than mass-fixed (`npm audit fix --force` would move Prisma/Next off their tested
  versions).
- Preview deployments must use their own database. A preview pointed at the live patient
  database is not an acceptable test setup.
