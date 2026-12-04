-- CreateEnum
CREATE TYPE "IdentityProvider" AS ENUM ('GOOGLE');

-- CreateTable
CREATE TABLE "patient_identities" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "provider" "IdentityProvider" NOT NULL DEFAULT 'GOOGLE',
    "subject" TEXT NOT NULL,
    "email" TEXT,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "patient_identities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patient_identities_clinic_id_patient_id_idx" ON "patient_identities"("clinic_id", "patient_id");

-- CreateIndex
CREATE INDEX "patient_identities_subject_idx" ON "patient_identities"("subject");

-- CreateIndex
CREATE UNIQUE INDEX "patient_identities_provider_subject_clinic_id_key" ON "patient_identities"("provider", "subject", "clinic_id");

-- AddForeignKey
ALTER TABLE "patient_identities" ADD CONSTRAINT "patient_identities_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_identities" ADD CONSTRAINT "patient_identities_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

