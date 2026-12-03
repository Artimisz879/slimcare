import { z } from "zod";

/**
 * Validation at every patient trust boundary. Form values arrive as strings;
 * the service normalises them again (name, phone and ID) before persistence.
 */

const REGISTRATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "REVIEWED",
  "REQUIRES_INFO",
] as const;

const MEDICAL_HISTORY_CATEGORIES = [
  "CONDITION",
  "SURGERY",
  "FAMILY_HISTORY",
  "TREATMENT_HISTORY",
  "OTHER",
] as const;

const ALLERGY_SEVERITIES = ["MILD", "MODERATE", "SEVERE", "UNKNOWN"] as const;


const blank = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

function isDateOnly(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const optionalText = (max: number) =>
  z.preprocess(blank, z.string().trim().max(max).optional());

const optionalDate = z.preprocess(
  blank,
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
    .refine(isDateOnly, "Choose a valid date.")
    .optional(),
);

const optionalEmail = z.preprocess(
  blank,
  z
    .string()
    .trim()
    .max(254)
    .refine(
      (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Enter a valid email address.",
    )
    .optional(),
);

const phoneField = z
  .string()
  .trim()
  .min(8, "Enter a valid phone number.")
  .max(40, "Enter a valid phone number.")
  .regex(/^[0-9+()\-\s]{8,40}$/, "Enter a valid phone number.");

const idTypeField = z.enum(["nric", "passport", "other"]);
const genderField = z.enum(["male", "female", "other", "undisclosed"]);

// ----- Directory -----------------------------------------------------------

export const PATIENT_DIRECTORY_PAGE_SIZES = [10, 25, 50] as const;

export const patientDirectoryQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z
    .union([z.enum(REGISTRATION_STATUSES), z.literal("")])
    .default(""),
  archived: z.enum(["active", "archived"]).default("active"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine(
      (value) =>
        (PATIENT_DIRECTORY_PAGE_SIZES as readonly number[]).includes(value),
      "Choose a valid page size.",
    )
    .default(10),
  sort: z
    .enum(["code", "name", "phone", "registered", "status"])
    .default("registered"),
  dir: z.enum(["asc", "desc"]).default("desc"),
});

export type PatientDirectoryQuery = z.infer<typeof patientDirectoryQuerySchema>;

// ----- Manual patient creation (walk-ins) ---------------------------------

export const createPatientSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the patient's full name.")
    .max(120, "Use at most 120 characters."),
  idType: idTypeField,
  idNumber: z
    .string()
    .trim()
    .min(5, "Enter the identification number.")
    .max(40, "Use at most 40 characters."),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
    .refine(isDateOnly, "Choose a valid date."),
  gender: genderField,
  phone: phoneField,
  email: optionalEmail,
  addressLine1: z
    .string()
    .trim()
    .min(1, "Enter the first address line.")
    .max(160, "Use at most 160 characters."),
  addressLine2: optionalText(160),
  city: z
    .string()
    .trim()
    .min(1, "Enter the city.")
    .max(80, "Use at most 80 characters."),
  state: z
    .string()
    .trim()
    .min(1, "Enter the state.")
    .max(80, "Use at most 80 characters."),
  postcode: optionalText(20),
  preferredLanguage: optionalText(40),
});

export type CreatePatientInput = z.infer<typeof createPatientSchema>;

// ----- Personal information editing ---------------------------------------

export const personalInfoSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the patient's full name.")
    .max(120, "Use at most 120 characters."),
  idType: z.preprocess(blank, idTypeField.optional()),
  idNumber: optionalText(40),
  dateOfBirth: optionalDate,
  gender: z.preprocess(blank, genderField.optional()),
  phone: z.preprocess(blank, phoneField.optional()),
  email: optionalEmail,
  addressLine1: optionalText(160),
  addressLine2: optionalText(160),
  city: optionalText(80),
  state: optionalText(80),
  postcode: optionalText(20),
  preferredLanguage: optionalText(40),
});

export type PersonalInfoInput = z.infer<typeof personalInfoSchema>;

// ----- Archive -------------------------------------------------------------

export const archivePatientSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Give a short reason (at least 5 characters).")
    .max(500, "Use at most 500 characters."),
});

// ----- Medical history -----------------------------------------------------

export const medicalHistorySchema = z.object({
  category: z.enum(MEDICAL_HISTORY_CATEGORIES),
  title: z
    .string()
    .trim()
    .min(1, "Enter a condition or history item.")
    .max(200, "Use at most 200 characters."),
  details: optionalText(1_000),
  onsetDate: optionalDate,
  isCurrent: z.boolean().default(true),
});

export type MedicalHistoryInput = z.infer<typeof medicalHistorySchema>;

export const allergySchema = z.object({
  allergen: z
    .string()
    .trim()
    .min(1, "Enter the allergen.")
    .max(120, "Use at most 120 characters."),
  reaction: optionalText(300),
  severity: z.enum(ALLERGY_SEVERITIES).default("UNKNOWN"),
  notedAt: optionalDate,
  notes: optionalText(500),
  isActive: z.boolean().default(true),
});

export type AllergyInput = z.infer<typeof allergySchema>;

export const medicationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter the medication name.")
    .max(160, "Use at most 160 characters."),
  dosage: optionalText(80),
  frequency: optionalText(80),
  route: optionalText(80),
  startedAt: optionalDate,
  endedAt: optionalDate,
  isCurrent: z.boolean().default(true),
  notes: optionalText(500),
});

export type MedicationInput = z.infer<typeof medicationSchema>;

// ----- Server action envelopes --------------------------------------------

export const clinicSlugSchema = z.string().trim().min(1).max(80);
export const patientIdSchema = z.string().uuid("Invalid patient.");
export const recordIdSchema = z.string().uuid("Invalid record.");

export const createPatientActionSchema = createPatientSchema.extend({
  clinicSlug: clinicSlugSchema,
});

export const updatePersonalInfoActionSchema = personalInfoSchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});

export const archivePatientActionSchema = archivePatientSchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});

export const medicalHistoryActionSchema = medicalHistorySchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});

export const allergyActionSchema = allergySchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});

export const medicationActionSchema = medicationSchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});

export const archiveMedicalRecordSchema = z.object({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
  recordId: recordIdSchema,
});
