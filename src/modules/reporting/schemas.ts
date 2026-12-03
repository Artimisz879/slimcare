import { z } from "zod";

function isDateOnly(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const reportDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine(isDateOnly, "Choose a valid date.");

export const reportRangeSchema = z
  .object({
    from: reportDateSchema,
    to: reportDateSchema,
  })
  .refine((value) => value.from <= value.to, {
    message: "The start date must be on or before the end date.",
    path: ["from"],
  });

export type ReportRangeInput = z.infer<typeof reportRangeSchema>;

export const patientReportQuerySchema = z.object({
  patientId: z.string().uuid("Invalid patient."),
  from: reportDateSchema.optional(),
  to: reportDateSchema.optional(),
});

export const clinicActivityQuerySchema = reportRangeSchema;

export function defaultReportRange(now = new Date()): { from: string; to: string } {
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 29);
  const format = (date: Date) => date.toISOString().slice(0, 10);
  return { from: format(start), to: format(end) };
}

/** Converts a date-only range into a half-open UTC interval. */
export function rangeToInterval(
  from: string,
  to: string,
): { start: Date; endExclusive: Date } {
  const start = new Date(`${from}T00:00:00.000Z`);
  const endExclusive = new Date(`${to}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  return { start, endExclusive };
}
