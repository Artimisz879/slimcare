import { z } from "zod";
import {
  HEIGHT_UNITS,
  WEIGHT_UNITS,
  normaliseMeasurement,
  type HeightUnit,
  type WeightUnit,
} from "./measurement";

/**
 * Boundary validation for progress measurements. Values arrive as strings from
 * a Server Action; the schema normalises them to numbers and the service
 * re-runs the unit conversion before anything is persisted.
 */

const blank = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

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

const optionalText = (max: number) =>
  z.preprocess(blank, z.string().trim().max(max).optional());

function isDateOnly(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const measurementDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid measurement date.")
  .refine(isDateOnly, "Choose a valid measurement date.");

export const measurementSchema = z
  .object({
    measuredAt: measurementDateSchema,
    weight: optionalDecimal,
    weightUnit: z.enum(WEIGHT_UNITS).default("kg"),
    height: optionalDecimal,
    heightUnit: z.enum(HEIGHT_UNITS).default("cm"),
    waistCm: optionalDecimal,
    systolic: optionalInteger,
    diastolic: optionalInteger,
    note: optionalText(1_000),
  })
  .superRefine((input, ctx) => {
    const result = normaliseMeasurement({
      measuredAt: input.measuredAt,
      weight: input.weight,
      weightUnit: input.weightUnit as WeightUnit,
      height: input.height,
      heightUnit: input.heightUnit as HeightUnit,
      waistCm: input.waistCm,
      systolic: input.systolic,
      diastolic: input.diastolic,
      note: input.note,
    });
    for (const [field, message] of Object.entries(result.fieldErrors)) {
      ctx.addIssue({
        code: "custom",
        path: [field === "form" ? "weight" : field],
        message,
      });
    }
  });

export type MeasurementInput = z.infer<typeof measurementSchema>;

export const clinicSlugSchema = z.string().trim().min(1).max(80);
export const patientIdSchema = z.string().uuid("Invalid patient.");

export const recordMeasurementActionSchema = measurementSchema.extend({
  clinicSlug: clinicSlugSchema,
  patientId: patientIdSchema,
});
