import { createHash } from "node:crypto";
import { FormFieldType, FormVersionStatus, IntakeFormStatus } from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import type {
  ConsentNotice,
  DefaultFormDefinition,
  FieldDefinition,
  SectionDefinition,
} from "./form-types";

export type {
  ConsentNotice,
  DefaultFormDefinition,
  FieldDefinition,
  FieldOption,
  FieldValidation,
  SectionDefinition,
} from "./form-types";

/**
 * Canonical default patient intake form.
 *
 * This definition is the single source for the form a clinic receives at
 * creation time. The published version freezes labels, options, validation and
 * the privacy notice text so later edits cannot rewrite historical answers
 * (ARCHITECTURE §7).
 */

export const DEFAULT_CONSENT_NOTICE: ConsentNotice = {
  noticeVersion: "2026-12-03-v1",
  title: "Privacy notice and consent",
  purpose: "Registration and clinic care",
  text: "SlimCare collects the information you enter on this form so the clinic can register you, organise your record and support your care. The information is stored in the clinic workspace and is available only to authorised clinic staff. You may ask the clinic to access or correct your information. Required fields are needed to register; optional fields may be left blank. This summary is not legal advice. Ask the clinic for its full privacy notice.",
};

export const DEFAULT_FORM_SECTIONS: SectionDefinition[] = [
  {
    key: "personal",
    title: "About you",
    description: "Used to identify you and contact you about your visit.",
  },
  {
    key: "measurements",
    title: "Measurements",
    description:
      "Height, weight and waist measurements you already know. Clinic staff can update these later.",
  },
  {
    key: "medical",
    title: "Medical information",
    description:
      "Patient-reported information for the clinic to organise. This form does not provide a diagnosis or treatment advice.",
  },
  {
    key: "additional",
    title: "Your goals",
    description: "What you would like the clinic to help with.",
  },
  {
    key: "consent",
    title: "Privacy and consent",
    description: "Please read the privacy notice and confirm your consent before submitting.",
  },
];

const F = FormFieldType;

