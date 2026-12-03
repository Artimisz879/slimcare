import { z } from "zod";
import { Role } from "@/generated/prisma/enums";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .optional()
  .default("")
  .refine(
    (value) => value === "" || z.string().email().safeParse(value).success,
    "Enter a valid email address.",
  );

const optionalPhone = z
  .string()
  .trim()
  .max(40)
  .optional()
  .default("")
  .refine(
    (value) => value === "" || /^[0-9+()\-\s]{6,40}$/.test(value),
    "Enter a valid phone number.",
  );

const optionalWebsite = z
  .string()
  .trim()
  .max(200)
  .optional()
  .default("")
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Enter a URL starting with http:// or https://.",
  );

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .trim()
  .min(1, "Choose a timezone.")
  .max(64)
  .refine(isValidTimezone, "Choose a valid IANA timezone.");

export const clinicSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(63, "Use at most 63 characters.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single hyphens only.",
  )
  .refine(
    (value) =>
      ![
        "admin",
        "api",
        "app",
        "platform",
        "register",
        "login",
        "account",
        "settings",
      ].includes(value),
    "That slug is reserved.",
  );

export const brandColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid hex colour.");

export const clinicProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Clinic name is required.")
    .max(120, "Clinic name is too long."),
  legalName: optionalText(160),
  registrationNo: optionalText(60),
  email: optionalEmail,
  phone: optionalPhone,
  website: optionalWebsite,
  addressLine1: optionalText(160),
  addressLine2: optionalText(160),
  city: optionalText(80),
  state: optionalText(80),
  postcode: optionalText(20),
  timezone: timezoneSchema,
  brandColor: brandColorSchema.default("#0d9488"),
});

export const createClinicSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Clinic name is required.")
    .max(120, "Clinic name is too long."),
  slug: clinicSlugSchema,
  timezone: timezoneSchema.default("Asia/Kuala_Lumpur"),
  ownerFullName: z
    .string()
    .trim()
    .min(2, "Owner name is required.")
    .max(120, "Owner name is too long."),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid owner email.").max(254),
  ownerPassword: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    )
    .max(MAX_PASSWORD_LENGTH),
});

export const createStaffSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Staff name is required.")
    .max(120, "Staff name is too long."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    )
    .max(MAX_PASSWORD_LENGTH),
  role: z.enum(["CLINIC_ADMIN", "DOCTOR", "NURSE"]),
  jobTitle: optionalText(80),
});

export const updateStaffStatusSchema = z.object({
  membershipId: z.string().uuid("Invalid staff record."),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export const generateRegistrationTokenSchema = z.object({
  label: optionalText(80),
  expiresInDays: z.coerce.number().int().min(1).max(365).default(90),
  maxUses: z.coerce.number().int().min(1).max(1_000_000).default(100_000),
});

export const revokeRegistrationTokenSchema = z.object({
  tokenId: z.string().uuid("Invalid registration link."),
});

export type ClinicProfileInput = z.infer<typeof clinicProfileSchema>;
export type CreateClinicInput = z.infer<typeof createClinicSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffStatusInput = z.infer<typeof updateStaffStatusSchema>;
export type GenerateRegistrationTokenInput = z.infer<
  typeof generateRegistrationTokenSchema
>;

export const STAFF_ROLE_LABELS: Record<string, string> = {
  CLINIC_OWNER: "Clinic owner",
  CLINIC_ADMIN: "Clinic administrator",
  DOCTOR: "Doctor",
  NURSE: "Nurse / assistant",
};

/**
 * Least privilege: owners may create administrators and clinicians; clinic
 * administrators may only create clinicians. Neither can create another owner
 * or a platform super admin (ARCHITECTURE §4).
 */
export function staffRoleOptionsFor(actorRole: string): Array<{
  value: "CLINIC_ADMIN" | "DOCTOR" | "NURSE";
  label: string;
}> {
  const values =
    actorRole === Role.CLINIC_OWNER
      ? (["CLINIC_ADMIN", "DOCTOR", "NURSE"] as const)
      : actorRole === Role.CLINIC_ADMIN
        ? (["DOCTOR", "NURSE"] as const)
        : [];

  return values.map((value) => ({ value, label: STAFF_ROLE_LABELS[value] }));
}

export function canManageStaffRole(
  actorRole: string,
  targetRole: string,
): boolean {
  return staffRoleOptionsFor(actorRole).some(
    (option) => option.value === targetRole,
  );
}
