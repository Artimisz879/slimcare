-- CreateEnum
CREATE TYPE "ActivityCategory" AS ENUM ('walking', 'stretching', 'low_impact', 'mobility', 'home');

-- CreateEnum
CREATE TYPE "ActivityDifficulty" AS ENUM ('gentle', 'easy', 'moderate');

-- CreateEnum
CREATE TYPE "PatientActivityStatus" AS ENUM ('planned', 'completed', 'skipped');

-- CreateTable
CREATE TABLE "patient_activities" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "activity_key" TEXT NOT NULL,
    "activity_name" TEXT NOT NULL,
    "category" "ActivityCategory" NOT NULL,
    "difficulty" "ActivityDifficulty" NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "activity_date" TIMESTAMPTZ(6) NOT NULL,
    "status" "PatientActivityStatus" NOT NULL DEFAULT 'planned',
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "patient_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patient_activities_clinic_id_patient_id_activity_date_idx" ON "patient_activities"("clinic_id", "patient_id", "activity_date");

-- CreateIndex
CREATE INDEX "patient_activities_clinic_id_activity_date_idx" ON "patient_activities"("clinic_id", "activity_date");

-- CreateIndex
CREATE UNIQUE INDEX "patient_activities_clinic_id_patient_id_activity_key_activi_key" ON "patient_activities"("clinic_id", "patient_id", "activity_key", "activity_date");

-- AddForeignKey
ALTER TABLE "patient_activities" ADD CONSTRAINT "patient_activities_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_activities" ADD CONSTRAINT "patient_activities_patient_id_clinic_id_fkey" FOREIGN KEY ("patient_id", "clinic_id") REFERENCES "patients"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;
