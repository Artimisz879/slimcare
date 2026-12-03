import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  FormSubmissionStatus,
  RegistrationStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { hashPassword } from "@/lib/auth/password";
import { createSession, findValidSession } from "@/lib/auth/session";
import { resolveTenantContext, type TenantContext } from "@/lib/auth/guards";
import { createClinic, createStaff } from "@/modules/clinics/service";
import {
  IntakeSubmissionError,
  getSubmissionDetail,
  listSubmissions,
  resolveDuplicate,
  setSubmissionReviewStatus,
  submitRegistration,
  type SubmitRegistrationResult,
} from "@/modules/intake/service";
import { parseFormSettings } from "@/modules/intake/default-form";

/**
 * Real PostgreSQL coverage for Phase 3A. Every assertion reads the database or
 * the real service result; no mocks, synthetic clinics only.
 */

const PLATFORM_PASSWORD = "Platform-Intake-123";
const OWNER_PASSWORD = "Owner-Intake-123";
const ADMIN_PASSWORD = "Admin-Intake-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const createdClinicIds: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const platformEmail = `intake-platform-${suffix}@example.test`;
let platformUserId = "";
let clinicCounter = 0;

function requireOk<T extends { ok: boolean }>(
  result: T,
): asserts result is T & { ok: true } {
  if (!result.ok) {
    throw new Error(`Expected success, received ${JSON.stringify(result)}`);
  }
}

function tokenFromUrl(url: string): string {
  return new URL(url).pathname.split("/").at(-1) ?? "";
}

interface TestClinic {
  id: string;
  slug: string;
  name: string;
  ownerId: string;
  rawToken: string;
}

async function makeClinic(label: string): Promise<TestClinic> {
  clinicCounter += 1;
  const result = await createClinic(
    {
      name: `Intake ${label} ${suffix}`,
      slug: `intake-${label}-${suffix}-${clinicCounter}`,
      timezone: "Asia/Kuala_Lumpur",
      ownerFullName: `Owner ${label}`,
      ownerEmail: `owner-${label}-${suffix}-${clinicCounter}@example.test`,
      ownerPassword: OWNER_PASSWORD,
    },
    { platformUserId },
  );
  requireOk(result);
  createdClinicIds.push(result.clinic.id);
  createdUserIds.push(result.owner.id);
  createdEmails.push(result.owner.email);
  return {
    id: result.clinic.id,
    slug: result.clinic.slug,
    name: result.clinic.name,
    ownerId: result.owner.id,
    rawToken: tokenFromUrl(result.registrationLink.registrationUrl),
  };
}

async function publishedForm(clinicId: string) {
  const form = await prisma.intakeForm.findFirst({
    where: { clinicId, deletedAt: null },
    include: {
      publishedVersion: {
        include: { fields: { orderBy: { displayOrder: "asc" } } },
      },
    },
  });
  if (!form?.publishedVersion) {
    throw new Error("Expected a published default form");
  }
  return { form, version: form.publishedVersion, fields: form.publishedVersion.fields };
}

function baseValues(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    full_name: "Siti Aminah Binti Ahmad",
    id_type: "nric",
    id_number: "900101-14-5678",
    date_of_birth: "1990-01-01",
    gender: "female",
    phone: "+60 12-345 6789",
    email: `siti-${suffix}@example.test`,
    address_line1: "1 Jalan Contoh",
    address_line2: "Taman Test",
    city: "Kuala Lumpur",
    state: "Wilayah Persekutuan",
    postcode: "50000",
    height_cm: 165.5,
    weight_kg: 70.2,
    waist_cm: 82,
    medical_conditions: "None reported",
    allergies: "None reported",
    medications: "None",
    family_history: "No relevant family history",
    previous_history: "None",
    previous_treatment: "None",
    pregnancy_status: "not_applicable",
    goals: "Lose weight safely with clinic support",
    previous_attempts: "None",
    other_notes: "Synthetic test record",
    privacy_consent: true,
    ...overrides,
  };
}

