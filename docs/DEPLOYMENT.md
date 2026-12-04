# Deployment

Production host: `moonbeam` VPS (`slimcare.artimisz.my`, systemd unit `slimcare`,
Next.js `next start` behind nginx). Database: PostgreSQL 17 on the same host.

## Build and release

```bash
git checkout <branch>
npm ci
npx prisma migrate deploy      # forward-only; never reset
npm run build
sudo -S -p '' systemctl restart slimcare
systemctl status slimcare --no-pager
curl -fsS -o /dev/null -w '%{http_code}\n' https://slimcare.artimisz.my/login
```

Rollback: check out the previous commit, `npm ci && npm run build`,
`systemctl restart slimcare`. Migrations in this project are additive; if a release did
add a column/table, leave it in place — the previous build ignores it.

## Required environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SESSION_SECRET` | staff session signing |
| `PATIENT_SESSION_SECRET` | patient session signing (separate boundary) |
| `INTERNAL_JOB_SECRET` | bearer secret for `POST /api/internal/jobs/run` |

Never commit `.env`. Never paste secrets into tickets or chat.

## Scheduled jobs (appointment reminders)

Reminders are rows in `jobs`, not timers in process memory. The host must tick the
endpoint so due jobs run:

```cron
*/10 * * * * curl -fsS -X POST -H "Authorization: Bearer $INTERNAL_JOB_SECRET" \
  https://slimcare.artimisz.my/api/internal/jobs/run >/dev/null
```

The endpoint returns `{"claimed":n,"succeeded":n,"failed":n}`. It is idempotent: a job
is claimed by a single worker (`RUNNING` + `lockedAt`), and notifications carry a
unique `clinic_id + dedupe_key`, so a double tick cannot double-notify.

Local equivalent: `npx tsx scripts/run-jobs.ts`.

If the cron entry is absent, nothing is reminded. There is no fallback that pretends
otherwise.

## Preview / testing environments

A preview must point at its own database (`slimcare_preview`, same cluster) and its own
`.env` file — never at the live patient database. Run `npx prisma migrate deploy`
against the preview database before starting the preview build.
