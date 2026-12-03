-- CreateEnum
CREATE TYPE "PatientAccountStatus" AS ENUM ('active', 'suspended');

-- AlterEnum
ALTER TYPE "MeasurementSource" ADD VALUE 'patient_self';

-- DropForeignKey
ALTER TABLE "progress_records" DROP CONSTRAINT "progress_records_recorded_by_id_fkey";

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "actor_patient_account_id" UUID;

-- AlterTable
ALTER TABLE "progress_records" ADD COLUMN     "recorded_by_patient_account_id" UUID,
ALTER COLUMN "recorded_by_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "patient_login_accounts" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "phone_normalized" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "status" "PatientAccountStatus" NOT NULL DEFAULT 'active',
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "patient_login_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_sessions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "ip_hash" TEXT,
    "user_agent_hash" TEXT,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "revoked_reason" TEXT,
    "last_seen_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "patient_login_accounts_patient_id_key" ON "patient_login_accounts"("patient_id");

-- CreateIndex
CREATE INDEX "patient_login_accounts_clinic_id_status_idx" ON "patient_login_accounts"("clinic_id", "status");

-- CreateIndex
CREATE INDEX "patient_login_accounts_phone_normalized_idx" ON "patient_login_accounts"("phone_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "patient_login_accounts_clinic_id_phone_normalized_key" ON "patient_login_accounts"("clinic_id", "phone_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "patient_sessions_token_hash_key" ON "patient_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "patient_sessions_account_id_expires_at_idx" ON "patient_sessions"("account_id", "expires_at");

-- CreateIndex
CREATE INDEX "patient_sessions_expires_at_idx" ON "patient_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_patient_account_id_created_at_idx" ON "audit_logs"("actor_patient_account_id", "created_at");

-- CreateIndex
CREATE INDEX "progress_records_clinic_id_patient_id_source_measured_at_idx" ON "progress_records"("clinic_id", "patient_id", "source", "measured_at");

-- AddForeignKey
ALTER TABLE "patient_login_accounts" ADD CONSTRAINT "patient_login_accounts_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_login_accounts" ADD CONSTRAINT "patient_login_accounts_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_sessions" ADD CONSTRAINT "patient_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "patient_login_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress_records" ADD CONSTRAINT "progress_records_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress_records" ADD CONSTRAINT "progress_records_recorded_by_patient_account_id_fkey" FOREIGN KEY ("recorded_by_patient_account_id") REFERENCES "patient_login_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_patient_account_id_fkey" FOREIGN KEY ("actor_patient_account_id") REFERENCES "patient_login_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Phase 10: daily patient self-service progress rows
--
-- Staff rows remain append-only. A patient portal row is one-per-calendar-day
-- (UTC date storage, matching the existing date-only measurement convention)
-- and a same-day re-submit updates it in place. The trigger compares ::text so
-- the new enum value is safe inside this migration transaction; the partial
-- index excludes the two pre-existing values instead of naming the new one.
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX "progress_records_patient_self_daily_unique"
  ON "progress_records" (
    "clinic_id",
    "patient_id",
    "measured_at"
  )
  -- Instead of naming the new enum value in this index predicate (which
  -- PostgreSQL rejects inside the ADD VALUE transaction), exclude the two
  -- pre-existing values. patient_self is the only other value today.
  WHERE "source" NOT IN ('staff_measured', 'patient_reported')
    AND "deleted_at" IS NULL;

CREATE OR REPLACE FUNCTION "slimcare_guard_progress_history"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- The only permitted mutation is a same-day patient self-service refresh.
  -- Identity columns, the date and the patient actor must not change.
  IF TG_OP = 'UPDATE'
     AND OLD."source"::text = 'patient_self'
     AND NEW."source"::text = 'patient_self'
     AND OLD."recorded_by_patient_account_id" IS NOT NULL
     AND OLD."recorded_by_patient_account_id" = NEW."recorded_by_patient_account_id"
     AND OLD."clinic_id" = NEW."clinic_id"
     AND OLD."patient_id" = NEW."patient_id"
     AND (OLD."measured_at" AT TIME ZONE 'UTC')::date
         = (NEW."measured_at" AT TIME ZONE 'UTC')::date
  THEN
    RETURN NEW;
  END IF;

  IF coalesce(current_setting('slimcare.progress_history_maintenance', true), 'off') <> 'on' THEN
    RAISE EXCEPTION
      'Progress measurements are append-only history (record %)', OLD."id"
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
