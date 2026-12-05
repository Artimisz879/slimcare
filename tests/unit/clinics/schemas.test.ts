import { describe, expect, it } from "vitest";
import {
  clinicProfileSchema,
  clinicSlugSchema,
  createStaffSchema,
  generateRegistrationTokenSchema,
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

  it("creates staff with a free-text job title and no role field", () => {
    const parsed = createStaffSchema.parse({
      fullName: "Dr Aminah",
      email: "Aminah@Example.TEST",
      password: "long-enough-password",
      jobTitle: "Doctor",
    });

    expect(parsed.email).toBe("aminah@example.test");
    expect(parsed.jobTitle).toBe("Doctor");
    expect(parsed).not.toHaveProperty("role");
  });

  it("requires a meaningful job title and rejects bad credentials", () => {
    const base = {
      fullName: "Dr Aminah",
      email: "aminah@example.test",
      password: "long-enough-password",
      jobTitle: "Doctor",
    };

    expect(createStaffSchema.safeParse({ ...base, jobTitle: "" }).success).toBe(false);
    expect(createStaffSchema.safeParse({ ...base, jobTitle: "  " }).success).toBe(false);
    expect(createStaffSchema.safeParse({ ...base, jobTitle: undefined }).success).toBe(
      false,
    );
    expect(
      createStaffSchema.safeParse({ ...base, email: "not-an-email" }).success,
    ).toBe(false);
    expect(
      createStaffSchema.safeParse({ ...base, password: "short" }).success,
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
