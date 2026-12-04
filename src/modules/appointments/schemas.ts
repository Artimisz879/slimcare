import { z } from "zod";

const APPOINTMENT_TYPES = ["INITIAL", "FOLLOW_UP", "CONSULTATION", "OTHER"] as const;

export const appointmentCreateSchema = z.object({
  clinicSlug: z.string().trim().min(1).max(80),
  patientId: z.string().uuid("Choose a patient."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date."),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Choose a valid time."),
  durationMinutes: z.coerce.number().int().min(10).max(240).default(30),
  appointmentType: z.enum(APPOINTMENT_TYPES).default("CONSULTATION"),
  reason: z.string().trim().max(200).optional().default(""),
  location: z.string().trim().max(160).optional().default(""),
});

export const appointmentCancelSchema = z.object({
  clinicSlug: z.string().trim().min(1).max(80),
  appointmentId: z.string().uuid("Missing appointment."),
  reason: z.string().trim().max(200).optional().default(""),
});

export type AppointmentCreateInput = z.infer<typeof appointmentCreateSchema>;