function buildAnswers(
  fields: Array<{ id: string; fieldKey: string }>,
  overrides: Record<string, unknown> = {},
) {
  const values = baseValues(overrides);
  return fields
    .filter((field) => Object.prototype.hasOwnProperty.call(values, field.fieldKey))
    .map((field) => ({ fieldId: field.id, value: values[field.fieldKey] }));
}

async function ctxFor(
  userId: string,
  clinicId: string,
  slug: string,
): Promise<TenantContext> {
  const session = await createSession({ userId, clinicId, ttlHours: 1 });
  const auth = await findValidSession(session.token);
  if (!auth) {
    throw new Error("Expected a valid session");
  }
  return resolveTenantContext(auth, slug);
}

async function createAdminCtx(clinic: TestClinic, label: string): Promise<TenantContext> {
  const ownerCtx = await ctxFor(clinic.ownerId, clinic.id, clinic.slug);
  const created = await createStaff(ownerCtx, {
    fullName: `Admin ${label}`,
    email: `admin-${label}-${suffix}@example.test`,
    password: ADMIN_PASSWORD,
    role: "CLINIC_ADMIN",
    jobTitle: "Clinic administrator",
  });
  requireOk(created);
  createdUserIds.push(created.staff.userId);
  createdEmails.push(created.staff.email);
  return ctxFor(created.staff.userId, clinic.id, clinic.slug);
}

async function submit(
  clinic: TestClinic,
  overrides: Record<string, unknown> = {},
): Promise<{ result: SubmitRegistrationResult; answers: ReturnType<typeof buildAnswers> }> {
  const { fields } = await publishedForm(clinic.id);
  const answers = buildAnswers(fields, overrides);
  const result = await submitRegistration(clinic.rawToken, answers);
  return { result, answers };
}

async function expectValidationFailure(
  clinic: TestClinic,
  answers: Array<{ fieldId: string; value: unknown }>,
  code: string = "validation",
): Promise<void> {
  try {
    await submitRegistration(clinic.rawToken, answers);
    throw new Error("Expected submission to be rejected");
  } catch (error) {
    expect(error).toBeInstanceOf(IntakeSubmissionError);
    expect((error as IntakeSubmissionError).code).toBe(code);
  }
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  await prisma.roleDefinition.upsert({
    where: { key: "CLINIC_OWNER" },
    update: {},
    create: { key: "CLINIC_OWNER", name: "Clinic owner", isSystem: true },
  });
  const platformUser = await prisma.platformUser.create({
    data: {
      email: platformEmail,
      fullName: "Intake Platform Administrator",
      passwordHash: await hashPassword(PLATFORM_PASSWORD, 4),
      status: "ACTIVE",
    },
  });
  platformUserId = platformUser.id;
});

afterAll(async () => {
  await prisma.formAnswer.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.formSubmission.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.patientConsent.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.patient.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  // Published versions and fields are protected by database triggers. Teardown
  // enables the documented maintenance GUC for this transaction only.
  await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      "SELECT set_config('slimcare.form_history_maintenance', 'on', true)",
    );
    await tx.intakeFormField.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
    await tx.intakeFormVersion.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
    await tx.intakeForm.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
  });
  await prisma.registrationToken.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { clinicId: { in: createdClinicIds } },
        { actorPlatformUserId: platformUserId },
      ],
    },
  });
  await prisma.securityEvent.deleteMany({
    where: {
      OR: [
        { clinicId: { in: createdClinicIds } },
        { actorUserId: { in: createdUserIds } },
        { actorPlatformUserId: platformUserId },
      ],
    },
  });
  await prisma.loginAttempt.deleteMany({
    where: { emailNormalized: { in: [...createdEmails, platformEmail].map((email) => email.toLowerCase()) } },
  });
  await prisma.userSession.deleteMany({
    where: { userId: { in: createdUserIds } },
  });
  await prisma.clinicSetting.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: createdClinicIds } } });
  await prisma.platformUser.deleteMany({ where: { id: platformUserId } });
  await prisma.$disconnect();
});

