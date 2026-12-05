import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MembershipStatus,
  Permission,
  RegistrationStatus,
  Role,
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
import { permissionsForRole } from "@/lib/auth/roles";
import {
  addAllergy,
  addMedicalHistory,
  addMedication,
  archiveMedicalHistory,
  archivePatient,
  createPatient,
  getPatientProfile,
  listPatientActivity,
  listPatients,
  updatePatientPersonalInfo,
} from "@/modules/patients/service";
import type {
  AllergyInput,
  CreatePatientInput,
  MedicalHistoryInput,
  MedicationInput,
  PersonalInfoInput,
} from "@/modules/patients/schemas";

/**
 * Phase 4 integration coverage against a real PostgreSQL database.
 * Synthetic clinics only; every assertion reads the database or a real service
 * result. No mocks are used for tenant scoping, permissions or auditing.
 */

const PASSWORD = "Patient-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const clinicIds: string[] = [];
const userIds: string[] = [];
const emails: string[] = [];

let patientA1 = "";
let patientA2 = "";
let patientA3 = "";
let patientA4 = "";
let patientB1 = "";

let adminA!: TenantContext;
let doctorA!: TenantContext;
let nurseA!: TenantContext;
let ownerA!: TenantContext;
let adminB!: TenantContext;

let clinicAId = "";
let clinicBId = "";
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
    idNumber: `900101-14-${String(idCounter).padStart(4, "0")}`,
    dateOfBirth: "1990-01-01",
    gender: "female",
    phone,
    email: `patient-${idCounter}-${suffix}@example.test`,
    addressLine1: "1 Jalan Synthetic",
    addressLine2: "Taman Test",
    city: "Kuala Lumpur",
    state: "Wilayah Persekutuan",
    postcode: "50000",
    preferredLanguage: "English",
    ...overrides,
  };
}

