-- ---------------------------------------------------------------------------
-- Phase 6: progress monitoring history
--
-- 1. A clinic-wide recent-measurements index (the per-patient chronological
--    index already exists from the init migration).
-- 2. Database-level sane-range checks. These are deliberately permissive
--    physical plausibility bounds, not diagnostic thresholds. NULL means the
--    measurement was not taken in that visit.
-- 3. Progress records are append-only history: UPDATE and DELETE are rejected
--    so a previous measurement can never be overwritten (REQUIREMENTS §8.1,
--    Scenario F). A session GUC is provided for migration/test teardown only;
--    application code never sets it.
-- ---------------------------------------------------------------------------

-- CreateIndex
CREATE INDEX "progress_records_clinic_id_measured_at_idx" ON "progress_records"("clinic_id", "measured_at");

-- Sane physical ranges (no diagnosis is inferred from any value).
ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_weight_kg_range"
  CHECK ("weight_kg" IS NULL OR ("weight_kg" >= 20 AND "weight_kg" <= 400));

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_height_cm_range"
  CHECK ("height_cm" IS NULL OR ("height_cm" >= 50 AND "height_cm" <= 250));

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_waist_cm_range"
  CHECK ("waist_cm" IS NULL OR ("waist_cm" >= 30 AND "waist_cm" <= 300));

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_systolic_range"
  CHECK ("systolic" IS NULL OR ("systolic" >= 50 AND "systolic" <= 260));

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_diastolic_range"
  CHECK ("diastolic" IS NULL OR ("diastolic" >= 30 AND "diastolic" <= 160));

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_bp_order"
  CHECK ("systolic" IS NULL OR "diastolic" IS NULL OR "systolic" > "diastolic");

ALTER TABLE "progress_records"
  ADD CONSTRAINT "progress_records_bmi_range"
  CHECK ("bmi" IS NULL OR ("bmi" >= 5 AND "bmi" <= 200));

-- ---------------------------------------------------------------------------
-- Append-only guard
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION "slimcare_guard_progress_history"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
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

CREATE TRIGGER "progress_records_append_only"
BEFORE UPDATE OR DELETE ON "progress_records"
FOR EACH ROW EXECUTE FUNCTION "slimcare_guard_progress_history"();
