# SlimCare

Multi-tenant healthcare SaaS for Malaysian weight-management clinics: patient
registration by QR, clinical records, progress monitoring, and a patient portal.

Two experiences, deliberately different:

- **Clinic workspace** (`/c/<clinic-slug>`) — staff and doctors, teal professional UI.
- **Patient portal** (`/portal`) — mobile-first wellness UI: Today, My Progress, My Plan,
  Profile.

## Stack

Next.js 16 (App Router, server components first) · React 19 · TypeScript · Tailwind 4 ·
Prisma 7 · PostgreSQL 17 · Recharts · Zod · Vitest · custom sessions (staff and patient
are separate boundaries).

## Running locally

```bash
npm ci
npx prisma migrate deploy      # forward-only
npm run dev                    # http://localhost:3000
# or a production build
npm run build && npx next start -p 3001
```

The demo dataset (`scripts/seed-demo.ts`) creates two clinics and known logins:

| Role | URL | Sign-in |
| --- | --- | --- |
| Platform admin | `/platform/login` | `admin@slimcare.local` |
| Clinic admin | `/login` | `admin@halo.test` |
| Doctor | `/login` | `doctor@halo.test` |
| Patient | `/portal/login` | phone `0123456702` |

Demo password: `Slimcare2026!` (seeded accounts only).

## Patient portal

| Route | Purpose |
| --- | --- |
| `/portal` | Today: greeting, weight + goal ring, check-in, activities, next appointment, milestones |
| `/portal/progress` | Charts and full measurement history (real records only) |
| `/portal/plan` | Appointment calendar (month grid, day details, upcoming/past) |
| `/portal/plan/activities` | General activity library + detail pages |
| `/portal/notifications` | In-app inbox with unread state |
| `/portal/profile` | Details, goal, My Clinic, registration answers, sign-in method |

Registration: `/register/<token>` from the clinic QR — full name, IC, phone and privacy
consent only. Clinical intake stays with staff (`?form=clinical` still opens the
builder-driven form).

Patient sign-in is being moved to Google (OIDC + PKCE). It activates when
`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `APP_BASE_URL` are set; the callback is
`<APP_BASE_URL>/portal/auth/google/callback`. Until then the phone+password form remains
and the UI says Google is not configured.

## Appointments and reminders

Staff create/move/cancel appointments in the clinic workspace; the patient calendar,
next-appointment card and in-app notifications follow automatically. Reminders are rows
in `jobs` executed by `POST /api/internal/jobs/run` (bearer `INTERNAL_JOB_SECRET`) or
`npm run jobs:run` locally — see `docs/DEPLOYMENT.md` for the cron entry.

## Quality gates

```bash
npm test                 # vitest unit + integration (real database)
npx tsc --noEmit
npm run lint
npx prisma validate
npm run build
npm run e2e              # browser smoke (needs a running server)
```

## Documentation

- `docs/ARCHITECTURE.md` — modules, boundaries, data flow
- `docs/SECURITY.md` — session boundaries, tenant isolation, IC/PDPA handling, OAuth
- `docs/DEPLOYMENT.md` — release, rollback, cron, preview environments
- `PROJECT_STATUS.md` — phase log with verification evidence
- `HANDOVER.md` — current branch/deploy state
