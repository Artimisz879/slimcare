-- AlterTable
ALTER TABLE "consultations" ADD COLUMN     "amendment_reason" TEXT,
ADD COLUMN     "follow_up_recommendation" TEXT;

-- CreateIndex
CREATE INDEX "consultations_amended_from_id_idx" ON "consultations"("amended_from_id");

-- Immutable clinical base records: once a consultation leaves draft it can
-- never be overwritten. Corrections must be written as a new revision row
-- with amended_from_id set (REQUIREMENTS §6 Module 06, §8.1).
CREATE OR REPLACE FUNCTION prevent_finalised_consultation_update()
RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'Finalised consultations are immutable; create an amendment revision instead.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER consultations_finalised_immutable
BEFORE UPDATE ON "consultations"
FOR EACH ROW EXECUTE FUNCTION prevent_finalised_consultation_update();
