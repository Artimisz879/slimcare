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
- [ ] PHASE 2 — Core clinic system
- [ ] PHASE 3 — Patient intake (highest priority)
- [ ] PHASE 4 — Patient management
- [ ] PHASE 5 — Doctor workspace
- [ ] PHASE 6 — Monitoring and reporting
- [ ] PHASE 7 — SaaS management
- [ ] PHASE 8 — Security and QA
- [ ] PHASE 9 — Final delivery

## Blockers
- (none currently)

## Conventions
- Synthetic data only. Never real patient data. No fabricated test results in reports.
- No `git push` / publish / deploy without explicit owner approval.
- Do not mark a feature done without actually running it.
