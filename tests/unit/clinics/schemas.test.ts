import { describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import {
  canManageStaffRole,
  clinicProfileSchema,
  clinicSlugSchema,
  createStaffSchema,
  generateRegistrationTokenSchema,
  staffRoleOptionsFor,
  timezoneSchema,
} from "@/modules/clinics/schemas";

describe("clinic schemas", () => {
  it("accepts safe slugs and rejects reserved or malformed ones", () => {
    expect(clinicSlugSchema.parse("Klinik-Sehat-2")).toBe("klinik-sehat-2");
    expect(clinicSlugSchema.safeParse("ab").success).toBe(false);
    expect(clinicSlugSchema.safeParse("Klinik Sehat").success).toBe(false);
    expect(clinicSlugSchema.safeParse("klinik--sehat").success).toBe(false);
    expect(clinicSlugSchema.safeParse("platform").success).toBe(false);
  });

  it("validates IANA timezones", () => {
    expect(timezoneSchema.safeParse("Asia/Kuala_Lumpur").success).toBe(true);
    expect(timezoneSchema.safeParse("UTC").success).toBe(true);
    expect(timezoneSchema.safeParse("Mars/Olympus").success).toBe(false);
  });

  it("allows blank optional clinic profile fields but validates a supplied email", () => {
    const base = {
      name: "Klinik Sehat",
      legalName: "",
      registrationNo: "",
      email: "",
      phone: "",
      website: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      postcode: "",
      timezone: "Asia/Kuala_Lumpur",
      brandColor: "#0d9488",
    };
    expect(clinicProfileSchema.safeParse(base).success).toBe(true);
    expect(
      clinicProfileSchema.safeParse({ ...base, email: "not-an-email" }).success,
    ).toBe(false);
    expect(
      clinicProfileSchema.safeParse({ ...base, website: "ftp://example.com" })
        .success,
    ).toBe(false);
    expect(
      clinicProfileSchema.safeParse({ ...base, brandColor: "teal" }).success,
    ).toBe(false);
  });

  it("restricts staff roles by the actor's role", () => {
    expect(staffRoleOptionsFor(Role.CLINIC_OWNER).map((option) => option.value)).toEqual([
      "CLINIC_ADMIN",
      "DOCTOR",
      "NURSE",
    ]);
    expect(staffRoleOptionsFor(Role.CLINIC_ADMIN).map((option) => option.value)).toEqual([
      "DOCTOR",
      "NURSE",
    ]);
    expect(staffRoleOptionsFor(Role.NURSE)).toEqual([]);
    expect(staffRoleOptionsFor(Role.DOCTOR)).toEqual([]);

    expect(canManageStaffRole(Role.CLINIC_OWNER, "CLINIC_ADMIN")).toBe(true);
    expect(canManageStaffRole(Role.CLINIC_ADMIN, "CLINIC_ADMIN")).toBe(false);
    expect(canManageStaffRole(Role.CLINIC_ADMIN, "DOCTOR")).toBe(true);
    expect(canManageStaffRole(Role.NURSE, "NURSE")).toBe(false);
  });

  it("rejects owner or platform roles in staff creation", () => {
    const base = {
      fullName: "Dr Aminah",
      email: "aminah@example.test",
      password: "long-enough-password",
      jobTitle: "",
    };
    expect(createStaffSchema.safeParse({ ...base, role: "DOCTOR" }).success).toBe(true);
    expect(
      createStaffSchema.safeParse({ ...base, role: "CLINIC_OWNER" }).success,
    ).toBe(false);
    expect(
      createStaffSchema.safeParse({ ...base, role: "SUPER_ADMIN" }).success,
    ).toBe(false);
  });

  it("coerces registration token settings and applies safe defaults", () => {
    const parsed = generateRegistrationTokenSchema.parse({
      label: "",
      expiresInDays: "30",
      maxUses: "500",
    });
    expect(parsed.expiresInDays).toBe(30);
    expect(parsed.maxUses).toBe(500);

    const defaults = generateRegistrationTokenSchema.parse({});
    expect(defaults.expiresInDays).toBe(90);
    expect(defaults.maxUses).toBe(100_000);
    expect(
      generateRegistrationTokenSchema.safeParse({ expiresInDays: "0" }).success,
    ).toBe(false);
  });
});
