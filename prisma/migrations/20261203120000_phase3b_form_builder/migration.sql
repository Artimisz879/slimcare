-- ---------------------------------------------------------------------------
-- Phase 3B: intake form builder + immutable published history
--
-- 1. Clinics explicitly point at the intake form used by public registration.
-- 2. Published form versions and their field rows become database-immutable.
--    A session GUC is provided for migration/test teardown only; application
--    code never sets it.
-- ---------------------------------------------------------------------------

-- AlterTable
ALTER TABLE "clinics" ADD COLUMN "default_intake_form_id" UUID;

-- CreateIndex
CREATE INDEX "clinics_default_intake_form_id_idx" ON "clinics"("default_intake_form_id");

-- AddForeignKey
ALTER TABLE "clinics" ADD CONSTRAINT "clinics_default_intake_form_id_fkey"
  FOREIGN KEY ("default_intake_form_id") REFERENCES "intake_forms"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: prefer the seeded template, then the oldest form with a published
-- version. This is the documented resolution rule when a legacy clinic has no
-- explicit default pointer.
UPDATE "clinics" AS c
SET "default_intake_form_id" = picked.form_id
FROM (
  SELECT DISTINCT ON (f."clinic_id")
    f."clinic_id",
    f."id" AS form_id
  FROM "intake_forms" f
  WHERE f."deleted_at" IS NULL
    AND f."published_version_id" IS NOT NULL
  ORDER BY f."clinic_id", f."is_template" DESC, f."created_at" ASC
) AS picked
WHERE c."id" = picked."clinic_id"
  AND c."default_intake_form_id" IS NULL;

-- ---------------------------------------------------------------------------
-- Immutability guards
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION "slimcare_guard_form_version_history"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."status" = 'published'
     AND coalesce(current_setting('slimcare.form_history_maintenance', true), 'off') <> 'on' THEN
    RAISE EXCEPTION
      'Published intake form versions are immutable (version %)', OLD."id"
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "intake_form_versions_immutable"
BEFORE UPDATE OR DELETE ON "intake_form_versions"
FOR EACH ROW EXECUTE FUNCTION "slimcare_guard_form_version_history"();

CREATE OR REPLACE FUNCTION "slimcare_guard_form_field_history"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status "FormVersionStatus";
BEGIN
  IF coalesce(current_setting('slimcare.form_history_maintenance', true), 'off') = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT v."status" INTO parent_status
    FROM "intake_form_versions" v
    WHERE v."id" = OLD."version_id";

    IF parent_status = 'published' THEN
      RAISE EXCEPTION
        'Fields of a published intake form version are immutable (field %)', OLD."id"
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT v."status" INTO parent_status
    FROM "intake_form_versions" v
    WHERE v."id" = NEW."version_id";

    IF parent_status = 'published' THEN
      RAISE EXCEPTION
        'Fields cannot be added to a published intake form version (field %)', NEW."id"
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "intake_form_fields_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "intake_form_fields"
FOR EACH ROW EXECUTE FUNCTION "slimcare_guard_form_field_history"();
