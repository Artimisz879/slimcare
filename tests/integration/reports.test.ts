import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
import type { MeasurementInput } from "@/modules/progress/schemas";
import { recordMeasurement } from "@/modules/progress/service";
import {
  buildClinicActivityReport,
  generateClinicActivityPdf,
  generatePatientProgressPdf,
} from "@/modules/reporting/service";
import { GET as reportRouteGet } from "@/app/(clinic)/c/[clinicSlug]/reports/download/route";

/**
 * PDF route/report integration coverage. The route is called with a real
 * session cookie resolved by the mocked `next/headers` store, so authentication,
 * clinic scoping, PDF bytes and the audit trail all hit the real database.
 */

const sessionState = vi.hoisted(() => ({ token: null as string | null }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "slimcare_session" && sessionState.token
        ? { name, value: sessionState.token }
        : undefined,
    set: () => undefined,
  }),
}));

const PASSWORD = "Report-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const clinicIds: string[] = [];
const userIds: string[] = [];

let clinicAId = "";
let clinicASlug = "";
let patientA = "";
let patientB = "";
let adminA!: TenantContext;
let doctorA!: TenantContext;
let nurseA!: TenantContext;
let adminToken = "";
let nurseToken = "";
let doctorToken = "";

function measurementInput(overrides: Partial<MeasurementInput> = {}): MeasurementInput {
  return {
    measuredAt: "2026-11-10",
    weight: 78,
    weightUnit: "kg",
    height: 172,
    heightUnit: "cm",
    waistCm: 88,
    systolic: 122,
    diastolic: 78,
    note: "Report visit",
    ...overrides,
  };
}

async function makeClinic(label: string) {
  const clinic = await prisma.clinic.create({
    data: {
      name: `Phase 6 Reports ${label} ${suffix}`,
      slug: `phase6-reports-${label}-${suffix}`,
      legalName: `SlimCare ${label} Sdn Bhd`,
      registrationNo: `REG-${label}-${suffix}`,
      email: `clinic-${label}@example.test`,
      phone: "+60 3-1234 5678",
      addressLine1: "1 Jalan Report",
      city: "Kuala Lumpur",
      state: "Wilayah Persekutuan",
      postcode: "50000",
      timezone: "Asia/Kuala_Lumpur",
      status: "ACTIVE",
      patientCodePrefix: "SC",
      nextPatientNumber: 1,
    },
  });
  clinicIds.push(clinic.id);
  return clinic;
}

