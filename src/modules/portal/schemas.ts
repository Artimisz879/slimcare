import { z } from "zod";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { normalizePhoneMY } from "@/modules/intake/duplicate";

/**
 * Portal boundary validation. Phone numbers are normalised with the same
 * Malaysia-first helper used by intake duplicate detection so the account
 * username always matches the phone stored on the patient record.
 */

export const patientPhoneSchema = z
  .string()
  .trim()
  .min(7, "Enter your phone number.")
  .max(30, "Phone number is too long.")
  .refine((value) => normalizePhoneMY(value) !== null, "Enter a valid phone number.");

export const patientPasswordSchema = z
  .string()
  .min(
    MIN_PASSWORD_LENGTH,
    `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  )
  .max(
    MAX_PASSWORD_LENGTH,
    `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
  )
  .refine((value) => /\S/.test(value), "Password cannot be only whitespace.");

export const patientLoginSchema = z.object({
  phone: patientPhoneSchema,
  password: z.string().min(1, "Enter your password.").max(MAX_PASSWORD_LENGTH),
});

export const patientAccountCreateSchema = z
  .object({
    submissionId: z.string().uuid("This registration could not be found."),
    phone: patientPhoneSchema,
    password: patientPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const patientPasswordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password: patientPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

function numericFromInput(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") {
    return undefined;
  }
  if (!/^[0-9]+(\.[0-9]+)?$/.test(trimmed)) {
    return value;
  }
  return Number(trimmed);
}

const optionalDecimal = z.preprocess(
  numericFromInput,
  z
    .number({ error: "Enter a valid number." })
    .finite("Enter a valid number.")
    .positive("Enter a positive number.")
    .max(10_000, "Value is out of range.")
    .optional(),
);

const optionalInteger = z.preprocess(
  numericFromInput,
  z
    .number({ error: "Enter a whole number." })
    .int("Enter a whole number.")
    .positive("Enter a positive number.")
    .max(10_000, "Value is out of range.")
    .optional(),
);

const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().max(1_000, "Note is too long.").optional(),
);

/** Weight is required: the daily check-in exists mainly to track weight. */
export const patientDailyUpdateSchema = z.object({
  weight: z.preprocess(
    numericFromInput,
    z
      .number({ error: "Enter your weight in kg." })
      .finite("Enter a valid weight.")
      .positive("Enter a valid weight.")
      .max(400, "Weight is out of range."),
  ),
  waistCm: optionalDecimal,
  systolic: optionalInteger,
  diastolic: optionalInteger,
  note: optionalText,
});

/**
 * Goal weight is a personal tracking target. Blank input is only valid with
 * the explicit "clear" intent so an empty form cannot silently wipe a goal.
 */
export const patientGoalSchema = z.object({
  goalWeight: optionalDecimal,
  intent: z.enum(["set", "clear"]).default("set"),
});

export type PatientLoginInput = z.infer<typeof patientLoginSchema>;
export type PatientAccountCreateInput = z.infer<typeof patientAccountCreateSchema>;
export type PatientDailyUpdateInput = z.infer<typeof patientDailyUpdateSchema>;
