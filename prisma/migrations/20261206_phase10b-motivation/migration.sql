-- Phase 10b: patient-owned journey goal.
-- The intake form stores free-text "goals"; a numeric target weight is a
-- portal setting, not a clinical record, so it lives on the login account.
ALTER TABLE "patient_login_accounts"
  ADD COLUMN "goal_weight_kg" DECIMAL(5, 2);