export const DEFAULT_FORM_FIELDS: FieldDefinition[] = [
  {
    fieldKey: "full_name",
    fieldType: F.SHORT_TEXT,
    label: "Full name",
    placeholder: "As shown on your identification",
    required: true,
    displayOrder: 10,
    validation: { minLength: 2, maxLength: 120 },
    sectionKey: "personal",
  },
  {
    fieldKey: "id_type",
    fieldType: F.DROPDOWN,
    label: "Identification type",
    description: "Choose the document you will bring to the clinic.",
    required: true,
    displayOrder: 20,
    options: [
      { value: "nric", label: "NRIC (MyKad or MyKid)" },
      { value: "passport", label: "Passport" },
      { value: "other", label: "Other identification" },
    ],
    sectionKey: "personal",
  },
  {
    fieldKey: "id_number",
    fieldType: F.SHORT_TEXT,
    label: "Identification number",
    description:
      "Used to match your clinic record and avoid duplicates. Bring the document to your visit.",
    required: true,
    displayOrder: 30,
    validation: { minLength: 5, maxLength: 40 },
    sectionKey: "personal",
    isSensitive: true,
  },
  {
    fieldKey: "date_of_birth",
    fieldType: F.DATE,
    label: "Date of birth",
    required: true,
    displayOrder: 40,
    validation: { minDate: "1900-01-01", maxDate: "today" },
    sectionKey: "personal",
  },
  {
    fieldKey: "gender",
    fieldType: F.SINGLE_SELECT,
    label: "Gender",
    description: "Collected only where it is clinically relevant.",
    required: true,
    displayOrder: 50,
    options: [
      { value: "male", label: "Male" },
      { value: "female", label: "Female" },
      { value: "other", label: "Other" },
      { value: "undisclosed", label: "Prefer not to say" },
    ],
    sectionKey: "personal",
  },
  {
    fieldKey: "phone",
    fieldType: F.SHORT_TEXT,
    label: "Phone number",
    description: "Include the country code if you are not in Malaysia.",
    placeholder: "e.g. +60 12-345 6789",
    required: true,
    displayOrder: 60,
    validation: { format: "phone", minLength: 8, maxLength: 20 },
    sectionKey: "personal",
  },
  {
    fieldKey: "email",
    fieldType: F.SHORT_TEXT,
    label: "Email address",
    description: "Optional. The clinic may use it for appointment reminders.",
    required: false,
    displayOrder: 70,
    validation: { format: "email", maxLength: 254 },
    sectionKey: "personal",
  },
  {
    fieldKey: "address_line1",
    fieldType: F.SHORT_TEXT,
    label: "Address line 1",
    required: true,
    displayOrder: 80,
    validation: { maxLength: 160 },
    sectionKey: "personal",
  },
  {
    fieldKey: "address_line2",
    fieldType: F.SHORT_TEXT,
    label: "Address line 2",
    description: "Optional.",
    required: false,
    displayOrder: 90,
    validation: { maxLength: 160 },
    sectionKey: "personal",
  },
  {
    fieldKey: "city",
    fieldType: F.SHORT_TEXT,
    label: "City",
    required: true,
    displayOrder: 100,
    validation: { maxLength: 80 },
    sectionKey: "personal",
  },
  {
    fieldKey: "state",
    fieldType: F.SHORT_TEXT,
    label: "State",
    required: true,
    displayOrder: 110,
    validation: { maxLength: 80 },
    sectionKey: "personal",
  },
  {
    fieldKey: "postcode",
    fieldType: F.SHORT_TEXT,
    label: "Postcode",
    required: true,
    displayOrder: 120,
    validation: { minLength: 5, maxLength: 10 },
    sectionKey: "personal",
  },
  {
    fieldKey: "height_cm",
    fieldType: F.NUMBER,
    label: "Height (cm)",
    placeholder: "e.g. 165",
    required: true,
    displayOrder: 130,
    validation: { min: 50, max: 250 },
    sectionKey: "measurements",
  },
  {
    fieldKey: "weight_kg",
    fieldType: F.NUMBER,
    label: "Current weight (kg)",
    placeholder: "e.g. 70.5",
    required: true,
    displayOrder: 140,
    validation: { min: 20, max: 400 },
    sectionKey: "measurements",
  },
  {
    fieldKey: "waist_cm",
    fieldType: F.NUMBER,
    label: "Waist (cm)",
    description: "Optional.",
    placeholder: "e.g. 80",
    required: false,
    displayOrder: 150,
    validation: { min: 30, max: 250 },
    sectionKey: "measurements",
  },
  {
    fieldKey: "medical_conditions",
    fieldType: F.LONG_TEXT,
    label: "Existing medical conditions",
    description: "Include any condition a clinician should know about. Leave blank if none.",
    required: false,
    displayOrder: 160,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "allergies",
    fieldType: F.LONG_TEXT,
    label: "Known allergies",
    description: "Include medicine, food or other allergies. Leave blank if none.",
    required: false,
    displayOrder: 170,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "medications",
    fieldType: F.LONG_TEXT,
    label: "Current medication",
    description: "List medicines you currently take. Leave blank if none.",
    required: false,
    displayOrder: 180,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "family_history",
    fieldType: F.LONG_TEXT,
    label: "Relevant family medical history",
    description: "Optional.",
    required: false,
    displayOrder: 190,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "previous_history",
    fieldType: F.LONG_TEXT,
    label: "Previous medical history",
    description: "Optional. Include past conditions or procedures.",
    required: false,
    displayOrder: 200,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "previous_treatment",
    fieldType: F.LONG_TEXT,
    label: "Previous treatment history",
    description: "Optional. Include previous weight management programmes or treatments.",
    required: false,
    displayOrder: 210,
    validation: { maxLength: 2000 },
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "pregnancy_status",
    fieldType: F.SINGLE_SELECT,
    label: "Pregnancy or breastfeeding status",
    description: "Optional. Shared only so the clinic can organise your record safely.",
    required: false,
    displayOrder: 220,
    options: [
      { value: "not_applicable", label: "Not applicable" },
      { value: "pregnant", label: "Pregnant" },
      { value: "breastfeeding", label: "Breastfeeding" },
      { value: "trying_to_conceive", label: "Trying to conceive" },
      { value: "prefer_not_to_say", label: "Prefer not to say" },
    ],
    sectionKey: "medical",
    isSensitive: true,
  },
  {
    fieldKey: "goals",
    fieldType: F.LONG_TEXT,
    label: "What are your goals?",
    description: "Tell the clinic what you would like help with.",
    required: true,
    displayOrder: 230,
    validation: { minLength: 1, maxLength: 2000 },
    sectionKey: "additional",
  },
  {
    fieldKey: "previous_attempts",
    fieldType: F.LONG_TEXT,
    label: "Previous weight management attempts",
    description: "Optional.",
    required: false,
    displayOrder: 240,
    validation: { maxLength: 2000 },
    sectionKey: "additional",
  },
  {
    fieldKey: "other_notes",
    fieldType: F.LONG_TEXT,
    label: "Anything else the clinic should know?",
    description: "Optional.",
    required: false,
    displayOrder: 250,
    validation: { maxLength: 2000 },
    sectionKey: "additional",
  },
  {
    fieldKey: "privacy_consent",
    fieldType: F.CHECKBOX,
    label:
      "I have read the privacy notice and consent to the clinic collecting and processing my personal and health information for registration and care.",
    description: "Required to submit this form.",
    required: true,
    displayOrder: 260,
    validation: { mustBeTrue: true },
    sectionKey: "consent",
  },
];

export const DEFAULT_FORM_DEFINITION: DefaultFormDefinition = {
  name: "Patient intake",
  title: "Patient intake",
  description: "Default registration questionnaire for new patients.",
  sections: DEFAULT_FORM_SECTIONS,
  consent: DEFAULT_CONSENT_NOTICE,
  fields: DEFAULT_FORM_FIELDS,
};

