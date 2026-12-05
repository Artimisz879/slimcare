import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MembershipStatus,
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
import {
  deleteMeasurement,
  getProgressSeries,
  listPatientMeasurements,
  listRecentMeasurements,
  recordMeasurement,
  updateMeasurement,
} from "@/modules/progress/service";
import type { MeasurementInput } from "@/modules/progress/schemas";

/**
 * Phase 6 progress-monitoring integration coverage against a real PostgreSQL
 * database. Synthetic clinics only; history, BMI, permissions and the
 * append-only database guard are all exercised without mocks.
 */

const PASSWORD = "Progress-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const clinicIds: string[] = [];
const userIds: string[] = [];

let clinicAId = "";
let patientA = "";
let patientB = "";
let ownerA!: TenantContext;
let adminA!: TenantContext;
let doctorA!: TenantContext;
let nurseA!: TenantContext;

function measurementInput(overrides: Partial<MeasurementInput> = {}): MeasurementInput {
  return {
    measuredAt: "2026-01-15",
    weight: 70,
    weightUnit: "kg",
    height: 175,
    heightUnit: "cm",
    waistCm: 84,
    systolic: 120,
    diastolic: 80,
    note: "Synthetic visit",
    ...overrides,
  };
}

async function makeClinic(label: string, nextPatientNumber: number) {
  const clinic = await prisma.clinic.create({
    data: {
      name: `Phase 6 ${label} ${suffix}`,
      slug: `phase6-progress-${label}-${suffix}`,
      timezone: "Asia/Kuala_Lumpur",
      status: "ACTIVE",
      patientCodePrefix: "SC",
      nextPatientNumber,
    },
  });
  clinicIds.push(clinic.id);
  return clinic;
}

