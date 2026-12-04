-- CreateIndex
CREATE INDEX "notifications_clinic_id_patient_id_created_at_idx" ON "notifications"("clinic_id", "patient_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_clinic_id_patient_id_read_at_idx" ON "notifications"("clinic_id", "patient_id", "read_at");
