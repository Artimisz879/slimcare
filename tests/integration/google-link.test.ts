import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RegistrationStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { findValidPatientSession } from "@/lib/auth/patient-session";
import {
  GoogleLinkError,
  getGoogleLinkStatus,
  signInWithGoogle,
} from "@/modules/authentication/patient-google";
import { normalizePhoneMY } from "@/modules/intake/duplicate";
import { hashPassword } from "@/lib/auth/password";

/**
 * Google identity binding against the real database.
 *
 * The ID token itself is verified elsewhere (unit tests with a local key set); this
 * suite proves the *account* rules: one identity per patient, no cross-clinic
 * leakage, suspended accounts blocked, and a session that actually works.
 */

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const clinicIds: string[] = [];

let clinicA = "";
let clinicB = "";
let patientA = "";
let patientB = "";

const identity = (subject: string, email = "patient@example.test") => ({
  subject,
  email,
  emailVerified: true,
  name: "Patient Example",
});

async function makeClinic(label: string) {
  const row = await prisma.clinic.create({
    data: {
      name: `Google Lab ${label} ${suffix}`,
      slug: `google-lab-${label}-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
      patientCodePrefix: "GGL",
      nextPatientNumber: 1,
    },
  });
  clinicIds.push(row.id);
  return row.id;
}

async function makePatient(clinicId: string, name: string, phone: string) {
  const row = await prisma.patient.create({
    data: {
      clinicId,
      patientCode: `GGL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      fullName: name,
      normalizedName: name.toLowerCase(),
      phone,
      phoneNormalized: normalizePhoneMY(phone),
      registrationStatus: RegistrationStatus.DRAFT,
      registrationSource: "patient_link",
    },
  });
  return row.id;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  clinicA = await makeClinic("a");
  clinicB = await makeClinic("b");
  patientA = await makePatient(clinicA, "Google Patient A", "0129990001");
  patientB = await makePatient(clinicB, "Google Patient B", "0129990002");
});

