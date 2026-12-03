import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "@/lib/database";
import { hashPassword } from "@/lib/auth/password";
import { createSession, findValidSession } from "@/lib/auth/session";
import { resolveTenantContext, type TenantContext } from "@/lib/auth/guards";
import { createClinic } from "@/modules/clinics/service";
import {
  validateBuilderState,
  type BuilderFormState,
} from "@/modules/intake/builder";
import {
  createIntakeForm,
  disableIntakeForm,
  duplicateIntakeForm,
  getFormBuilderData,
  getFormPreviewData,
  publishFormVersion,
  saveFormDraft,
} from "@/modules/intake/builder-service";
import {
  IntakeSubmissionError,
  getPublicIntakeForm,
  getRegistrationFormSummary,
  getSubmissionDetail,
  listIntakeForms,
  submitRegistration,
  type SubmitRegistrationResult,
} from "@/modules/intake/service";

/**
 * Real PostgreSQL coverage for Phase 3B (REQUIREMENTS §14 Scenario E).
 * Every assertion reads the database or a real service result.
 */

const PLATFORM_PASSWORD = "Platform-Builder-123";
const OWNER_PASSWORD = "Owner-Builder-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const createdClinicIds: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const platformEmail = `builder-platform-${suffix}@example.test`;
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
      name: `Builder ${label} ${suffix}`,
      slug: `builder-${label}-${suffix}-${clinicCounter}`,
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

