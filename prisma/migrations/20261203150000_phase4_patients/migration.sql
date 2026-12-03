-- ---------------------------------------------------------------------------
-- Phase 4: patient directory, profile and soft archive
--
-- Patients are archived, never hard-deleted. `deleted_at` is the existing
-- visibility flag used by every query; the extra columns record who archived
-- the record, when and why so the reason survives independently of audit logs.
-- ---------------------------------------------------------------------------

ALTER TABLE "patients"
  ADD COLUMN "archived_at" TIMESTAMPTZ(6),
  ADD COLUMN "archived_by_id" UUID,
  ADD COLUMN "archived_reason" TEXT;

CREATE INDEX "patients_clinic_id_deleted_at_idx"
  ON "patients"("clinic_id", "deleted_at");

CREATE INDEX "patients_clinic_id_archived_at_idx"
  ON "patients"("clinic_id", "archived_at");

ALTER TABLE "patients"
  ADD CONSTRAINT "patients_archived_by_id_fkey"
  FOREIGN KEY ("archived_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