afterAll(async () => {
  await prisma.patientIdentity.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patientSession.deleteMany({
    where: { account: { clinicId: { in: clinicIds } } },
  });
  await prisma.patientLoginAccount.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patientConsent.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("google identity linking", () => {
  it("registering with a claim creates the identity, the account and a working session", async () => {
    const subject = `sub-${suffix}-a`;
    const result = await signInWithGoogle({
      identity: identity(subject),
      mode: "register",
      patientId: patientA,
      clinicId: clinicA,
    });

    expect(result.outcome).toBe("registered");
    expect(result.clinicId).toBe(clinicA);

    const session = await findValidPatientSession(result.token);
    expect(session?.patient.id).toBe(patientA);
    expect(session?.clinic.id).toBe(clinicA);

    const stored = await prisma.patientIdentity.findUniqueOrThrow({
      where: {
        provider_subject_clinicId: {
          provider: "GOOGLE",
          subject,
          clinicId: clinicA,
        },
      },
    });
    expect(stored.patientId).toBe(patientA);
    expect(stored.emailVerified).toBe(true);

    const account = await prisma.patientLoginAccount.findFirstOrThrow({
      where: { patientId: patientA },
    });
    // The password column exists but holds a random unusable value.
    expect(account.passwordHash.length).toBeGreaterThan(20);
  });

  it("signs the same identity back in without touching the account", async () => {
    const subject = `sub-${suffix}-a`;
    const before = await prisma.patientLoginAccount.findFirstOrThrow({
      where: { patientId: patientA },
    });
    const result = await signInWithGoogle({ identity: identity(subject), mode: "signin" });
    expect(result.outcome).toBe("signed_in");
    expect(result.accountId).toBe(before.id);

    const after = await prisma.patientLoginAccount.findFirstOrThrow({
      where: { patientId: patientA },
    });
    expect(after.passwordHash).toBe(before.passwordHash);
  });

  it("refuses to bind the same Google account to a second patient", async () => {
    const subject = `sub-${suffix}-a`;
    await expect(
      signInWithGoogle({
        identity: identity(subject),
        mode: "register",
        patientId: patientB,
        clinicId: clinicB,
      }),
    ).rejects.toBeInstanceOf(GoogleLinkError);
  });

  it("refuses to bind a second Google account to an already-linked patient", async () => {
    await expect(
      signInWithGoogle({
        identity: identity(`sub-${suffix}-other`),
        mode: "register",
        patientId: patientA,
        clinicId: clinicA,
      }),
    ).rejects.toMatchObject({ code: "already_linked" });
  });

  it("only answers for the clinic it was claimed for", async () => {
    const subject = `sub-${suffix}-a`;
    await expect(
      signInWithGoogle({
        identity: identity(subject),
        mode: "signin",
        clinicId: clinicB,
      }),
    ).rejects.toBeInstanceOf(GoogleLinkError);
  });

  it("blocks a suspended account instead of issuing a session", async () => {
    const subject = `sub-${suffix}-b`;
    await signInWithGoogle({
      identity: identity(subject, "suspended@example.test"),
      mode: "register",
      patientId: patientB,
      clinicId: clinicB,
    });
    await prisma.patientLoginAccount.updateMany({
      where: { patientId: patientB },
      data: { status: "SUSPENDED" },
    });

    await expect(
      signInWithGoogle({ identity: identity(subject, "suspended@example.test"), mode: "signin" }),
    ).rejects.toMatchObject({ code: "account_suspended" });
  });

  it("reports link status without leaking the subject", async () => {
    expect(await getGoogleLinkStatus(patientA)).toMatchObject({
      linked: true,
      email: "patient@example.test",
    });
    const fresh = await makePatient(clinicA, "Fresh Patient", "0129990003");
    expect(await getGoogleLinkStatus(fresh)).toEqual({ linked: false, email: null });
    await prisma.patient.delete({ where: { id: fresh } });
  });

  it("refuses a claim pointing at a patient from another clinic", async () => {
    await expect(
      signInWithGoogle({
        identity: identity(`sub-${suffix}-cross`),
        mode: "register",
        patientId: patientA,
        clinicId: clinicB,
      }),
    ).rejects.toMatchObject({ code: "patient_not_found" });
  });
});

/**
 * First sign-in by a patient who was registered before Google sign-in existed:
 * the only acceptable proof is a Google-verified email that matches exactly one
 * patient record which already owns an active portal account.
 */
describe("google sign-in by verified email", () => {
  const mailSuffix = "@example-legacy.test";

  async function makeLegacyPatient(
    clinicId: string,
    label: string,
    email: string,
    accountStatus: "ACTIVE" | "SUSPENDED" = "ACTIVE",
  ) {
    const patient = await prisma.patient.create({
      data: {
        clinicId,
        patientCode: `LEG-${label}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        fullName: `Legacy ${label}`,
        normalizedName: `legacy ${label}`.toLowerCase(),
        phone: `01299910${Math.floor(Math.random() * 90) + 10}`,
        phoneNormalized: normalizePhoneMY(`01299910${Math.floor(Math.random() * 90) + 10}`),
        email,
        registrationStatus: RegistrationStatus.SUBMITTED,
        registrationSource: "patient_link",
      },
    });
    await prisma.patientLoginAccount.create({
      data: {
        clinicId,
        patientId: patient.id,
        phone: patient.phone ?? "0129999999",
        phoneNormalized: patient.phoneNormalized ?? `legacy-${patient.id.slice(0, 8)}`,
        email,
        passwordHash: await hashPassword(`unusable-${patient.id}`),
        status: accountStatus,
      },
    });
    return patient.id;
  }

  it("links the account when exactly one patient record carries the verified email", async () => {
    const email = `one${mailSuffix}`;
    const patientId = await makeLegacyPatient(clinicA, "one", email);
    const subject = `sub-${suffix}-legacy-one`;

    const result = await signInWithGoogle({
      identity: identity(subject, email),
      mode: "signin",
    });

    expect(result.outcome).toBe("linked");
    expect(result.patientId).toBe(patientId);
    expect(result.clinicId).toBe(clinicA);

    const stored = await prisma.patientIdentity.findFirstOrThrow({
      where: { subject, clinicId: clinicA },
    });
    expect(stored.patientId).toBe(patientId);

    const session = await findValidPatientSession(result.token);
    expect(session?.patient.id).toBe(patientId);

    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { clinicId: clinicA, patientId, action: "patient.google_linked" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit.summary).toContain("verified email");
    expect(audit.changes).toMatchObject({ mode: "signin", match: "verified_email" });
  });

  it("asks which clinic to open when the email exists at two clinics", async () => {
    const email = `two${mailSuffix}`;
    const patientInA = await makeLegacyPatient(clinicA, "two-a", email);
    const patientInB = await makeLegacyPatient(clinicB, "two-b", email);
    const subject = `sub-${suffix}-legacy-two`;

    const error = await signInWithGoogle({
      identity: identity(subject, email),
      mode: "signin",
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(GoogleLinkError);
    expect(error).toMatchObject({ code: "clinic_choice_required" });
    expect(
      (error as GoogleLinkError).clinics?.map((row) => row.id).sort(),
    ).toEqual([clinicA, clinicB].sort());
    expect(await prisma.patientIdentity.count({ where: { subject } })).toBe(0);

    // The patient picks one clinic; the retry is scoped to it and links the right record.
    const result = await signInWithGoogle({
      identity: identity(subject, email),
      mode: "signin",
      clinicId: clinicB,
    });
    expect(result.clinicId).toBe(clinicB);
    expect(result.patientId).toBe(patientInB);
    expect(result.patientId).not.toBe(patientInA);
  });

  it("refuses an email duplicated inside one clinic", async () => {
    const email = `dup${mailSuffix}`;
    await makeLegacyPatient(clinicA, "dup-1", email);
    await makeLegacyPatient(clinicA, "dup-2", email);

    await expect(
      signInWithGoogle({
        identity: identity(`sub-${suffix}-legacy-dup`, email),
        mode: "signin",
      }),
    ).rejects.toMatchObject({ code: "email_conflict" });
  });

  it("refuses an unverified Google email", async () => {
    const email = `unverified${mailSuffix}`;
    await makeLegacyPatient(clinicA, "unverified", email);

    await expect(
      signInWithGoogle({
        identity: { ...identity(`sub-${suffix}-legacy-unverified`, email), emailVerified: false },
        mode: "signin",
      }),
    ).rejects.toMatchObject({ code: "unverified_email" });
  });

  it("refuses an email no patient record carries", async () => {
    await expect(
      signInWithGoogle({
        identity: identity(`sub-${suffix}-legacy-absent`, `absent${mailSuffix}`),
        mode: "signin",
      }),
    ).rejects.toMatchObject({ code: "account_not_found" });
  });

  it("refuses a suspended portal account even when the email matches", async () => {
    const email = `suspended-legacy${mailSuffix}`;
    await makeLegacyPatient(clinicA, "suspended", email, "SUSPENDED");

    await expect(
      signInWithGoogle({
        identity: identity(`sub-${suffix}-legacy-suspended`, email),
        mode: "signin",
      }),
    ).rejects.toMatchObject({ code: "account_suspended" });
  });
});