async function makeUser(clinicId: string, slug: string, role: Role, label: string) {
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
  const email = `phase6-progress-${label}-${suffix}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `Phase 6 ${label}`,
      passwordHash: await hashPassword(PASSWORD, 4),
      status: UserStatus.ACTIVE,
    },
  });
  userIds.push(user.id);
  await prisma.clinicMembership.create({
    data: {
      clinicId,
      userId: user.id,
      roleId: roleRow.id,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
  const session = await createSession({ userId: user.id, clinicId, ttlHours: 1 });
  const auth = await findValidSession(session.token);
  if (!auth) {
    throw new Error("Expected a valid session");
  }
  return resolveTenantContext(auth, slug);
}

async function makePatient(clinicId: string, code: string, name: string) {
  const patient = await prisma.patient.create({
    data: {
      clinicId,
      patientCode: code,
      fullName: name,
      normalizedName: name.toLowerCase(),
      registrationStatus: RegistrationStatus.REVIEWED,
      registrationSource: "staff_created",
    },
  });
  return patient.id;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const clinicA = await makeClinic("a", 1);
  const clinicB = await makeClinic("b", 1);
  clinicAId = clinicA.id;

  ownerA = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_OWNER, "owner-a");
  adminA = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "admin-a");
  doctorA = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "doctor-a");
  nurseA = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "nurse-a");
  await makeUser(clinicB.id, clinicB.slug, Role.CLINIC_MEMBER, "admin-b");

  patientA = await makePatient(clinicA.id, "SC-000001", "Progress Patient A");
  patientB = await makePatient(clinicB.id, "SC-000001", "Progress Patient B");
});

afterAll(async () => {
  // The append-only trigger blocks normal deletes; teardown is the only place
  // that enables the documented maintenance GUC.
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      "SELECT set_config('slimcare.progress_history_maintenance', 'on', true)",
    );
    if (clinicIds.length > 0) {
      await tx.progressRecord.deleteMany({
        where: { clinicId: { in: clinicIds } },
      });
    }
  });
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.securityEvent.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("measurement history and BMI", () => {
  it("keeps two visits as history rows and stores the server-side BMI", async () => {
    const first = await recordMeasurement(
      adminA,
      patientA,
      measurementInput({ measuredAt: "2026-01-01", weight: 70, height: 175 }),
    );
    const second = await recordMeasurement(
      adminA,
      patientA,
      measurementInput({ measuredAt: "2026-02-01", weight: 75, height: 175 }),
    );

    const rows = await prisma.progressRecord.findMany({
      where: { clinicId: clinicAId, patientId: patientA },
      orderBy: { measuredAt: "asc" },
    });
    expect(rows).toHaveLength(2);
    expect(first.bmi).toBe(22.86);
    expect(second.bmi).toBe(24.49);
    expect(Number(rows[0].bmi)).toBe(22.86);
    expect(Number(rows[1].bmi)).toBe(24.49);
    // The first visit was not overwritten by the second.
    expect(Number(rows[0].weightKg)).toBe(70);
    expect(Number(rows[1].weightKg)).toBe(75);
  });

  it("converts pounds and metres before validating and storing", async () => {
    const created = await recordMeasurement(
      adminA,
      patientA,
      measurementInput({
        measuredAt: "2026-03-01",
        weight: 154.32,
        weightUnit: "lb",
        height: 1.75,
        heightUnit: "m",
      }),
    );
    const row = await prisma.progressRecord.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(Number(row.weightKg)).toBeCloseTo(70, 1);
    expect(Number(row.heightCm)).toBe(175);
    expect(Number(row.bmi)).toBe(22.86);
    expect(created.bmi).toBe(22.86);
  });

  it("returns chronological chart points and clinic-wide recent rows", async () => {
    await recordMeasurement(
      adminA,
      patientA,
      measurementInput({ measuredAt: "2026-04-01", weight: 72, height: 175 }),
    );
    const series = await getProgressSeries(adminA, patientA);
    const dates = series.map((point) => point.measuredAt.toISOString().slice(0, 10));
    expect(dates).toEqual([...dates].sort());
    expect(series.length).toBeGreaterThanOrEqual(4);
    expect(series.every((point) => point.bmiDisplay !== null)).toBe(true);

    const recent = await listRecentMeasurements(adminA, 30);
    expect(recent.length).toBeGreaterThanOrEqual(4);
    expect(recent[0].patientCode).toBe("SC-000001");
    expect(recent[0].patientName).toBe("Progress Patient A");
    const recentDates = recent.map((row) => row.measuredAt.getTime());
    expect(recentDates).toEqual([...recentDates].sort((a, b) => b - a));
  });

  it("rejects nonsense ranges without writing a row", async () => {
    const before = await prisma.progressRecord.count({
      where: { clinicId: clinicAId, patientId: patientA },
    });
    const invalidInputs: Array<Partial<MeasurementInput>> = [
      { weight: 19, height: 175 },
      { weight: 401, height: 175 },
      { weight: 70, height: 49 },
      { weight: 70, height: 251 },
      { systolic: 300, diastolic: 200 },
      { systolic: 80, diastolic: 120 },
      { systolic: 120, diastolic: undefined },
    ];
    for (const overrides of invalidInputs) {
      await expect(
        recordMeasurement(adminA, patientA, measurementInput(overrides)),
      ).rejects.toMatchObject({ name: "ProgressServiceError", code: "validation" });
    }
    await expect(
      recordMeasurement(
        adminA,
        patientA,
        measurementInput({
          weight: undefined,
          height: undefined,
          waistCm: undefined,
          systolic: undefined,
          diastolic: undefined,
        }),
      ),
    ).rejects.toMatchObject({ name: "ProgressServiceError" });

    const after = await prisma.progressRecord.count({
      where: { clinicId: clinicAId, patientId: patientA },
    });
    expect(after).toBe(before);
  });
});

describe("permissions and append-only history", () => {
  it("lets owner, administrator, doctor and nurse record measurements including blood pressure", async () => {
    const actors = [
      { ctx: ownerA, date: "2026-05-01" },
      { ctx: adminA, date: "2026-05-02" },
      { ctx: doctorA, date: "2026-05-03" },
      { ctx: nurseA, date: "2026-05-04" },
    ];
    for (const actor of actors) {
      const created = await recordMeasurement(
        actor.ctx,
        patientA,
        measurementInput({ measuredAt: actor.date, systolic: 118, diastolic: 76 }),
      );
      const row = await prisma.progressRecord.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(row.systolic).toBe(118);
      expect(row.diastolic).toBe(76);
      expect(row.recordedById).toBe(actor.ctx.userId);
    }
  });

  it("blocks nurse edits and deletes through the service", async () => {
    const row = await prisma.progressRecord.findFirstOrThrow({
      where: { clinicId: clinicAId, patientId: patientA },
      orderBy: { measuredAt: "asc" },
    });
    await expect(updateMeasurement(nurseA, row.id)).rejects.toMatchObject({
      name: "ForbiddenError",
    });
    await expect(deleteMeasurement(nurseA, row.id)).rejects.toMatchObject({
      name: "ForbiddenError",
    });
    const stillThere = await prisma.progressRecord.findUnique({
      where: { id: row.id },
    });
    expect(stillThere?.id).toBe(row.id);
  });

  it("rejects direct UPDATE and DELETE at the database level", async () => {
    const row = await prisma.progressRecord.findFirstOrThrow({
      where: { clinicId: clinicAId, patientId: patientA },
      orderBy: { measuredAt: "asc" },
    });
    await expect(
      prisma.$executeRawUnsafe(
        'UPDATE "progress_records" SET "weight_kg" = 99 WHERE "id" = $1::uuid',
        row.id,
      ),
    ).rejects.toThrow(/append-only/i);
    await expect(
      prisma.$executeRawUnsafe(
        'DELETE FROM "progress_records" WHERE "id" = $1::uuid',
        row.id,
      ),
    ).rejects.toThrow(/append-only/i);

    const unchanged = await prisma.progressRecord.findUniqueOrThrow({
      where: { id: row.id },
    });
    expect(Number(unchanged.weightKg)).toBe(Number(row.weightKg));
  });

  it("denies cross-clinic patient access and records a security event", async () => {
    const before = await prisma.securityEvent.count({
      where: { clinicId: clinicAId },
    });
    await expect(
      recordMeasurement(adminA, patientB, measurementInput()),
    ).rejects.toMatchObject({ name: "NotFoundError" });
    await expect(listPatientMeasurements(adminA, patientB)).rejects.toMatchObject({
      name: "NotFoundError",
    });
    const after = await prisma.securityEvent.count({ where: { clinicId: clinicAId } });
    expect(after).toBeGreaterThan(before);
  });

  it("writes an audit row without copying clinical values", async () => {
    const created = await recordMeasurement(
      doctorA,
      patientA,
      measurementInput({ measuredAt: "2026-06-01", weight: 81, height: 176 }),
    );
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        clinicId: clinicAId,
        action: "progress.measurement.recorded",
        entityId: created.id,
      },
    });
    expect(audit.patientId).toBe(patientA);
    expect(audit.actorUserId).toBe(doctorA.userId);
    const serialised = JSON.stringify(audit.changes);
    expect(serialised).toContain("weight");
    expect(serialised).not.toContain("81");
    expect(serialised).not.toContain("176");
  });
});