export interface ParsedFormSettings {
  seededDefault: boolean;
  sections: SectionDefinition[];
  consent: ConsentNotice | null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function parseFormSettings(raw: unknown): ParsedFormSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { seededDefault: false, sections: [], consent: null };
  }
  const record = raw as Record<string, unknown>;

  const sections: SectionDefinition[] = Array.isArray(record.sections)
    ? record.sections.flatMap((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return [];
        }
        const section = item as Record<string, unknown>;
        const key = asString(section.key);
        const title = asString(section.title);
        if (!key || !title) {
          return [];
        }
        const description = asString(section.description);
        return [{ key, title, description: description ?? undefined }];
      })
    : [];

  const consentRaw =
    record.consent && typeof record.consent === "object" && !Array.isArray(record.consent)
      ? (record.consent as Record<string, unknown>)
      : null;
  const noticeVersion = asString(consentRaw?.noticeVersion);
  const consentTitle = asString(consentRaw?.title);
  const purpose = asString(consentRaw?.purpose);
  const text = asString(consentRaw?.text);
  const consent =
    consentRaw && noticeVersion && consentTitle && purpose && text
      ? { noticeVersion, title: consentTitle, purpose, text }
      : null;

  return {
    seededDefault: record.seededDefault === true,
    sections,
    consent,
  };
}

export function canonicalFormChecksum(definition: DefaultFormDefinition): string {
  const canonical = {
    name: definition.name,
    title: definition.title,
    sections: definition.sections,
    consent: definition.consent,
    fields: definition.fields.map((field) => ({
      fieldKey: field.fieldKey,
      fieldType: field.fieldType,
      label: field.label,
      required: field.required,
      displayOrder: field.displayOrder,
      validation: field.validation ?? null,
      options: field.options ?? null,
      sectionKey: field.sectionKey,
    })),
  };
  return createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}

/**
 * Seeds the default form as a published immutable version. The clinic owner is
 * recorded as the publisher so the approval trail is never empty. Called inside
 * the clinic creation transaction.
 */
export async function seedDefaultIntakeForm(
  tx: Prisma.TransactionClient,
  input: { clinicId: string; userId: string; now?: Date },
): Promise<{ formId: string; versionId: string; created: boolean }> {
  const now = input.now ?? new Date();
  const existing = await tx.intakeForm.findFirst({
    where: {
      clinicId: input.clinicId,
      name: DEFAULT_FORM_DEFINITION.name,
      deletedAt: null,
    },
    select: { id: true, publishedVersionId: true },
  });

  if (existing) {
    await tx.clinic.update({
      where: { id: input.clinicId },
      data: { defaultIntakeFormId: existing.id },
    });
    return {
      formId: existing.id,
      versionId: existing.publishedVersionId ?? "",
      created: false,
    };
  }

  const settings = {
    seededDefault: true,
    sections: DEFAULT_FORM_DEFINITION.sections,
    consent: DEFAULT_FORM_DEFINITION.consent,
  } as unknown as Prisma.InputJsonValue;

  const form = await tx.intakeForm.create({
    data: {
      clinicId: input.clinicId,
      name: DEFAULT_FORM_DEFINITION.name,
      description: DEFAULT_FORM_DEFINITION.description,
      status: IntakeFormStatus.DRAFT,
      isTemplate: true,
      createdById: input.userId,
    },
  });

  // Create the version as a draft, insert its fields, then publish. Published
  // versions and their fields are protected by database triggers, so fields can
  // never be appended after the version is frozen.
  const version = await tx.intakeFormVersion.create({
    data: {
      clinicId: input.clinicId,
      formId: form.id,
      versionNo: 1,
      status: FormVersionStatus.DRAFT,
      title: DEFAULT_FORM_DEFINITION.title,
      description: DEFAULT_FORM_DEFINITION.description,
      settings,
      checksum: null,
      createdById: input.userId,
    },
  });

  await tx.intakeFormField.createMany({
    data: DEFAULT_FORM_DEFINITION.fields.map((field) => ({
      clinicId: input.clinicId,
      versionId: version.id,
      fieldKey: field.fieldKey,
      fieldType: field.fieldType,
      label: field.label,
      description: field.description ?? null,
      placeholder: field.placeholder ?? null,
      required: field.required,
      displayOrder: field.displayOrder,
      validation: field.validation
        ? (field.validation as Prisma.InputJsonValue)
        : undefined,
      options: field.options
        ? (field.options as unknown as Prisma.InputJsonValue)
        : undefined,
      sectionKey: field.sectionKey,
      isSensitive: field.isSensitive ?? false,
    })),
  });

  const published = await tx.intakeFormVersion.update({
    where: { id: version.id },
    data: {
      status: FormVersionStatus.PUBLISHED,
      checksum: canonicalFormChecksum(DEFAULT_FORM_DEFINITION),
      publishedAt: now,
      publishedById: input.userId,
      updatedAt: now,
    },
    select: { id: true },
  });

  await tx.intakeForm.update({
    where: { id: form.id },
    data: {
      status: IntakeFormStatus.PUBLISHED,
      publishedVersionId: published.id,
      updatedAt: now,
    },
  });

  await tx.clinic.update({
    where: { id: input.clinicId },
    data: { defaultIntakeFormId: form.id },
  });

  return { formId: form.id, versionId: published.id, created: true };
}
