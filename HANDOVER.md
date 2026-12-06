# SlimCare — Handover (2026-12-04)

Read this first, then verify, then continue. Do not re-do completed work.

## State snapshot
- Repo: C:\Users\style\slimcare (branch main, clean tree). Remote: https://github.com/Artimisz879/slimcare (PUBLIC; main @ 6215707, feat/activity-library @ 5a733dd).
- Stack: Next.js 16 App Router (cacheComponents on), TS, Tailwind, Prisma 7 (adapter-pg, generated client src/generated), PostgreSQL, bcryptjs, Recharts. 48 models, 29 test files / 240 tests (all green), tsc clean, build clean.
- Verify first: `npm test && npx tsc --noEmit && npm run build` (expect 240/29 green); `curl https://slimcare.my/login` (expect 200); `ssh moonbeam 'systemctl is-active slimcare'`.
- Branches: `main` = patient theme merged (`6215707`); `feat/activity-library` = Activity Library, awaiting owner phone review before merge.

## Databases
- Local dev: portable Zonky PG17 on 127.0.0.1:5433, DB slimcare. Start: `slimcare/scripts/start-pg.ps1` (must re-run after every reboot).
- VPS (LIVE): moonbeam PG16 cluster port 5433, DB/role slimcare. LIVE DB holds the OWNER'S REAL trial data — NEVER seed/truncate/drop without explicit approval. (Append-only triggers block DELETE; dev resets need GUCs slimcare.progress_history_maintenance='on' + slimcare.form_history_maintenance='on'.)

## Deployment (live demo)
- https://slimcare.my on moonbeam VPS (ssh moonbeam; see moonbeam-vps skill). systemd slimcare.service = node next start on 127.0.0.1:8050 (MemoryMax 700M), nginx vhost + LE cert auto-renew, daily pg_dump cron 03:02 (14d, /var/backups/slimcare), uploads /var/lib/slimcare/storage.
- Deploy: `git archive HEAD` → scp to /root/releases/slimcare-deploy.tar.gz → `systemd-run --unit=slimcare-redeployN --remain-after-exit bash /root/releases/slimcare-redeploy.sh` (N must increase each run). Port 8030 belongs to Tenderku — never take it.
- Platform admin: admin@artimisz.my. Password is **not** recorded in this repo — it lives in the VPS secret file `/root/slimcare-secrets.txt` (root-only). Rotate it from `/account/security` before any real pilot.
- Email driver = console (reset links go to server journal only, no real email yet).
- Local :3000 may run a stale build; rebuild before using for demos.

## Feature status
DONE: staff/patient/platform auth (bcrypt, rate limits, sessions, MFA enrollment), clinic tenancy + RBAC (server-side only), QR intake + form builder w/ immutable versioning, patient directory/profile, doctor consultations (append-only amendments), progress records (append-only), PDF reports, platform admin (create/suspend clinics; manual subscription activation = billing sandbox by design), patient portal (phone+password login, daily weight self-update, streak/goal/milestones/weekly summary/confetti), doctor Daily-reports hub, perf pass (<400ms prod routes).
PARTIAL/NONE: Playwright/Phase-8 QA never run; Phase 9 docs partial; patient file upload = placeholder (by design); SMTP not wired; FemNova-inspired restyle = planned only; General Activity Library = brief only (DESIGN_BRIEF.md + licence study done: yuhonas/free-exercise-db = Unlicense usable; apnatvar/open-workout, EvaGroz/fittrack, RepDB/exercise-dataset = no licence, reference only).

## Hard rules (from owner)
- OpenCode coding agents: DeepSeek FLASH model only (aras/deepseek-v4.1-flash proxy), NEVER Pro. Config ~/.config/opencode/opencode.jsonc.
- Product heart = doctor↔patient hub replacing WhatsApp weight reporting. Doctor side stays teal/professional; feminine-wellness (FemNova-inspired) aesthetic is PATIENT-SCOPE only. FemNova repo has no licence: design language only, no copying code/assets.
- No fake stats/records in UI; synthetic data for demos only; medical-safety: no diagnosis/prescription copy; PDPA: real-patient pilot needs residency decision + Phase 8/9 first.
- GPT design proposal expected vs DESIGN_BRIEF.md — assess feasibility vs tests before merging.

