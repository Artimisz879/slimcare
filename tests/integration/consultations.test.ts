import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AssignmentType,
  FormFieldType,
  FormSubmissionStatus,
  FormVersionStatus,
  IntakeFormStatus,
  MeasurementSource,
  MembershipStatus,
  Role,
  SubmissionSource,
  UserStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { hashPassword } from "@/lib/auth/password";
import { createSession, findValidSession } from "@/lib/auth/session";
import {
  resolveTenantContext,
  type TenantContext,
} from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  addAllergy,
  addMedicalHistory,
  addMedication,
  createPatient,
  getPatientProfile,
} from "@/modules/patients/service";
import type { CreatePatientInput } from "@/modules/patients/schemas";
import {
  amendConsultation,
  createConsultation,
  getConsultationDetail,
  getPatientConsultationContext,
  listConsultations,
  listPatientConsultations,
} from "@/modules/consultations/service";
import type {
  AmendConsultationInput,
  CreateConsultationInput,
} from "@/modules/consultations/schemas";

/**
 * Phase 5 integration coverage against a real PostgreSQL database.
 * Synthetic clinics only; every assertion reads the database or a real service
 * result. No mocks are used for tenant scoping, permissions, auditing or
 * revision history.
 */

const PASSWORD = "Consultation-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const clinicIds: string[] = [];
const userIds: string[] = [];
const emails: string[] = [];

let clinicAId = "";
let clinicBId = "";
let patientA1 = "";
let patientA2 = "";
let patientB1 = "";

let ownerA!: TenantContext;
let adminA!: TenantContext;
let doctorA1!: TenantContext;
let doctorA2!: TenantContext;
let nurseA!: TenantContext;
let adminB!: TenantContext;

let consultationA1 = "";
let idCounter = 0;

interface TestClinic {
  id: string;
  slug: string;
  name: string;
}

interface TestUser {
  id: string;
  ctx: TenantContext;
}

function requirePatientInput(
  name: string,
  phone: string,
  overrides: Partial<CreatePatientInput> = {},
): CreatePatientInput {
  idCounter += 1;
  return {
    fullName: name,
    idType: "nric",
    idNumber: `910101-14-${String(idCounter).padStart(4, "0")}`,
    dateOfBirth: "1991-01-01",
    gender: "female",
    phone,
    email: `consult-patient-${idCounter}-${suffix}@example.test`,
    addressLine1: "2 Jalan Consultation",
    addressLine2: "Taman Test",
    city: "Kuala Lumpur",
    state: "Wilayah Persekutuan",
    postcode: "50000",
    preferredLanguage: "English",
    ...overrides,
  };
}

function createInput(
  overrides: Partial<CreateConsultationInput> = {},
): CreateConsultationInput {
  return {
    patientId: patientA1,
    consultationDate: undefined,
    clinicalNotes: "Patient reviewed. Notes are stored exactly as written.",
    observations: [
      {
        observationType: "SYMPTOM",
        description: "Reports reduced appetite",
        severity: "MILD",
      },
      {
        observationType: "VITAL_SIGN",
        description: "Blood pressure recorded at visit",
        severity: undefined,
      },
    ],
    assessment: "Documented assessment text for the encounter.",
    plan: "Documented plan text for the encounter.",
    followUpRecommendation: "Review in four weeks.",
    followUpAt: "2026-12-20",
    ...overrides,
  };
}

function amendInput(
  consultationId: string,
  overrides: Partial<AmendConsultationInput> = {},
): AmendConsultationInput {
  return {
    consultationId,
    amendmentReason: "Corrected the follow-up recommendation wording.",
    clinicalNotes: "Amended clinical notes for the same encounter.",
    observations: [
      {
        observationType: "SYMPTOM",
        description: "Reports reduced appetite and improved energy",
        severity: "MILD",
      },
    ],
    assessment: "Amended assessment text for the encounter.",
    plan: "Amended plan text for the encounter.",
    followUpRecommendation: "Review in six weeks.",
    followUpAt: "2027-01-10",
    ...overrides,
  };
}

async function makeClinic(label: string): Promise<TestClinic> {
  const clinic = await prisma.clinic.create({
    data: {
      name: `Phase 5 ${label} ${suffix}`,
      slug: `phase5-${label}-${suffix}`,
      timezone: "Asia/Kuala_Lumpur",
      status: "ACTIVE",
      patientCodePrefix: "SC",
      nextPatientNumber: 1,
    },
  });
  clinicIds.push(clinic.id);
  return { id: clinic.id, slug: clinic.slug, name: clinic.name };
}