async function makeClinic(label: string): Promise<TestClinic> {
  const clinic = await prisma.clinic.create({
    data: {
      name: `Phase 4 ${label} ${suffix}`,
      slug: `phase4-${label}-${suffix}`,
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

  const email = `phase4-${label}-${suffix}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `Phase 4 ${label}`,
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

function personalInput(
  overrides: Partial<PersonalInfoInput> = {},
): PersonalInfoInput {
  return {
    fullName: "Ahmad Test",
    idType: "nric",
    idNumber: "900101-14-0001",
    dateOfBirth: "1990-01-01",
    gender: "female",
    phone: "+60 12-111 1111",
    email: `patient-1-${suffix}@example.test`,
    addressLine1: "1 Jalan Synthetic",
    addressLine2: "Taman Test",
    city: "Kuala Lumpur",
    state: "Wilayah Persekutuan",
    postcode: "50000",
    preferredLanguage: "English",
    ...overrides,
  };
}

function medicalInput(overrides: Partial<MedicalHistoryInput> = {}): MedicalHistoryInput {
  return {
    category: "CONDITION",
    title: "Hypertension",
    details: "Patient-reported history",
    onsetDate: "2020-01-01",
    isCurrent: true,
    ...overrides,
  };
}

function allergyInput(overrides: Partial<AllergyInput> = {}): AllergyInput {
  return {
    allergen: "Penicillin",
    reaction: "Rash",
    severity: "MODERATE",
    notedAt: "2021-02-01",
    notes: "Synthetic test record",
    isActive: true,
    ...overrides,
  };
}

function medicationInput(overrides: Partial<MedicationInput> = {}): MedicationInput {
  return {
    name: "Metformin",
    dosage: "500 mg",
    frequency: "Twice daily",
    route: "Oral",
    startedAt: "2024-01-01",
    endedAt: undefined,
    isCurrent: true,
    notes: "Synthetic test record",
    ...overrides,
  };
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const clinicA = await makeClinic("a");
  const clinicB = await makeClinic("b");
  clinicAId = clinicA.id;
  clinicBId = clinicB.id;

  const owner = await makeUser(clinicA, Role.CLINIC_OWNER, "owner-a");
  ownerA = owner.ctx;
  const admin = await makeUser(clinicA, Role.CLINIC_MEMBER, "admin-a");
  adminA = admin.ctx;
  const doctor = await makeUser(clinicA, Role.CLINIC_MEMBER, "doctor-a");
  doctorA = doctor.ctx;
  const nurse = await makeUser(clinicA, Role.CLINIC_MEMBER, "nurse-a");
  nurseA = nurse.ctx;
  const adminBUser = await makeUser(clinicB, Role.CLINIC_MEMBER, "admin-b");
  adminB = adminBUser.ctx;

  patientA1 = (
    await createPatient(
      adminA,
      requirePatientInput("Ahmad Test", "+60 12-111 1111"),
    )
  ).id;
  patientA2 = (
    await createPatient(
      adminA,
      requirePatientInput("Bella Test", "+60 12-222 2222"),
    )
  ).id;
  patientA3 = (
    await createPatient(
      adminA,
      requirePatientInput("Chong Test", "+60 12-333 3333"),
    )
  ).id;
  patientA4 = (
    await createPatient(
      adminA,
      requirePatientInput("Dewi Test", "+60 12-444 4444"),
    )
  ).id;
  patientB1 = (
    await createPatient(
      adminB,
      requirePatientInput("Bella Clinic B", "+60 12-999 9999"),
    )
  ).id;

  await prisma.consultation.create({
    data: {
      clinicId: clinicAId,
      patientId: patientA2,
      doctorId: doctorA.userId,
      status: "FINALISED",
      consultationDate: new Date("2026-02-01T09:00:00.000Z"),
      clinicalNotes: "Synthetic consultation for directory coverage",
    },
  });
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.securityEvent.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.consultation.deleteMany({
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
  await prisma.patient.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("manual patient creation", () => {
  it("allocates per-clinic patient codes and records source=staff_created", async () => {
    const a = await prisma.patient.findUniqueOrThrow({ where: { id: patientA1 } });
    const b = await prisma.patient.findUniqueOrThrow({ where: { id: patientB1 } });

    expect(a.patientCode).toBe("SC-000001");
    expect(b.patientCode).toBe("SC-000001");
    expect(a.registrationSource).toBe("staff_created");
    expect(b.registrationSource).toBe("staff_created");
    expect(a.createdById).toBe(adminA.userId);
    expect(a.clinicId).toBe(clinicAId);
    expect(b.clinicId).toBe(clinicBId);

    const audits = await prisma.auditLog.findMany({
      where: { clinicId: clinicAId, action: "patient.created" },
    });
    expect(audits).toHaveLength(4);
    expect(audits.every((row) => row.patientId !== null)).toBe(true);
  });

  it("reuses intake validation rules and rejects invalid walk-in input", async () => {
    await expect(
      createPatient(
        adminA,
        requirePatientInput("Invalid DOB", "+60 12-777 7777", {
          dateOfBirth: "2999-01-01",
        }),
      ),
    ).rejects.toMatchObject({ name: "PatientServiceError", code: "validation" });

    await expect(
      createPatient(
        adminA,
        requirePatientInput("Duplicate ID", "+60 12-888 8888", {
          idNumber: "900101-14-0001",
        }),
      ),
    ).rejects.toMatchObject({ name: "PatientServiceError", code: "duplicate_id" });
  });
});

describe("directory scoping, search, filters, sorting and pagination", () => {
  it("never returns rows from another clinic", async () => {
    const a = await listPatients(adminA, {
      q: "",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    const b = await listPatients(adminB, {
      q: "",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });

    expect(a.total).toBe(4);
    expect(a.rows.map((row) => row.id)).not.toContain(patientB1);
    expect(a.rows.every((row) => row.patientCode.startsWith("SC-"))).toBe(true);
    expect(b.total).toBe(1);
    expect(b.rows[0]?.id).toBe(patientB1);

    const crossSearch = await listPatients(adminA, {
      q: "Bella Clinic B",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(crossSearch.total).toBe(0);
  });

  it("searches by name, phone and patient code within the clinic", async () => {
    const base = {
      status: "" as const,
      archived: "active" as const,
      page: 1,
      pageSize: 10,
      sort: "registered" as const,
      dir: "desc" as const,
    };
    const byName = await listPatients(adminA, { ...base, q: "Bella" });
    expect(byName.total).toBe(1);
    expect(byName.rows[0]?.id).toBe(patientA2);

    const byPhone = await listPatients(adminA, { ...base, q: "0122222222" });
    expect(byPhone.total).toBe(1);
    expect(byPhone.rows[0]?.id).toBe(patientA2);

    const byCode = await listPatients(adminA, { ...base, q: "SC-000003" });
    expect(byCode.total).toBe(1);
    expect(byCode.rows[0]?.id).toBe(patientA3);
  });

  it("filters by registration status", async () => {
    await prisma.patient.update({
      where: { id: patientA3 },
      data: { registrationStatus: RegistrationStatus.REVIEWED },
    });

    const reviewed = await listPatients(adminA, {
      q: "",
      status: RegistrationStatus.REVIEWED,
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(reviewed.total).toBe(1);
    expect(reviewed.rows[0]?.id).toBe(patientA3);

    const submitted = await listPatients(adminA, {
      q: "",
      status: RegistrationStatus.SUBMITTED,
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(submitted.total).toBe(3);
  });

  it("shows the latest consultation in the directory and profile", async () => {
    const directory = await listPatients(adminA, {
      q: "Bella Test",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(directory.rows[0]?.lastConsultation?.doctorName).toBe(doctorA.userName);
    expect(directory.rows[0]?.lastConsultation?.consultationDate.toISOString()).toBe(
      "2026-02-01T09:00:00.000Z",
    );

    const profile = await getPatientProfile(adminA, patientA2);
    expect(profile.consultations).toHaveLength(1);
    expect(profile.consultations[0]?.status).toBe("FINALISED");
  });

  it("sorts and paginates on the server", async () => {
    const first = await listPatients(adminA, {
      q: "",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 2,
      sort: "name",
      dir: "asc",
    });
    expect(first.total).toBe(4);
    expect(first.totalPages).toBe(2);
    expect(first.rows.map((row) => row.fullName)).toEqual([
      "Ahmad Test",
      "Bella Test",
    ]);

    const second = await listPatients(adminA, {
      q: "",
      status: "",
      archived: "active",
      page: 2,
      pageSize: 2,
      sort: "name",
      dir: "asc",
    });
    expect(second.rows.map((row) => row.fullName)).toEqual([
      "Chong Test",
      "Dewi Test",
    ]);
    expect(second.rows.map((row) => row.id)).not.toContain(first.rows[0]?.id);
  });
});

describe("permissions and audited edits", () => {
  it("lets a nurse edit personal information (phone) and audits field names", async () => {
    await updatePatientPersonalInfo(nurseA, patientA1, personalInput({
      phone: "+60 19-999 8888",
    }));

    const patient = await prisma.patient.findUniqueOrThrow({ where: { id: patientA1 } });
    expect(patient.phone).toBe("+60 19-999 8888");
    expect(patient.phoneNormalized).toBe("0199998888");

    const audit = await prisma.auditLog.findFirst({
      where: {
        clinicId: clinicAId,
        patientId: patientA1,
        action: "patient.updated",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(audit?.actorUserId).toBe(nurseA.userId);
    const changes = audit?.changes as { changedFields?: string[] } | null;
    expect(changes?.changedFields).toContain("phone");
    expect(JSON.stringify(changes)).not.toContain("0199998888");
  });

  it("lets a member write medical history and audits the author", async () => {
    const before = await prisma.medicalHistory.count({
      where: { clinicId: clinicAId, patientId: patientA4 },
    });

    // A member (doctor or staff alike) holds the same clinical capability set.
    await addMedicalHistory(nurseA, patientA4, medicalInput());
    await addAllergy(nurseA, patientA4, allergyInput());
    await addMedication(nurseA, patientA4, medicationInput());

    const after = await prisma.medicalHistory.count({
      where: { clinicId: clinicAId, patientId: patientA4 },
    });
    expect(after).toBeGreaterThan(before);

    const profile = await getPatientProfile(nurseA, patientA4);
    expect(profile.medicalHistory.length).toBeGreaterThan(0);
    expect(profile.allergies.length).toBeGreaterThan(0);
    expect(profile.medications.length).toBeGreaterThan(0);

    const audit = await prisma.auditLog.findFirst({
      where: { clinicId: clinicAId, patientId: patientA4 },
      orderBy: { createdAt: "desc" },
    });
    expect(audit?.actorUserId).toBe(nurseA.userId);
  });

  it("lets a doctor add structured medical records and soft-removes one", async () => {
    await addMedicalHistory(doctorA, patientA1, medicalInput());
    await addMedicalHistory(
      doctorA,
      patientA1,
      medicalInput({ category: "SURGERY", title: "Appendectomy", onsetDate: "2015-05-01" }),
    );
    await addAllergy(doctorA, patientA1, allergyInput());
    await addMedication(doctorA, patientA1, medicationInput());

    const records = await prisma.medicalHistory.findMany({
      where: { clinicId: clinicAId, patientId: patientA1, deletedAt: null },
    });
    expect(records).toHaveLength(2);

    await archiveMedicalHistory(doctorA, patientA1, records[0]!.id);
    const remaining = await prisma.medicalHistory.findMany({
      where: { clinicId: clinicAId, patientId: patientA1, deletedAt: null },
    });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.id).not.toBe(records[0]!.id);

    const profile = await getPatientProfile(doctorA, patientA1);
    expect(profile.medicalHistory).toHaveLength(1);
    expect(profile.allergies).toHaveLength(1);
    expect(profile.medications).toHaveLength(1);
    expect(profile.medicalHistory[0]?.recordedByName).toBe(doctorA.userName);
  });

  it("denies super_admin direct service access to a clinic patient", async () => {
    const superAdminCtx: TenantContext = {
      ...adminA,
      role: Role.SUPER_ADMIN,
      permissions: permissionsForRole(Role.SUPER_ADMIN),
    };

    expect(
      superAdminCtx.permissions.includes(Permission.PATIENT_READ),
    ).toBe(false);
    await expect(
      getPatientProfile(superAdminCtx, patientA1),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("blocks cross-clinic profile reads and records the attempt", async () => {
    await expect(
      getPatientProfile(adminA, patientB1),
    ).rejects.toBeInstanceOf(NotFoundError);

    const denied = await prisma.securityEvent.findFirst({
      where: {
        clinicId: clinicAId,
        actorUserId: adminA.userId,
        eventType: "PERMISSION_DENIED",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(denied).not.toBeNull();
    const metadata = denied?.metadata as { resourceType?: string; resourceId?: string } | null;
    expect(metadata?.resourceType).toBe("patient");
    expect(metadata?.resourceId).toBe(patientB1);
  });
});

describe("soft archive and activity history", () => {
  it("lets the owner archive a patient and hides it from the default directory", async () => {
    await archivePatient(ownerA, patientA4, "Duplicate record confirmed");

    const archived = await prisma.patient.findUniqueOrThrow({ where: { id: patientA4 } });
    expect(archived.deletedAt).not.toBeNull();
    expect(archived.archivedAt).not.toBeNull();
    expect(archived.archivedById).toBe(ownerA.userId);
    expect(archived.archivedReason).toBe("Duplicate record confirmed");

    const active = await listPatients(adminA, {
      q: "",
      status: "",
      archived: "active",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(active.total).toBe(3);
    expect(active.rows.map((row) => row.id)).not.toContain(patientA4);

    const archivedOnly = await listPatients(adminA, {
      q: "",
      status: "",
      archived: "archived",
      page: 1,
      pageSize: 10,
      sort: "registered",
      dir: "desc",
    });
    expect(archivedOnly.total).toBe(1);
    expect(archivedOnly.rows[0]?.id).toBe(patientA4);

    const detail = await getPatientProfile(ownerA, patientA4);
    expect(detail.archivedAt).not.toBeNull();
    expect(detail.archivedReason).toBe("Duplicate record confirmed");
  });

  it("writes audit rows for create, edit and archive, newest first", async () => {
    const activity = await listPatientActivity(adminA, patientA4);
    expect(activity.map((row) => row.action)).toContain("patient.created");
    expect(activity.map((row) => row.action)).toContain("patient.archived");
    expect(activity[0]?.action).toBe("patient.archived");

    const a1Activity = await listPatientActivity(doctorA, patientA1);
    expect(a1Activity.map((row) => row.action)).toContain("patient.updated");
    expect(a1Activity.map((row) => row.action)).toContain("patient.medical_history.created");
    expect(a1Activity.map((row) => row.action)).toContain("patient.allergy.created");
    expect(a1Activity.map((row) => row.action)).toContain("patient.medication.created");
    expect(
      a1Activity.every((row, index) =>
        index === 0
          ? true
          : row.createdAt <= a1Activity[index - 1]!.createdAt,
      ),
    ).toBe(true);
  });
});