async function makeUser(
  clinicId: string,
  slug: string,
  role: Role,
  label: string,
): Promise<{ ctx: TenantContext; token: string }> {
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
  const email = `phase6-report-${label}-${suffix}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      fullName: `Phase 6 Report ${label}`,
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
  return {
    ctx: await resolveTenantContext(auth, slug),
    token: session.token,
  };
}

async function makePatient(
  clinicId: string,
  code: string,
  name: string,
  createdAt?: Date,
) {
  const patient = await prisma.patient.create({
    data: {
      clinicId,
      patientCode: code,
      fullName: name,
      normalizedName: name.toLowerCase(),
      registrationStatus: RegistrationStatus.REVIEWED,
      registrationSource: "staff_created",
      ...(createdAt ? { createdAt } : {}),
    },
  });
  return patient.id;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const clinicA = await makeClinic("a");
  const clinicB = await makeClinic("b");
  clinicAId = clinicA.id;
  clinicASlug = clinicA.slug;

  const admin = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "admin-a");
  adminA = admin.ctx;
  adminToken = admin.token;
  const doctor = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "doctor-a");
  doctorA = doctor.ctx;
  doctorToken = doctor.token;
  const nurse = await makeUser(clinicA.id, clinicA.slug, Role.CLINIC_MEMBER, "nurse-a");
  nurseA = nurse.ctx;
  nurseToken = nurse.token;
  await makeUser(clinicB.id, clinicB.slug, Role.CLINIC_MEMBER, "admin-b");

  patientA = await makePatient(
    clinicA.id,
    "SC-000001",
    "Report Patient A",
    new Date("2026-11-15T03:00:00.000Z"),
  );
  patientB = await makePatient(
    clinicB.id,
    "SC-000001",
    "Report Patient B",
    new Date("2026-11-15T03:00:00.000Z"),
  );

  await recordMeasurement(adminA, patientA, measurementInput({ measuredAt: "2026-11-01", weight: 80 }));
  await recordMeasurement(doctorA, patientA, measurementInput({ measuredAt: "2026-11-20", weight: 77 }));
});

afterAll(async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      "SELECT set_config('slimcare.progress_history_maintenance', 'on', true)",
    );
    if (clinicIds.length > 0) {
      await tx.progressRecord.deleteMany({ where: { clinicId: { in: clinicIds } } });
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

function pdfMagic(bytes: Uint8Array): string {
  return Buffer.from(bytes.subarray(0, 4)).toString("ascii");
}

describe("report data access", () => {
  it("builds a patient report with clinic details, measurements and BMI", async () => {
    const report = await generatePatientProgressPdf(adminA, patientA);
    expect(pdfMagic(report.bytes)).toBe("%PDF");
    expect(report.bytes.byteLength).toBeGreaterThan(1_000);
    expect(report.filename).toMatch(/^progress-SC-000001-\d{4}-\d{2}-\d{2}\.pdf$/);

    const audits = await prisma.auditLog.findMany({
      where: {
        clinicId: clinicAId,
        action: "report_generated",
        patientId: patientA,
      },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    expect(audits[0].actorUserId).toBe(adminA.userId);
  });

  it("builds a clinic activity report for registrations in the date range", async () => {
    const data = await buildClinicActivityReport(adminA, "2026-11-01", "2026-11-30");
    expect(data.totalRegistrations).toBe(1);
    expect(data.registrations[0].patientCode).toBe("SC-000001");
    expect(data.registrations[0].fullName).toBe("Report Patient A");

    const generated = await generateClinicActivityPdf(adminA, "2026-11-01", "2026-11-30");
    expect(pdfMagic(generated.bytes)).toBe("%PDF");
    expect(generated.bytes.byteLength).toBeGreaterThan(1_000);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        clinicId: clinicAId,
        action: "report_generated",
        actorUserId: adminA.userId,
        entityId: null,
      },
    });
    expect(JSON.stringify(audit.changes)).toContain("clinic_activity");
  });

  it("denies wrong-clinic patients with 404 and a security event", async () => {
    const before = await prisma.securityEvent.count({
      where: { clinicId: clinicAId },
    });
    await expect(generatePatientProgressPdf(adminA, patientB)).rejects.toMatchObject({
      name: "NotFoundError",
    });
    const after = await prisma.securityEvent.count({ where: { clinicId: clinicAId } });
    expect(after).toBeGreaterThan(before);
  });

  it("lets a member export a report and record measurements", async () => {
    const pdf = await generatePatientProgressPdf(nurseA, patientA);
    expect(pdf.filename).toContain("progress");
    expect(Buffer.from(pdf.bytes).subarray(0, 4).toString()).toBe("%PDF");

    const created = await recordMeasurement(
      nurseA,
      patientA,
      measurementInput({ measuredAt: "2026-11-25", systolic: 118, diastolic: 74 }),
    );
    expect(created.id).toBeTruthy();
  });
});

describe("streamed PDF route", () => {
  it("returns 200 application/pdf with %PDF magic bytes for authorised staff", async () => {
    sessionState.token = adminToken;
    const response = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=patient&patientId=${patientA}`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toContain("no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(pdfMagic(bytes)).toBe("%PDF");

    const auditCount = await prisma.auditLog.count({
      where: { clinicId: clinicAId, action: "report_generated" },
    });
    expect(auditCount).toBeGreaterThanOrEqual(1);
  });

  it("streams the clinic activity PDF", async () => {
    sessionState.token = adminToken;
    const response = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=activity&from=2026-11-01&to=2026-11-30`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(pdfMagic(bytes)).toBe("%PDF");
  });

  it("denies wrong-clinic patient ids and unauthenticated requests", async () => {
    sessionState.token = adminToken;
    const wrongClinic = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=patient&patientId=${patientB}`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(wrongClinic.status).toBe(404);

    sessionState.token = null;
    const anonymous = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=patient&patientId=${patientA}`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("content-type")).toContain("text/plain");
  });

  it("lets a member download their clinic's patient PDF", async () => {
    sessionState.token = nurseToken;
    const response = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=patient&patientId=${patientA}`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/pdf");
  });

  it("allows a doctor to download", async () => {
    sessionState.token = doctorToken;
    const response = await reportRouteGet(
      new Request(
        `http://localhost/c/${clinicASlug}/reports/download?type=patient&patientId=${patientA}`,
      ),
      { params: Promise.resolve({ clinicSlug: clinicASlug }) },
    );
    expect(response.status).toBe(200);
    expect(pdfMagic(new Uint8Array(await response.arrayBuffer()))).toBe("%PDF");
  });
});