async function submit(
  clinic: TestClinic,
  overrides: Record<string, unknown> = {},
): Promise<SubmitRegistrationResult> {
  const { fields } = await publishedForm(clinic.id);
  const answers = buildAnswers(fields, overrides);
  return submitRegistration(clinic.rawToken, answers);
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
      fullName: "Builder Platform Administrator",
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

  // Published versions and their fields are immutable by trigger. Teardown is
  // the only place that enables the documented maintenance GUC.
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

  await prisma.patientConsent.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.patient.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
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
    where: {
      emailNormalized: {
        in: [...createdEmails, platformEmail].map((email) => email.toLowerCase()),
      },
    },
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

function cloneState(state: BuilderFormState): BuilderFormState {
  return JSON.parse(JSON.stringify(state)) as BuilderFormState;
}

describe("form builder versioning (Scenario E)", () => {
  it("publishes v2, keeps v1 answers/definitions unchanged and rejects direct history edits", async () => {
    const clinic = await makeClinic("versioning");
    const ownerCtx = await ctxFor(clinic.ownerId, clinic.id, clinic.slug);
    const { form, version: v1, fields: v1Fields } = await publishedForm(clinic.id);

    const first = await submit(clinic);
    const firstDetailBefore = await getSubmissionDetail(ownerCtx, first.submissionId);
    expect(firstDetailBefore.formVersion.versionNo).toBe(1);

    const builder = await getFormBuilderData(ownerCtx, form.id);
    expect(builder.editingSource).toBe("published");
    expect(builder.nextVersionNo).toBe(2);

    const state = cloneState(builder.state);
    const nameField = state.fields.find((field) => field.fieldKey === "full_name");
    expect(nameField).toBeDefined();
    nameField!.label = "Full legal name (as per identification)";

    const personalSection = state.sections.find((section) => section.key === "personal");
    expect(personalSection).toBeDefined();
    state.fields.push({
      key: "new-preferred-name",
      fieldKey: "preferred_name",
      fieldType: "short_text",
      label: "Preferred name",
      description: "What should the clinic call you?",
      placeholder: "",
      required: false,
      sectionKey: personalSection!.key,
      min: "",
      max: "",
      minLength: "",
      maxLength: "80",
      options: [],
      isSensitive: false,
    });

    const validated = validateBuilderState(state);
    expect(validated.ok).toBe(true);
    const published = await publishFormVersion(ownerCtx, form.id, validated.payload!);
    expect(published.versionNo).toBe(2);
    expect(published.checksum).toMatch(/^[a-f0-9]{64}$/);

    const versions = await prisma.intakeFormVersion.findMany({
      where: { formId: form.id },
      orderBy: { versionNo: "asc" },
    });
    expect(versions.map((version) => version.versionNo)).toEqual([1, 2]);
    expect(versions.every((version) => version.status === "PUBLISHED")).toBe(true);

    const refreshedForm = await prisma.intakeForm.findUniqueOrThrow({
      where: { id: form.id },
    });
    expect(refreshedForm.publishedVersionId).toBe(versions[1]!.id);
    expect(refreshedForm.draftVersionId).toBeNull();

    // Version 1's field rows were not modified by publishing v2.
    const v1FullName = await prisma.intakeFormField.findFirstOrThrow({
      where: { versionId: v1.id, fieldKey: "full_name" },
    });
    expect(v1FullName.id).toBe(
      v1Fields.find((field) => field.fieldKey === "full_name")!.id,
    );
    expect(v1FullName.label).toBe("Full name");

    const publicForm = await getPublicIntakeForm(clinic.rawToken);
    expect(publicForm.ok).toBe(true);
    if (publicForm.ok) {
      expect(publicForm.form.versionNo).toBe(2);
      const publicNameField = publicForm.form.fields.find(
        (field) => field.fieldKey === "full_name",
      );
      expect(publicNameField?.label).toBe("Full legal name (as per identification)");
      expect(
        publicForm.form.fields.some((field) => field.fieldKey === "preferred_name"),
      ).toBe(true);
    }

    const second = await submit(clinic, {
      full_name: "Second Synthetic Patient",
      id_number: "910202-14-1234",
      phone: "+60 19-222 3333",
      email: `second-${suffix}@example.test`,
    });
    expect(second.submissionId).not.toBe(first.submissionId);

    const firstRow = await prisma.formSubmission.findUniqueOrThrow({
      where: { id: first.submissionId },
    });
    const secondRow = await prisma.formSubmission.findUniqueOrThrow({
      where: { id: second.submissionId },
    });
    expect(firstRow.formVersionId).toBe(v1.id);
    expect(secondRow.formVersionId).toBe(versions[1]!.id);

    const firstDetail = await getSubmissionDetail(ownerCtx, first.submissionId);
    const secondDetail = await getSubmissionDetail(ownerCtx, second.submissionId);
    expect(firstDetail.formVersion.versionNo).toBe(1);
    expect(secondDetail.formVersion.versionNo).toBe(2);
    expect(
      firstDetail.sections
        .flatMap((section) => section.answers)
        .find((answer) => answer.fieldKey === "full_name")?.label,
    ).toBe("Full name");
    expect(
      secondDetail.sections
        .flatMap((section) => section.answers)
        .find((answer) => answer.fieldKey === "full_name")?.label,
    ).toBe("Full legal name (as per identification)");
    expect(
      firstDetail.sections
        .flatMap((section) => section.answers)
        .some((answer) => answer.fieldKey === "preferred_name"),
    ).toBe(false);

    // Database-level immutability: direct writes to published history fail.
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE intake_form_fields SET label = 'Tampered' WHERE id = '${v1FullName.id}'`,
      ),
    ).rejects.toThrow(/immutable/i);
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE intake_form_versions SET title = 'Tampered' WHERE id = '${v1.id}'`,
      ),
    ).rejects.toThrow(/immutable/i);
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM intake_form_fields WHERE id = '${v1FullName.id}'`,
      ),
    ).rejects.toThrow(/immutable/i);

    const stillIntact = await prisma.intakeFormField.findUniqueOrThrow({
      where: { id: v1FullName.id },
    });
    expect(stillIntact.label).toBe("Full name");
  });

  it("disables the registration form and returns a clear unavailable state", async () => {
    const clinic = await makeClinic("disabled");
    const ownerCtx = await ctxFor(clinic.ownerId, clinic.id, clinic.slug);
    const { form } = await publishedForm(clinic.id);

    await disableIntakeForm(ownerCtx, form.id);

    const publicForm = await getPublicIntakeForm(clinic.rawToken);
    expect(publicForm).toEqual({ ok: false, reason: "form_disabled" });

    const summary = await getRegistrationFormSummary(ownerCtx);
    expect(summary.kind).toBe("disabled");
    expect(summary.formId).toBe(form.id);
    expect(summary.name).toBe("Patient intake");

    const list = await listIntakeForms(ownerCtx);
    expect(list.find((row) => row.id === form.id)?.status).toBe("RETIRED");
    expect(list.find((row) => row.id === form.id)?.isDefault).toBe(true);

    await expect(submit(clinic)).rejects.toMatchObject({
      code: "form_unavailable",
    } satisfies Partial<IntakeSubmissionError>);
  });

  it("defaults to a fresh draft after publish and previews the saved draft", async () => {
    const clinic = await makeClinic("draft");
    const ownerCtx = await ctxFor(clinic.ownerId, clinic.id, clinic.slug);
    const { form } = await publishedForm(clinic.id);

    const initial = await getFormBuilderData(ownerCtx, form.id);
    const state = cloneState(initial.state);
    state.description = "Draft description";
    const validated = validateBuilderState(state);
    expect(validated.ok).toBe(true);

    const saved = await saveFormDraft(ownerCtx, form.id, validated.payload!);
    expect(saved.versionNo).toBe(2);

    const afterSave = await getFormBuilderData(ownerCtx, form.id);
    expect(afterSave.editingSource).toBe("draft");
    expect(afterSave.draftVersion?.versionNo).toBe(2);
    expect(afterSave.nextVersionNo).toBe(3);
    // The public form still points at the published v1 while v2 is a draft.
    const publicForm = await getPublicIntakeForm(clinic.rawToken);
    expect(publicForm.ok && publicForm.form.versionNo).toBe(1);

    const preview = await getFormPreviewData(ownerCtx, form.id);
    expect(preview.fromDraft).toBe(true);
    expect(preview.versionNo).toBe(2);
    expect(preview.description).toBe("Draft description");
    expect(preview.fields.some((field) => field.fieldKey === "full_name")).toBe(true);
  });

  it("creates and duplicates independent forms without sharing field rows", async () => {
    const clinic = await makeClinic("copy");
    const ownerCtx = await ctxFor(clinic.ownerId, clinic.id, clinic.slug);
    const { form: source, fields: sourceFields } = await publishedForm(clinic.id);

    const created = await createIntakeForm(ownerCtx, {
      name: "Custom follow-up",
    });
    const createdData = await getFormBuilderData(ownerCtx, created.formId);
    expect(createdData.form.name).toBe("Custom follow-up");
    expect(createdData.editingSource).toBe("draft");
    expect(createdData.publishedVersion).toBeNull();
    expect(createdData.state.fields.length).toBeGreaterThan(20);

    const duplicated = await duplicateIntakeForm(ownerCtx, source.id);
    const copyData = await getFormBuilderData(ownerCtx, duplicated.formId);
    expect(copyData.form.id).not.toBe(source.id);
    expect(copyData.form.name).toBe(`${source.name} (copy)`);
    expect(copyData.publishedVersion).toBeNull();
    expect(copyData.draftVersion?.versionNo).toBe(1);
    expect(copyData.state.fields.length).toBe(sourceFields.length);

    const copyState = cloneState(copyData.state);
    const copyNameField = copyState.fields.find(
      (field) => field.fieldKey === "full_name",
    )!;
    copyNameField.label = "Copy only name label";
    const validated = validateBuilderState(copyState);
    expect(validated.ok).toBe(true);
    await saveFormDraft(ownerCtx, duplicated.formId, validated.payload!);

    const sourceNameField = await prisma.intakeFormField.findFirstOrThrow({
      where: { versionId: source.publishedVersionId!, fieldKey: "full_name" },
    });
    expect(sourceNameField.label).toBe("Full name");

    const copyNameRow = await prisma.intakeFormField.findFirstOrThrow({
      where: {
        versionId: (await prisma.intakeForm.findUniqueOrThrow({
          where: { id: duplicated.formId },
        })).draftVersionId!,
        fieldKey: "full_name",
      },
    });
    expect(copyNameRow.id).not.toBe(sourceNameField.id);
    expect(copyNameRow.label).toBe("Copy only name label");

    const list = await listIntakeForms(ownerCtx);
    expect(list).toHaveLength(3);
    expect(list.every((row) => row.submissionCount === 0)).toBe(true);
  });
});