describe("default intake form", () => {
  it("seeds a published, versioned form with the consent notice and default fields", async () => {
    const clinic = await makeClinic("seed");
    const { form, version, fields } = await publishedForm(clinic.id);

    expect(form.status).toBe("PUBLISHED");
    expect(form.publishedVersionId).toBe(version.id);
    expect(version.status).toBe("PUBLISHED");
    expect(version.versionNo).toBe(1);
    expect(version.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(fields.length).toBeGreaterThanOrEqual(25);

    const keys = fields.map((field) => field.fieldKey);
    expect(keys).toContain("full_name");
    expect(keys).toContain("id_type");
    expect(keys).toContain("id_number");
    expect(keys).toContain("date_of_birth");
    expect(keys).toContain("height_cm");
    expect(keys).toContain("pregnancy_status");
    expect(keys).toContain("privacy_consent");

    const settings = parseFormSettings(version.settings);
    expect(settings.seededDefault).toBe(true);
    expect(settings.sections.map((section) => section.key)).toEqual([
      "personal",
      "measurements",
      "medical",
      "additional",
      "consent",
    ]);
    expect(settings.consent?.noticeVersion).toBe("2026-12-03-v1");
  });
});

describe("public submission pipeline", () => {
  it("creates a patient SC-000001, pins the form version, stores answers, consent and audit", async () => {
    const clinic = await makeClinic("happy");
    const { version } = await publishedForm(clinic.id);
    const { result, answers } = await submit(clinic);

    expect(result.patientCode).toBe("SC-000001");
    expect(result.duplicateReviewRequired).toBe(false);
    expect(result.duplicateMatchType).toBeNull();
    expect(result.submissionId).toBeTruthy();

    const patient = await prisma.patient.findFirst({
      where: { clinicId: clinic.id },
      include: { consents: true, formSubmissions: true },
    });
    expect(patient).not.toBeNull();
    expect(patient?.patientCode).toBe("SC-000001");
    expect(patient?.registrationStatus).toBe(RegistrationStatus.SUBMITTED);
    expect(patient?.normalizedName).toBe("siti aminah binti ahmad");
    expect(patient?.phoneNormalized).toBe("0123456789");

    const submission = await prisma.formSubmission.findUnique({
      where: { id: result.submissionId },
      include: { answers: true },
    });
    expect(submission?.clinicId).toBe(clinic.id);
    expect(submission?.patientId).toBe(patient?.id);
    expect(submission?.formId).toBe(version.formId);
    expect(submission?.formVersionId).toBe(version.id);
    expect(submission?.status).toBe(FormSubmissionStatus.SUBMITTED);
    expect(submission?.submittedAt).not.toBeNull();
    expect(submission?.answers.length).toBe(answers.length);

    const consentSnapshot = submission?.consentSnapshot as
      | { noticeVersion?: string; accepted?: boolean }
      | null;
    expect(consentSnapshot?.noticeVersion).toBe("2026-12-03-v1");
    expect(consentSnapshot?.accepted).toBe(true);

    expect(patient?.consents).toHaveLength(1);
    expect(patient?.consents[0]?.purpose).toBe("PRIVACY_NOTICE");
    expect(patient?.consents[0]?.noticeVersion).toBe("2026-12-03-v1");

    const audits = await prisma.auditLog.findMany({
      where: { clinicId: clinic.id, entityId: result.submissionId },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.map((row) => row.action)).toEqual([
      "intake.submission.draft_created",
      "intake.submission.submitted",
    ]);

    const token = await prisma.registrationToken.findFirst({
      where: { clinicId: clinic.id },
    });
    expect(token?.usedCount).toBe(1);
    expect(token?.lastUsedAt).not.toBeNull();
  });

  it("flags an exact MyKid match instead of creating a duplicate patient", async () => {
    const clinic = await makeClinic("dupid");
    const first = await submit(clinic);
    expect(first.result.patientCode).toBe("SC-000001");

    const second = await submit(clinic, {
      full_name: "Different Name",
      phone: "+60 19-888 7777",
      email: `other-${suffix}@example.test`,
    });

    expect(second.result.duplicateReviewRequired).toBe(true);
    expect(second.result.duplicateMatchType).toBe("id_exact");
    expect(second.result.patientCode).toBeNull();

    const patients = await prisma.patient.findMany({ where: { clinicId: clinic.id } });
    expect(patients).toHaveLength(1);

    const submission = await prisma.formSubmission.findUnique({
      where: { id: second.result.submissionId },
    });
    expect(submission?.patientId).toBe(patients[0]!.id);
    expect(submission?.duplicateReviewRequired).toBe(true);
    expect(submission?.duplicateMatchType).toBe("id_exact");
    expect(submission?.duplicateCandidatePatientId).toBe(patients[0]!.id);

    // No consent row is attributed to the existing patient until staff decide.
    expect(
      await prisma.patientConsent.count({ where: { clinicId: clinic.id } }),
    ).toBe(1);
  });

  it("keeps tokens and duplicate detection scoped to their own clinic", async () => {
    const clinicA = await makeClinic("scope-a");
    const clinicB = await makeClinic("scope-b");

    const a = await submit(clinicA);
    expect(a.result.patientCode).toBe("SC-000001");

    // Same identity details through clinic B's token. If duplicate detection
    // leaked across tenants this would link to clinic A's patient or fail.
    const b = await submit(clinicB);
    expect(b.result.patientCode).toBe("SC-000001");
    expect(b.result.duplicateReviewRequired).toBe(false);

    const patientA = await prisma.patient.findFirst({ where: { clinicId: clinicA.id } });
    const patientB = await prisma.patient.findFirst({ where: { clinicId: clinicB.id } });
    expect(patientA?.clinicId).toBe(clinicA.id);
    expect(patientB?.clinicId).toBe(clinicB.id);
    expect(patientA?.id).not.toBe(patientB?.id);

    // A field id from clinic A's version is unknown to clinic B's version, so a
    // tampered cross-clinic payload is rejected server-side.
    const formA = await publishedForm(clinicA.id);
    const formB = await publishedForm(clinicB.id);
    await expectValidationFailure(clinicB, [
      ...buildAnswers(formB.fields, { full_name: "Cross Clinic" }).slice(1),
      { fieldId: formA.fields[0]!.id, value: "unknown to clinic B" },
    ]);

    expect(
      await prisma.patient.count({ where: { clinicId: clinicA.id } }),
    ).toBe(1);
  });

  it("rejects unknown field ids, wrong types and missing required answers without writing anything", async () => {
    const clinic = await makeClinic("tamper");
    const { fields } = await publishedForm(clinic.id);
    const good = buildAnswers(fields);

    await expectValidationFailure(clinic, [
      ...good,
      { fieldId: "00000000-0000-4000-8000-000000000000", value: "injected" },
    ]);

    const heightField = fields.find((field) => field.fieldKey === "height_cm")!;
    await expectValidationFailure(
      clinic,
      good.map((answer) =>
        answer.fieldId === heightField.id ? { fieldId: heightField.id, value: "170" } : answer,
      ),
    );

    const nameField = fields.find((field) => field.fieldKey === "full_name")!;
    await expectValidationFailure(
      clinic,
      good.filter((answer) => answer.fieldId !== nameField.id),
    );

    expect(await prisma.patient.count({ where: { clinicId: clinic.id } })).toBe(0);
    expect(
      await prisma.formSubmission.count({ where: { clinicId: clinic.id } }),
    ).toBe(0);
    const token = await prisma.registrationToken.findFirst({
      where: { clinicId: clinic.id },
    });
    expect(token?.usedCount).toBe(0);
  });
});

describe("staff review", () => {
  it("lists the queue, renders stored answers by section and updates review status", async () => {
    const clinic = await makeClinic("review");
    const submission = await submit(clinic);
    const adminCtx = await createAdminCtx(clinic, "review");

    const queue = await listSubmissions(adminCtx);
    expect(queue.some((row) => row.id === submission.result.submissionId)).toBe(true);

    const detail = await getSubmissionDetail(adminCtx, submission.result.submissionId);
    expect(detail.patient?.patientCode).toBe("SC-000001");
    expect(detail.formVersion.versionNo).toBe(1);
    expect(detail.sections.some((section) => section.title === "About you")).toBe(true);
    const personal = detail.sections.find((section) => section.key === "personal");
    expect(
      personal?.answers.find((answer) => answer.fieldKey === "full_name")?.displayValue,
    ).toBe("Siti Aminah Binti Ahmad");

    await setSubmissionReviewStatus(adminCtx, {
      submissionId: submission.result.submissionId,
      status: FormSubmissionStatus.UNDER_REVIEW,
    });
    let row = await prisma.formSubmission.findUnique({
      where: { id: submission.result.submissionId },
    });
    expect(row?.status).toBe(FormSubmissionStatus.UNDER_REVIEW);

    await setSubmissionReviewStatus(adminCtx, {
      submissionId: submission.result.submissionId,
      status: FormSubmissionStatus.REVIEWED,
    });
    row = await prisma.formSubmission.findUnique({
      where: { id: submission.result.submissionId },
    });
    expect(row?.status).toBe(FormSubmissionStatus.REVIEWED);
    expect(row?.reviewedAt).not.toBeNull();
    expect(row?.reviewedById).not.toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: {
        clinicId: clinic.id,
        entityId: submission.result.submissionId,
        action: "intake.submission.status_changed",
      },
    });
    expect(audit).not.toBeNull();
  });

  it("lets staff create a new patient for a soft phone match, without auto-merging", async () => {
    const clinic = await makeClinic("soft");
    const first = await submit(clinic);
    expect(first.result.patientCode).toBe("SC-000001");

    const second = await submit(clinic, {
      full_name: "A Different Patient",
      id_number: "880202-10-9999",
      email: `second-${suffix}@example.test`,
    });
    expect(second.result.duplicateMatchType).toBe("phone_exact");
    expect(second.result.duplicateReviewRequired).toBe(true);

    const before = await prisma.patient.findMany({ where: { clinicId: clinic.id } });
    expect(before).toHaveLength(1);

    const adminCtx = await createAdminCtx(clinic, "soft");
    await resolveDuplicate(adminCtx, {
      submissionId: second.result.submissionId,
      decision: "create_new",
    });

    const after = await prisma.patient.findMany({
      where: { clinicId: clinic.id },
      orderBy: { patientCode: "asc" },
    });
    expect(after).toHaveLength(2);
    expect(after[1]?.patientCode).toBe("SC-000002");
    expect(after[1]?.duplicateOfPatientId).toBe(before[0]!.id);

    const submission = await prisma.formSubmission.findUnique({
      where: { id: second.result.submissionId },
    });
    expect(submission?.patientId).toBe(after[1]!.id);
    expect(submission?.duplicateReviewRequired).toBe(false);
  });

  it("blocks staff from creating a second patient for an exact identifier match", async () => {
    const clinic = await makeClinic("hardlink");
    await submit(clinic);
    const second = await submit(clinic, { full_name: "Duplicate Name" });
    expect(second.result.duplicateMatchType).toBe("id_exact");

    const adminCtx = await createAdminCtx(clinic, "hardlink");
    await expect(
      resolveDuplicate(adminCtx, {
        submissionId: second.result.submissionId,
        decision: "create_new",
      }),
    ).rejects.toMatchObject({ status: 403 });

    await resolveDuplicate(adminCtx, {
      submissionId: second.result.submissionId,
      decision: "link_existing",
    });
    const submission = await prisma.formSubmission.findUnique({
      where: { id: second.result.submissionId },
    });
    expect(submission?.duplicateReviewRequired).toBe(false);
    expect(await prisma.patient.count({ where: { clinicId: clinic.id } })).toBe(1);
  });
});