## Known pitfalls
- Prerender "new Date()" class: pages that read clock/session need `await connection()` IN THE PAGE. Never put connection() inside lib guards — breaks integration tests calling guards outside Next runtime.
- Public intake form: every FormFieldType needs a renderer case in src/components/intake/public-registration-form.tsx (SHORT_TEXT/SECTION_HEADING/DESCRIPTION bugs shipped once; add render-per-type tests in Phase 8).
- Login rate limiter locks after a few failures with generic message — clear via `delete from login_attempts` (dev/demo only).
- Phase 7 subscriptions intentionally on HOLD by owner.
- `20261205_phase10-patient-portal` had a stale `_prisma_migrations` checksum (file edited after apply; schema identical). Fixed by updating that row's checksum. If a future `migrate dev` reports drift there, check the schema diff before resetting anything — never `migrate reset` (local demo data) and never touch the live DB.
- Local :3001 `next start` instances survive a rebuild; kill the LISTEN pid with PowerShell `Stop-Process` (taskkill via git-bash cmd //c fails) before starting a new one, or you will screenshot a stale build.

## Next queue (order)
1) ~~Patient-portal token-layer restyle~~ DONE on `main` (`6215707`): `.portal-theme` rose/blush remap, serif display, sprig motifs, progress-reactive `data-mood`.
2) ~~Activity Library~~ DONE on `feat/activity-library` (not merged): 45 curated activities in `src/modules/activities/catalog.ts`, 1 table `patient_activities` (unique per patient/activity/day + composite tenant FK), `/portal/activities`, `/portal/activities/[key]`, Today card, 38 new tests. Owner reviews phone screenshots BEFORE merge; no deploy yet.
3) Phase 8: Playwright e2e (browser tool in Hermes is currently broken on this host — playwright-core + ms-playwright chromium works: install to a scratch dir, launch `chromium-1255/chrome-win64/chrome.exe`), field-renderer tests, tenant isolation suite.
4) Phase 9: DEPLOYMENT.md, password rotation, SMTP wiring.


## Update — 2026-12-05 (branch `feature/slimcare-patient-wellness`)

- Phase 10D (IA + appointments + notifications + jobs) and 10E (My Plan tabs, simplified
  registration, Google sign-in) are complete on this branch, pushed to origin.
- Gates: 289/289 vitest, `tsc`, `eslint`, `next build`, `npm run e2e` (22 checks) — all green.
- Migrations applied locally: `20261208_appointments-notifications`,
  `20261209_patient-identities`.
- Not deployed. Live `slimcare.my` still serves the previous build.
- External blocker: Google OAuth client (Client ID + Secret, redirect
  `<APP_BASE_URL>/portal/auth/google/callback`). Without it the portal keeps the
  phone+password form and says so.

## Preview environment (moonbeam) — 2026-12-05

- URL: https://slimcare-preview.124.217.247.191.nip.io:8443 (HTTP basic auth; hash in
  `/etc/nginx/.htpasswd-slimcare-preview`). HTTP basic auth keeps an isolated demo
  off the open internet.
- Code: `/opt/slimcare-preview/app`, clone of `feature/slimcare-patient-wellness`
  (git repo, unlike production which is a tarball).
- DB: `slimcare_preview` on the shared PG 5433 cluster, seeded by `scripts/seed-demo.ts`.
  Production `slimcare` DB is untouched (no new tables, same patient rows).
- systemd: `slimcare-preview.service` (node next start on 127.0.0.1:8051,
  EnvironmentFile `/etc/slimcare/preview.env`).
- Update: `cd /opt/slimcare-preview/app && git fetch && git checkout <sha> && npm ci --include=dev && npx prisma migrate deploy && NODE_ENV=production npm run build && systemctl restart slimcare-preview`.
- Pitfalls hit: (1) `NODE_ENV=production` at `npm ci` time skips devDependencies and the
  Turbopack build dies on `@tailwindcss/turbopack` — install with `--include=dev`;
  (2) a stale `.next` from a failed build repeats that error — remove `.next` first;
  (3) `proxy_set_header Host $host` strips the port and Next 16 rejects Server Actions
  as cross-origin — use `$http_host`; (4) over plain HTTP the Secure session cookie is
  dropped, so the preview must be served over TLS (8443 with the existing cert).

## Patient journal released to production — 2026-12-05

- Branch `feature/slimcare-patient-wellness` @ `57edcce` (port of the reviewed
  SlimCare-Journal demo into the real portal). Deployed to BOTH preview
  (`:8443`) and production (`443`, service `slimcare`).
- Production data untouched apart from additive migrations `20261207`, `20261208`,
  `20261209` (`prisma migrate deploy`; no reset, no destructive DDL).
  Existing patient accounts verified still `active`: 0114**** and 0115****.
- Backups before cutover: `/root/backups/db-20261205-030939.sql.gz` and
  `/root/backups/app-20261205-030939.tar.gz`.
- Rollback: `systemctl stop slimcare && rm -rf /opt/slimcare/app && tar -C /opt/slimcare -xzf /root/backups/app-20261205-030939.tar.gz && chown -R slimcare:slimcare /opt/slimcare/app && systemctl start slimcare`
  (DB rollback only if a migration is at fault: restore the pg_dump into `slimcare`).
- Seed/read verification is done on `slimcare_preview`; production is never seeded.
