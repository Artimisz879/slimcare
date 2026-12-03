-- AlterTable
ALTER TABLE "form_submissions" ADD COLUMN     "duplicate_candidate_patient_id" UUID,
ADD COLUMN     "duplicate_match_type" TEXT;

-- CreateIndex
CREATE INDEX "form_submissions_clinic_id_duplicate_review_required_idx" ON "form_submissions"("clinic_id", "duplicate_review_required");

-- CreateIndex
CREATE INDEX "form_submissions_duplicate_candidate_patient_id_idx" ON "form_submissions"("duplicate_candidate_patient_id");

-- AddForeignKey
ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_duplicate_candidate_patient_id_fkey" FOREIGN KEY ("duplicate_candidate_patient_id") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Phase 3A backfill: seed the default patient intake form for clinics that do
-- not have one. New clinics are seeded by the intake module inside the clinic
-- creation transaction; this block covers clinics created before the module.
--
-- The default form is published because the public registration page needs a
-- frozen version to render. Its settings carry the consent notice text and
-- version so every submission can store a consent snapshot.
-- ---------------------------------------------------------------------------
DO $backfill$
DECLARE
  clinic_row RECORD;
  owner_id UUID;
  form_id UUID;
  version_id UUID;
  settings_json JSONB;
BEGIN
  FOR clinic_row IN
    SELECT c.id, c.name
    FROM clinics c
    WHERE c.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM intake_forms f
        WHERE f.clinic_id = c.id AND f.deleted_at IS NULL
      )
  LOOP
    SELECT cm.user_id INTO owner_id
    FROM clinic_memberships cm
    JOIN roles r ON r.id = cm.role_id
    WHERE cm.clinic_id = clinic_row.id
      AND cm.status = 'active'
      AND cm.deleted_at IS NULL
      AND r.key = 'clinic_owner'
    ORDER BY cm.created_at ASC
    LIMIT 1;

    IF owner_id IS NULL THEN
      SELECT cm.user_id INTO owner_id
      FROM clinic_memberships cm
      WHERE cm.clinic_id = clinic_row.id
        AND cm.status = 'active'
        AND cm.deleted_at IS NULL
      ORDER BY cm.created_at ASC
      LIMIT 1;
    END IF;

    IF owner_id IS NULL THEN
      CONTINUE;
    END IF;

    form_id := gen_random_uuid();
    version_id := gen_random_uuid();

    settings_json := $settings${
      "seededDefault": true,
      "sections": [
        {"key": "personal", "title": "About you", "description": "Used to identify you and contact you about your visit."},
        {"key": "measurements", "title": "Measurements", "description": "Height, weight and waist measurements you already know. Clinic staff can update these later."},
        {"key": "medical", "title": "Medical information", "description": "Patient-reported information for the clinic to organise. This form does not provide a diagnosis or treatment advice."},
        {"key": "additional", "title": "Your goals", "description": "What you would like the clinic to help with."},
        {"key": "consent", "title": "Privacy and consent", "description": "Please read the privacy notice and confirm your consent before submitting."}
      ],
      "consent": {
        "noticeVersion": "2026-12-03-v1",
        "title": "Privacy notice and consent",
        "purpose": "Registration and clinic care",
        "text": "SlimCare collects the information you enter on this form so the clinic can register you, organise your record and support your care. The information is stored in the clinic workspace and is available only to authorised clinic staff. You may ask the clinic to access or correct your information. Required fields are needed to register; optional fields may be left blank. This summary is not legal advice. Ask the clinic for its full privacy notice."
      }
    }$settings$::jsonb;

    INSERT INTO intake_forms (
      id, clinic_id, name, description, status, is_template,
      created_by_id, created_at, updated_at
    ) VALUES (
      form_id, clinic_row.id, 'Patient intake',
      'Default registration questionnaire for new patients.', 'published', true,
      owner_id, now(), now()
    );

    INSERT INTO intake_form_versions (
      id, clinic_id, form_id, version_no, status, title, description,
      settings, checksum, published_at, published_by_id, created_by_id,
      created_at, updated_at
    ) VALUES (
      version_id, clinic_row.id, form_id, 1, 'published', 'Patient intake',
      'Default registration questionnaire for new patients.',
      settings_json, NULL, now(), owner_id, owner_id, now(), now()
    );

    INSERT INTO intake_form_fields (
      id, clinic_id, version_id, field_key, field_type, label, description,
      placeholder, required, display_order, validation, options, visibility,
      section_key, is_sensitive, created_at, updated_at
    ) VALUES
      (gen_random_uuid(), clinic_row.id, version_id, 'full_name', 'short_text', 'Full name', NULL, 'As shown on your identification', true, 10, $v$ {"minLength": 2, "maxLength": 120} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'id_type', 'dropdown', 'Identification type', 'Choose the document you will bring to the clinic.', NULL, true, 20, NULL, $v$ [{"value": "nric", "label": "NRIC (MyKad or MyKid)"}, {"value": "passport", "label": "Passport"}, {"value": "other", "label": "Other identification"}] $v$::jsonb, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'id_number', 'short_text', 'Identification number', 'Used to match your clinic record and avoid duplicates. Bring the document to your visit.', NULL, true, 30, $v$ {"minLength": 5, "maxLength": 40} $v$::jsonb, NULL, NULL, 'personal', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'date_of_birth', 'date', 'Date of birth', NULL, NULL, true, 40, $v$ {"minDate": "1900-01-01", "maxDate": "today"} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'gender', 'single_select', 'Gender', 'Collected only where it is clinically relevant.', NULL, true, 50, NULL, $v$ [{"value": "male", "label": "Male"}, {"value": "female", "label": "Female"}, {"value": "other", "label": "Other"}, {"value": "undisclosed", "label": "Prefer not to say"}] $v$::jsonb, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'phone', 'short_text', 'Phone number', 'Include the country code if you are not in Malaysia.', 'e.g. +60 12-345 6789', true, 60, $v$ {"format": "phone", "minLength": 8, "maxLength": 20} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'email', 'short_text', 'Email address', 'Optional. The clinic may use it for appointment reminders.', NULL, false, 70, $v$ {"format": "email", "maxLength": 254} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'address_line1', 'short_text', 'Address line 1', NULL, NULL, true, 80, $v$ {"maxLength": 160} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'address_line2', 'short_text', 'Address line 2', 'Optional.', NULL, false, 90, $v$ {"maxLength": 160} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'city', 'short_text', 'City', NULL, NULL, true, 100, $v$ {"maxLength": 80} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'state', 'short_text', 'State', NULL, NULL, true, 110, $v$ {"maxLength": 80} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'postcode', 'short_text', 'Postcode', NULL, NULL, true, 120, $v$ {"minLength": 5, "maxLength": 10} $v$::jsonb, NULL, NULL, 'personal', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'height_cm', 'number', 'Height (cm)', NULL, 'e.g. 165', true, 130, $v$ {"min": 50, "max": 250} $v$::jsonb, NULL, NULL, 'measurements', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'weight_kg', 'number', 'Current weight (kg)', NULL, 'e.g. 70.5', true, 140, $v$ {"min": 20, "max": 400} $v$::jsonb, NULL, NULL, 'measurements', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'waist_cm', 'number', 'Waist (cm)', 'Optional.', 'e.g. 80', false, 150, $v$ {"min": 30, "max": 250} $v$::jsonb, NULL, NULL, 'measurements', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'medical_conditions', 'long_text', 'Existing medical conditions', 'Include any condition a clinician should know about. Leave blank if none.', NULL, false, 160, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'allergies', 'long_text', 'Known allergies', 'Include medicine, food or other allergies. Leave blank if none.', NULL, false, 170, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'medications', 'long_text', 'Current medication', 'List medicines you currently take. Leave blank if none.', NULL, false, 180, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'family_history', 'long_text', 'Relevant family medical history', 'Optional.', NULL, false, 190, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'previous_history', 'long_text', 'Previous medical history', 'Optional. Include past conditions or procedures.', NULL, false, 200, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'previous_treatment', 'long_text', 'Previous treatment history', 'Optional. Include previous weight management programmes or treatments.', NULL, false, 210, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'pregnancy_status', 'single_select', 'Pregnancy or breastfeeding status', 'Optional. Shared only so the clinic can organise your record safely.', NULL, false, 220, NULL, $v$ [{"value": "not_applicable", "label": "Not applicable"}, {"value": "pregnant", "label": "Pregnant"}, {"value": "breastfeeding", "label": "Breastfeeding"}, {"value": "trying_to_conceive", "label": "Trying to conceive"}, {"value": "prefer_not_to_say", "label": "Prefer not to say"}] $v$::jsonb, NULL, 'medical', true, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'goals', 'long_text', 'What are your goals?', 'Tell the clinic what you would like help with.', NULL, true, 230, $v$ {"minLength": 1, "maxLength": 2000} $v$::jsonb, NULL, NULL, 'additional', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'previous_attempts', 'long_text', 'Previous weight management attempts', 'Optional.', NULL, false, 240, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'additional', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'other_notes', 'long_text', 'Anything else the clinic should know?', 'Optional.', NULL, false, 250, $v$ {"maxLength": 2000} $v$::jsonb, NULL, NULL, 'additional', false, now(), now()),
      (gen_random_uuid(), clinic_row.id, version_id, 'privacy_consent', 'checkbox', 'I have read the privacy notice and consent to the clinic collecting and processing my personal and health information for registration and care.', 'Required to submit this form.', NULL, true, 260, $v$ {"mustBeTrue": true} $v$::jsonb, NULL, NULL, 'consent', false, now(), now());

    UPDATE intake_form_versions
    SET checksum = encode(
      sha256(convert_to(
        coalesce((
          SELECT string_agg(f.field_key || ':' || f.field_type::text || ':' || f.label, '|' ORDER BY f.display_order)
          FROM intake_form_fields f
          WHERE f.version_id = intake_form_versions.id
        ), ''),
        'UTF8'
      )),
      'hex'
    )
    WHERE id = version_id;

    UPDATE intake_forms
    SET published_version_id = version_id, updated_at = now()
    WHERE id = form_id;
  END LOOP;
END
$backfill$;
