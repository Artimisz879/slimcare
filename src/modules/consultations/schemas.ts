import { z } from "zod";

/**
 * Validation at every consultation trust boundary.
 *
 * Forms send strings; the service normalises optional values again before
 * persistence. Clinical content is documentation only: no diagnosis or
 * treatment advice is generated anywhere in this module.
 */

const OBSERVATION_TYPES = [
  "SYMPTOM",
  "SIDE_EFFECT",
  "VITAL_SIGN",
  "EXAM_FINDING",
  "OTHER",
] as const;

const OBSERVATION_SEVERITIES = ["MILD", "MODERATE", "SEVERE"] as const;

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

const requiredClinicalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .max(max, `Use at most ${max.toLocaleString("en-MY")} characters.`);

export const consultationObservationSchema = z.object({
  observationType: z.enum(OBSERVATION_TYPES).default("OTHER"),
  description: z
    .string()
    .trim()
    .min(1, "Describe the observation.")
    .max(500, "Use at most 500 characters."),
  severity: z.preprocess(blank, z.enum(OBSERVATION_SEVERITIES).optional()),
});

export type ConsultationObservationInput = z.infer<
  typeof consultationObservationSchema
>;

export const consultationContentSchema = z.object({
  consultationDate: optionalDate,
  clinicalNotes: requiredClinicalText("the clinical notes", 20_000),
  observations: z
    .array(consultationObservationSchema)
    .max(50, "Record at most 50 observations.")
    .default([]),
  assessment: requiredClinicalText("the assessment", 20_000),
  plan: requiredClinicalText("the plan", 20_000),
  followUpRecommendation: optionalText(2_000),
  followUpAt: optionalDate,
});

export type ConsultationContentInput = z.infer<
  typeof consultationContentSchema
>;

export const createConsultationSchema = consultationContentSchema.extend({
  patientId: z.string().uuid("Invalid patient."),
});

export type CreateConsultationInput = z.infer<typeof createConsultationSchema>;

export const amendmentReasonSchema = z
  .string()
  .trim()
  .min(5, "Give a short reason for this amendment (at least 5 characters).")
  .max(1_000, "Use at most 1,000 characters.");

export const amendConsultationSchema = consultationContentSchema
  .omit({ consultationDate: true })
  .extend({
    consultationId: z.string().uuid("Invalid consultation."),
    amendmentReason: amendmentReasonSchema,
  });

export type AmendConsultationInput = z.infer<typeof amendConsultationSchema>;

// ----- Server action envelopes --------------------------------------------

export const clinicSlugSchema = z.string().trim().min(1).max(80);
export const consultationIdSchema = z.string().uuid("Invalid consultation.");

export const createConsultationActionSchema = createConsultationSchema.extend({
  clinicSlug: clinicSlugSchema,
});

export const amendConsultationActionSchema = amendConsultationSchema.extend({
  clinicSlug: clinicSlugSchema,
});
