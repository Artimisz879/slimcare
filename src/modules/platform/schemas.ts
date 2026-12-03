import { z } from "zod";

export const platformLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const setClinicStatusSchema = z.object({
  clinicId: z.string().uuid("Invalid clinic."),
  intent: z.enum(["SUSPEND", "ACTIVATE"]),
  reason: z.string().trim().max(300).optional().default(""),
});

export type SetClinicStatusInput = z.infer<typeof setClinicStatusSchema>;