async function makeUser(
  clinic: TestClinic,
  role: Role,
  label: string,
): Promise<TestUser> {
  await prisma.roleDefinition.upsert({
    where: { key: role },
    update: {},
    create: {
      key: role,
      name: role.replaceAll("_", " ").toLowerCase(),
      isSystem: true,
    },
  });
  const roleRow = await prisma.roleDefinition.findUniqueOrThrow({
    where: { key: role },
  });

  const email = `phase5-${label}-${suffix}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `Phase 5 ${label}`,
      passwordHash: await hashPassword(PASSWORD, 4),
      status: UserStatus.ACTIVE,
    },
  });
  userIds.push(user.id);
  emails.push(email);

  await prisma.clinicMembership.create({
    data: {
      clinicId: clinic.id,
      userId: user.id,
      roleId: roleRow.id,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });

  const session = await createSession({
    userId: user.id,
    clinicId: clinic.id,
    ttlHours: 1,
  });
  const auth = await findValidSession(session.token);
  if (!auth) {
    throw new Error("Expected a valid session");
  }
  return {
    id: user.id,
    ctx: await resolveTenantContext(auth, clinic.slug),
  };
}

async function seedPatientContext(patientId: string): Promise<void> {
  await addMedicalHistory(doctorA1, patientId, {
    category: "CONDITION",
    title: "Recorded condition",
    details: "Synthetic condition for context display",
    onsetDate: "2020-01-01",
    isCurrent: true,
  });
  await addAllergy(doctorA1, patientId, {
    allergen: "Penicillin",
    reaction: "Rash",
    severity: "MODERATE",
    notedAt: "2021-02-01",
    notes: "Synthetic test record",
    isActive: true,
  });
  await addMedication(doctorA1, patientId, {
    name: "Metformin",
    dosage: "500 mg",
    frequency: "Twice daily",
    route: "Oral",
    startedAt: "2024-01-01",
    isCurrent: true,
    notes: "Synthetic test record",
  });

  const form = await prisma.intakeForm.create({
    data: {
      clinicId: clinicAId,
      name: `Consultation context form ${suffix}`,
      status: IntakeFormStatus.PUBLISHED,
      createdById: doctorA1.userId,
    },
  });
  const version = await prisma.intakeFormVersion.create({
    data: {
      clinicId: clinicAId,
      formId: form.id,
      versionNo: 1,
      status: FormVersionStatus.DRAFT,
      title: "Consultation context form",
      createdById: doctorA1.userId,
      checksum: "test-checksum",
    },
  });
  const field = await prisma.intakeFormField.create({
    data: {
      clinicId: clinicAId,
      versionId: version.id,
      fieldKey: "weight_kg",
      fieldType: FormFieldType.NUMBER,
      label: "Weight (kg)",
      displayOrder: 1,
      required: false,
    },
  });
  // Publish only after the field exists: published form history is immutable.
  await prisma.intakeFormVersion.update({
    where: { id: version.id },
    data: {
      status: FormVersionStatus.PUBLISHED,
      publishedAt: new Date(),
      publishedById: doctorA1.userId,
    },
  });
  const submission = await prisma.formSubmission.create({
    data: {
      clinicId: clinicAId,
      patientId,
      formId: form.id,
      formVersionId: version.id,
      status: FormSubmissionStatus.SUBMITTED,
      source: SubmissionSource.STAFF_ENTRY,
      submittedAt: new Date(),
    },
  });
  await prisma.formAnswer.create({
    data: {
      clinicId: clinicAId,
      submissionId: submission.id,
      fieldId: field.id,
      fieldKey: field.fieldKey,
      value: 82.4,
    },
  });

  await prisma.progressRecord.create({
    data: {
      clinicId: clinicAId,
      patientId,
      recordedById: doctorA1.userId,
      measuredAt: new Date("2026-11-01T09:00:00.000Z"),
      weightKg: "82.40",
      heightCm: "170.00",
      bmi: "28.51",
      waistCm: "95.00",
      systolic: 120,
      diastolic: 80,
      heartRate: 72,
      source: MeasurementSource.STAFF_MEASURED,
    },
  });
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const clinicA = await makeClinic("a");
  const clinicB = await makeClinic("b");
  clinicAId = clinicA.id;
  clinicBId = clinicB.id;

  ownerA = (await makeUser(clinicA, Role.CLINIC_OWNER, "owner-a")).ctx;
  adminA = (await makeUser(clinicA, Role.CLINIC_MEMBER, "admin-a")).ctx;
  doctorA1 = (await makeUser(clinicA, Role.CLINIC_MEMBER, "doctor-a1")).ctx;
  doctorA2 = (await makeUser(clinicA, Role.CLINIC_MEMBER, "doctor-a2")).ctx;
  nurseA = (await makeUser(clinicA, Role.CLINIC_MEMBER, "nurse-a")).ctx;
  adminB = (await makeUser(clinicB, Role.CLINIC_MEMBER, "admin-b")).ctx;

  patientA1 = (
    await createPatient(
      adminA,
      requirePatientInput("Consultation Patient A1", "+60 12-501 1001"),
    )
  ).id;
  patientA2 = (
    await createPatient(
      adminA,
      requirePatientInput("Consultation Patient A2", "+60 12-501 1002"),
    )
  ).id;
  patientB1 = (
    await createPatient(
      adminB,
      requirePatientInput("Consultation Patient B1", "+60 12-501 2001"),
    )
  ).id;

  await seedPatientContext(patientA1);
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.securityEvent.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.clinicalObservation.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.clinicalAssessment.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.treatmentPlan.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.consultation.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.formAnswer.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.formSubmission.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      "SELECT set_config('slimcare.form_history_maintenance', 'on', true)",
    );
    await tx.intakeFormField.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.intakeFormVersion.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.intakeForm.deleteMany({ where: { clinicId: { in: clinicIds } } });
  });
  await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      "SELECT set_config('slimcare.progress_history_maintenance', 'on', true)",
    );
    await tx.progressRecord.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
  });
  await prisma.patientAssignment.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.medicalHistory.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patientAllergy.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patientMedication.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("consultation recording", () => {
  it("creates an immutable finalised base record with patient context", async () => {
    const created = await createConsultation(doctorA1, createInput());
    consultationA1 = created.id;

    expect(created.version).toBe(1);
    expect(created.patientId).toBe(patientA1);

    const row = await prisma.consultation.findUniqueOrThrow({
      where: { id: created.id },
      include: {
        clinicalObservations: true,
        assessments: true,
        treatmentPlans: true,
      },
    });

    expect(row.clinicId).toBe(clinicAId);
    expect(row.patientId).toBe(patientA1);
    expect(row.doctorId).toBe(doctorA1.userId);
    expect(row.status).toBe("FINALISED");
    expect(row.version).toBe(1);
    expect(row.amendedFromId).toBeNull();
    expect(row.amendmentReason).toBeNull();
    expect(row.finalisedAt).not.toBeNull();
    expect(row.clinicalNotes).toBe(createInput().clinicalNotes);
    expect(row.assessment).toBe(createInput().assessment);
    expect(row.plan).toBe(createInput().plan);
    expect(row.followUpRecommendation).toBe("Review in four weeks.");
    expect(row.followUpAt?.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(row.observations).toContain("Reports reduced appetite");
    expect(row.clinicalObservations).toHaveLength(2);
    expect(row.assessments).toHaveLength(1);
    expect(row.assessments[0]?.assessment).toBe(createInput().assessment);
    expect(row.treatmentPlans).toHaveLength(1);
    expect(row.treatmentPlans[0]?.description).toBe(createInput().plan);

    // Date defaults to the current moment when the form leaves it blank.
    const ageMs = Math.abs(Date.now() - row.consultationDate.getTime());
    expect(ageMs).toBeLessThan(5 * 60 * 1000);

    const audit = await prisma.auditLog.findFirst({
      where: {
        clinicId: clinicAId,
        entityId: created.id,
        action: "consultation.created",
      },
    });
    expect(audit?.actorUserId).toBe(doctorA1.userId);
    expect(audit?.patientId).toBe(patientA1);
    const changes = audit?.changes as { observationCount?: number } | null;
    expect(changes?.observationCount).toBe(2);
  });

  it("shows the consultation in patient history and the clinic-wide list", async () => {
    const patientHistory = await listPatientConsultations(doctorA1, patientA1);
    expect(patientHistory.map((row) => row.id)).toContain(consultationA1);
    expect(patientHistory[0]?.doctorName).toBe(doctorA1.userName);
    expect(patientHistory[0]?.patientCode).toMatch(/^SC-/);

    const clinicList = await listConsultations(adminA, { q: "SC-000001" });
    const listed = clinicList.rows.find((row) => row.id === consultationA1);
    expect(listed).toBeDefined();
    expect(listed?.patientName).toBe("Consultation Patient A1");
    expect(listed?.doctorName).toBe(doctorA1.userName);
    expect(listed?.status).toBe("FINALISED");
    expect(listed?.version).toBe(1);

    const profile = await getPatientProfile(doctorA1, patientA1);
    expect(profile.consultations.map((row) => row.id)).toContain(consultationA1);
  });

  it("loads personal information, allergies, medications, questionnaire answers and measurements", async () => {
    const context = await getPatientConsultationContext(doctorA1, patientA1);

    expect(context.patient.patientCode).toMatch(/^SC-/);
    expect(context.patient.fullName).toBe("Consultation Patient A1");
    expect(context.conditions.map((row) => row.title)).toContain(
      "Recorded condition",
    );
    expect(context.allergies[0]?.allergen).toBe("Penicillin");
    expect(context.medications[0]?.name).toBe("Metformin");
    expect(context.questionnaire?.formName).toContain("Consultation context form");
    expect(context.questionnaire?.answers).toContainEqual({
      label: "Weight (kg)",
      displayValue: "82.4",
    });
    expect(context.measurements[0]?.weightKg).toBe("82.4");
    expect(context.measurements[0]?.bmi).toBe("28.51");
  });
});

describe("amendment history", () => {
  it("appends a revision and leaves the original base record unchanged", async () => {
    const before = await prisma.consultation.findUniqueOrThrow({
      where: { id: consultationA1 },
    });

    const amended = await amendConsultation(
      doctorA1,
      amendInput(consultationA1),
    );

    expect(amended.id).not.toBe(consultationA1);
    expect(amended.originalId).toBe(consultationA1);
    expect(amended.previousId).toBe(consultationA1);
    expect(amended.version).toBe(2);
    expect(amended.patientId).toBe(patientA1);

    const after = await prisma.consultation.findUniqueOrThrow({
      where: { id: consultationA1 },
    });
    expect(after.clinicalNotes).toBe(before.clinicalNotes);
    expect(after.assessment).toBe(before.assessment);
    expect(after.plan).toBe(before.plan);
    expect(after.followUpRecommendation).toBe(before.followUpRecommendation);
    expect(after.followUpAt?.toISOString()).toBe(
      before.followUpAt?.toISOString(),
    );
    expect(after.status).toBe("FINALISED");
    expect(after.version).toBe(1);
    expect(after.amendedFromId).toBeNull();
    expect(after.updatedAt.toISOString()).toBe(before.updatedAt.toISOString());

    const revision = await prisma.consultation.findUniqueOrThrow({
      where: { id: amended.id },
      include: { clinicalObservations: true },
    });
    expect(revision.status).toBe("AMENDED");
    expect(revision.amendedFromId).toBe(consultationA1);
    expect(revision.version).toBe(2);
    expect(revision.doctorId).toBe(doctorA1.userId);
    expect(revision.amendmentReason).toBe(
      "Corrected the follow-up recommendation wording.",
    );
    expect(revision.clinicalNotes).toBe(
      "Amended clinical notes for the same encounter.",
    );
    expect(revision.clinicalObservations).toHaveLength(1);

    const audit = await prisma.auditLog.findFirst({
      where: {
        clinicId: clinicAId,
        entityId: amended.id,
        action: "consultation.amended",
      },
    });
    const changes = audit?.changes as {
      originalConsultationId?: string;
      previousConsultationId?: string;
      version?: number;
      amendmentReason?: string;
      changedSections?: string[];
    } | null;
    expect(changes?.originalConsultationId).toBe(consultationA1);
    expect(changes?.previousConsultationId).toBe(consultationA1);
    expect(changes?.version).toBe(2);
    expect(changes?.amendmentReason).toBe(
      "Corrected the follow-up recommendation wording.",
    );
    expect(changes?.changedSections).toEqual(
      expect.arrayContaining(["Clinical notes", "Assessment", "Plan"]),
    );
  });

  it("renders the full read view with who, when and what changed", async () => {
    const detail = await getConsultationDetail(adminA, consultationA1);

    expect(detail.revisions).toHaveLength(2);
    expect(detail.revisions[0]?.version).toBe(1);
    expect(detail.revisions[0]?.doctorName).toBe(doctorA1.userName);
    expect(detail.revisions[1]?.version).toBe(2);
    expect(detail.revisions[1]?.amendmentReason).toBe(
      "Corrected the follow-up recommendation wording.",
    );
    expect(detail.revisions[1]?.changedSections).toEqual(
      expect.arrayContaining(["Clinical notes", "Observations"]),
    );
    expect(detail.canAmend).toBe(false);

    const doctorDetail = await getConsultationDetail(doctorA1, consultationA1);
    expect(doctorDetail.canAmend).toBe(true);
  });

  it("rejects direct database overwrites of a finalised base record", async () => {
    const before = await prisma.consultation.findUniqueOrThrow({
      where: { id: consultationA1 },
    });

    await expect(
      prisma.consultation.update({
        where: { id: consultationA1 },
        data: { clinicalNotes: "Silent overwrite attempt" },
      }),
    ).rejects.toThrow();

    const after = await prisma.consultation.findUniqueOrThrow({
      where: { id: consultationA1 },
    });
    expect(after.clinicalNotes).toBe(before.clinicalNotes);
  });

  it("blocks a second doctor from amending another doctor's consultation", async () => {
    const before = await prisma.consultation.count({
      where: { clinicId: clinicAId, patientId: patientA1 },
    });

    await expect(
      amendConsultation(doctorA2, amendInput(consultationA1)),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const after = await prisma.consultation.count({
      where: { clinicId: clinicAId, patientId: patientA1 },
    });
    expect(after).toBe(before);
  });

  it("allows the active doctor of record to amend", async () => {
    const created = await createConsultation(
      doctorA1,
      createInput({ patientId: patientA2 }),
    );

    await prisma.patientAssignment.create({
      data: {
        clinicId: clinicAId,
        patientId: patientA2,
        userId: doctorA2.userId,
        assignmentType: AssignmentType.PRIMARY_DOCTOR,
        createdById: doctorA1.userId,
      },
    });

    const amended = await amendConsultation(
      doctorA2,
      amendInput(created.id, { amendmentReason: "Doctor of record correction." }),
    );

    expect(amended.version).toBe(2);
    const revision = await prisma.consultation.findUniqueOrThrow({
      where: { id: amended.id },
    });
    expect(revision.doctorId).toBe(doctorA2.userId);
    expect(revision.amendedFromId).toBe(created.id);
  });
});

describe("role and tenant enforcement", () => {
  it("lets a member create and amend consultations in their own clinic", async () => {
    const created = await createConsultation(
      nurseA,
      createInput({ patientId: patientA1 }),
    );
    expect(created.id).toBeTruthy();

    const amended = await amendConsultation(
      nurseA,
      amendInput(created.id, { amendmentReason: "Member of record correction." }),
    );
    expect(amended.version).toBe(2);

    const listed = await listConsultations(nurseA, {});
    expect(listed.rows.some((row) => row.id === amended.id)).toBe(true);
  });

  it("blocks a member from writing into another clinic", async () => {
    await expect(
      createConsultation(nurseA, createInput({ patientId: patientB1 })),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("blocks a cross-clinic patient id and records a security event", async () => {
    await expect(
      createConsultation(doctorA1, createInput({ patientId: patientB1 })),
    ).rejects.toBeInstanceOf(NotFoundError);

    const denied = await prisma.securityEvent.findFirst({
      where: {
        clinicId: clinicAId,
        actorUserId: doctorA1.userId,
        eventType: "PERMISSION_DENIED",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(denied).not.toBeNull();
    const metadata = denied?.metadata as {
      resourceType?: string;
      resourceId?: string;
    } | null;
    expect(metadata?.resourceType).toBe("patient");
    expect(metadata?.resourceId).toBe(patientB1);
  });

  it("blocks cross-clinic consultation reads and keeps lists clinic-scoped", async () => {
    await expect(
      getConsultationDetail(adminB, consultationA1),
    ).rejects.toBeInstanceOf(NotFoundError);

    const denied = await prisma.securityEvent.findFirst({
      where: {
        clinicId: clinicBId,
        actorUserId: adminB.userId,
        eventType: "PERMISSION_DENIED",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(denied).not.toBeNull();
    const metadata = denied?.metadata as {
      resourceType?: string;
      resourceId?: string;
    } | null;
    expect(metadata?.resourceType).toBe("consultation");
    expect(metadata?.resourceId).toBe(consultationA1);

    const clinicBList = await listConsultations(adminB, {});
    expect(clinicBList.rows).toHaveLength(0);

    const clinicAList = await listConsultations(ownerA, {});
    expect(clinicAList.rows.length).toBeGreaterThan(0);
    expect(clinicAList.rows.every((row) => row.patientId !== patientB1)).toBe(
      true,
    );
  });

  it("writes audit rows for every create and amendment", async () => {
    const created = await prisma.auditLog.count({
      where: { clinicId: clinicAId, action: "consultation.created" },
    });
    const amended = await prisma.auditLog.count({
      where: { clinicId: clinicAId, action: "consultation.amended" },
    });

    expect(created).toBeGreaterThanOrEqual(2);
    expect(amended).toBeGreaterThanOrEqual(2);
  });
});
