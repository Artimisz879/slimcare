-- Staff roles collapse: CLINIC_ADMIN / DOCTOR / NURSE -> CLINIC_MEMBER.
-- Data preserving: memberships are re-pointed at a single member role, the old
-- role label is written into clinic_memberships.job_title when it is empty, then
-- the obsolete role rows are removed and the enum is rebuilt without them.
-- Forward-only; there is no down migration by design.

BEGIN;

-- 1. Teach the existing enum the new value so a role row can exist for it.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'clinic_member';

COMMIT;

BEGIN;

-- 2. Create the member role row if it is not there yet.
INSERT INTO "roles" ("id", "key", "name", "description", "is_system", "created_at", "updated_at")
SELECT gen_random_uuid(), 'clinic_member', 'Clinic member', 'Staff account with full clinical and operational access', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "key" = 'clinic_member');

-- 3. Preserve the human label before the role row disappears.
UPDATE "clinic_memberships" AS m
SET "job_title" = CASE r."key"::text
    WHEN 'clinic_admin' THEN 'Administrator'
    WHEN 'doctor' THEN 'Doctor'
    WHEN 'nurse' THEN 'Nurse'
    ELSE m."job_title"
  END
FROM "roles" AS r
WHERE m."role_id" = r."id"
  AND r."key" IN ('clinic_admin', 'doctor', 'nurse')
  AND (m."job_title" IS NULL OR btrim(m."job_title") = '');

-- 4. Re-point every legacy membership at the member role.
UPDATE "clinic_memberships" AS m
SET "role_id" = (SELECT "id" FROM "roles" WHERE "key" = 'clinic_member')
WHERE m."role_id" IN (
  SELECT "id" FROM "roles" WHERE "key" IN ('clinic_admin', 'doctor', 'nurse')
);

-- 5. Drop the obsolete role rows (role_permissions cascade with them).
DELETE FROM "role_permissions"
WHERE "role_id" IN (
  SELECT "id" FROM "roles" WHERE "key" IN ('clinic_admin', 'doctor', 'nurse')
);

DELETE FROM "roles"
WHERE "key" IN ('clinic_admin', 'doctor', 'nurse');

-- 6. Rebuild the enum so the removed values no longer type-check.
ALTER TYPE "Role" RENAME TO "Role_legacy";

CREATE TYPE "Role" AS ENUM ('super_admin', 'clinic_owner', 'clinic_member');

ALTER TABLE "roles"
  ALTER COLUMN "key" TYPE "Role" USING ("key"::text::"Role");

DROP TYPE "Role_legacy";

COMMIT;
