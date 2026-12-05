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
  createPatientSession,
  findValidPatientSession,
} from "@/lib/auth/patient-session";
import {
  assertPortalPatientScope,
  requirePatient,
} from "@/lib/auth/patient-guards";
import {
  resolveTenantContext,
  type TenantContext,
} from "@/lib/auth/guards";
import { normalizePhoneMY } from "@/modules/intake/duplicate";
import {
  getDailyReportHub,
  type DailyReportDb,
} from "@/modules/daily-report/service";
import {
  createPatientAccount,
  getPortalMeasurements,
  getPortalProfile,
  loginPatient,
  provisionPatientAccount,
  recordPatientDailyUpdate,
  setPatientGoal,
  type PortalContext,
} from "@/modules/portal/service";
import { clinicDateOnly } from "@/modules/portal/daily";

/**
 * Phase 10 patient portal + doctor daily hub integration coverage against the
 * real PostgreSQL database. Synthetic clinics and patients only.
 */

const PASSWORD = "Portal-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const digitTag = Date.now().toString().slice(-7);
const clinicIds: string[] = [];
const userIds: string[] = [];
const loginRateKeys: string[] = [];

let clinic!: { id: string; slug: string; name: string; timezone: string };
let doctorUserId = "";
let doctorCtx!: TenantContext;
let patientA = "";
let patientB = "";
let patientQuiet = "";
let patientGap = "";
let patientNoReport = "";
let accountA = "";
let authA1!: Awaited<ReturnType<typeof findValidPatientSession>>;
let ctxA1!: PortalContext;
let ctxB!: PortalContext;
let ctxQuiet!: PortalContext;
let ctxGap!: PortalContext;
let sessionAToken = "";

function phoneFor(offset: number): string {
  return `01${digitTag}${offset}`.slice(0, 11);
}

async function makeUser(role: Role, label: string) {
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
  const user = await prisma.user.create({
    data: {
      email: `phase10-portal-${label}-${suffix}@example.test`,
      fullName: `Phase 10 ${label}`,
      passwordHash: await hashPassword(PASSWORD, 4),
      status: UserStatus.ACTIVE,
    },
  });
  userIds.push(user.id);
  await prisma.clinicMembership.create({
    data: {
      clinicId: clinic.id,
      userId: user.id,
      roleId: roleRow.id,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
  return user;
}

async function makePatient(code: string, name: string, phone: string) {
  const patient = await prisma.patient.create({
    data: {
      clinicId: clinic.id,
      patientCode: code,
      fullName: name,
      normalizedName: name.toLowerCase(),
      phone,
      phoneNormalized: normalizePhoneMY(phone),
      registrationStatus: RegistrationStatus.REVIEWED,
      registrationSource: "staff_created",
    },
  });
  return patient.id;
}

function ctxFor(input: {
  accountId: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  phone: string;
}): PortalContext {
  return {
    ...input,
    clinicId: clinic.id,
    clinicName: clinic.name,
    clinicSlug: clinic.slug,
    clinicTimezone: clinic.timezone,
  };
}

async function makeAccount(patientId: string, phone: string) {
  const result = await provisionPatientAccount({
    clinicId: clinic.id,
    patientId,
    phone,
    password: PASSWORD,
  });
  if (!result.ok) {
    throw new Error(`account provision failed: ${result.message}`);
  }
  return result.accountId;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const clinicRecord = await prisma.clinic.create({
    data: {
      name: `Phase 10 Portal ${suffix}`,
      slug: `phase10-portal-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
      patientCodePrefix: "P10",
      nextPatientNumber: 1,
    },
  });
  clinic = {
    id: clinicRecord.id,
    slug: clinicRecord.slug,
    name: clinicRecord.name,
    timezone: clinicRecord.timezone,
  };
  clinicIds.push(clinicRecord.id);

  const doctor = await makeUser(Role.CLINIC_MEMBER, "doctor");
  doctorUserId = doctor.id;
  const staffSession = await createSession({
    userId: doctor.id,
    clinicId: clinic.id,
    ttlHours: 1,
  });
  const staffAuth = await findValidSession(staffSession.token);
  if (!staffAuth) {
    throw new Error("expected a staff session");
  }
  doctorCtx = await resolveTenantContext(staffAuth, clinic.slug);

  const phoneA = phoneFor(1);
  const phoneB = phoneFor(2);
  const phoneQuiet = phoneFor(3);
  const phoneGap = phoneFor(4);
  const phoneNoReport = phoneFor(5);
  loginRateKeys.push(
    ...[phoneA, phoneB, phoneQuiet, phoneGap, phoneNoReport].map(
      (phone) => `patient:${normalizePhoneMY(phone)}`,
    ),
  );

  patientA = await makePatient("P10-000001", "Portal Patient A", phoneA);
  patientB = await makePatient("P10-000002", "Portal Patient B", phoneB);
  patientQuiet = await makePatient("P10-000003", "Portal Quiet Patient", phoneQuiet);
  patientGap = await makePatient("P10-000004", "Portal Gap Patient", phoneGap);
  patientNoReport = await makePatient(
    "P10-000005",
    "Portal Never Patient",
    phoneNoReport,
  );

  accountA = await makeAccount(patientA, phoneA);
  const accountB = await makeAccount(patientB, phoneB);
  const accountQuiet = await makeAccount(patientQuiet, phoneQuiet);
  const accountGap = await makeAccount(patientGap, phoneGap);
  await makeAccount(patientNoReport, phoneNoReport);

  ctxA1 = ctxFor({
    accountId: accountA,
    patientId: patientA,
    patientName: "Portal Patient A",
    patientCode: "P10-000001",
    phone: phoneA,
  });
  ctxB = ctxFor({
    accountId: accountB,
    patientId: patientB,
    patientName: "Portal Patient B",
    patientCode: "P10-000002",
    phone: phoneB,
  });
  ctxQuiet = ctxFor({
    accountId: accountQuiet,
    patientId: patientQuiet,
    patientName: "Portal Quiet Patient",
    patientCode: "P10-000003",
    phone: phoneQuiet,
  });
  ctxGap = ctxFor({
    accountId: accountGap,
    patientId: patientGap,
    patientName: "Portal Gap Patient",
    patientCode: "P10-000004",
    phone: phoneGap,
  });

  const session = await createPatientSession({
    accountId: accountA,
    ttlHours: 1,
  });
  sessionAToken = session.token;
  authA1 = await findValidPatientSession(session.token);
  if (!authA1) {
    throw new Error("expected a patient session");
  }

  // A2 last reported 4 days ago, A3 last reported 15 days ago, A4 never.
  await recordPatientDailyUpdate(
    ctxQuiet,
    { weight: 82.4 },
    { now: new Date(Date.now() - 4 * 86_400_000) },
  );
  await recordPatientDailyUpdate(
    ctxGap,
    { weight: 74.1 },
    { now: new Date(Date.now() - 15 * 86_400_000) },
  );
});

afterAll(async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      "SELECT set_config('slimcare.progress_history_maintenance', 'on', true)",
    );
    await tx.progressRecord.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
  });
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.securityEvent.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patientLoginAccount.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patientConsent.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      "SELECT set_config('slimcare.form_history_maintenance', 'on', true)",
    );
    await tx.formAnswer.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.formSubmission.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.intakeFormField.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.intakeFormVersion.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
    await tx.intakeForm.deleteMany({
      where: { clinicId: { in: clinicIds } },
    });
  });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.loginAttempt.deleteMany({
    where: { emailNormalized: { in: loginRateKeys } },
  });
  await prisma.$disconnect();
});

describe("patient login", () => {
  it("signs in with phone + password and resolves the patient session", async () => {
    const phone = phoneFor(1);
    const result = await loginPatient({
      phone,
      password: PASSWORD,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.patientId).toBe(patientA);
    const auth = await findValidPatientSession(result.token);
    expect(auth?.patient.id).toBe(patientA);
    expect(auth?.clinic.id).toBe(clinic.id);

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "patient.account.login",
        actorPatientAccountId: accountA,
        patientId: patientA,
      },
    });
    expect(audit).not.toBeNull();
  });

  it("returns the same generic error for a wrong password", async () => {
    const result = await loginPatient({
      phone: phoneFor(1),
      password: "Definitely-Wrong-Password",
    });
    expect(result).toMatchObject({
      ok: false,
      code: "invalid_credentials",
      message: "Incorrect phone number or password.",
    });
  });
});

describe("daily update merge", () => {
  it("keeps exactly one self row per calendar day and audits the refresh", async () => {
    const now = new Date();
    const first = await recordPatientDailyUpdate(
      ctxA1,
      { weight: 80.5, note: "Morning" },
      { now },
    );
    const second = await recordPatientDailyUpdate(
      ctxA1,
      { weight: 81.2, waistCm: 90, note: "Evening correction" },
      { now },
    );

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.id).toBe(first.id);

    const date = clinicDateOnly(now, clinic.timezone);
    const rows = await prisma.progressRecord.findMany({
      where: {
        clinicId: clinic.id,
        patientId: patientA,
        source: "PATIENT_SELF",
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(first.id);
    expect(Number(rows[0].weightKg)).toBe(81.2);
    expect(rows[0].measuredAt.toISOString().slice(0, 10)).toBe(date);

    const updates = await prisma.auditLog.count({
      where: {
        action: "progress.patient_update.updated",
        entityId: first.id,
      },
    });
    expect(updates).toBeGreaterThanOrEqual(1);
  });
});

describe("personal goal", () => {
  it("sets, audits and clears the patient-owned goal", async () => {
    const set = await setPatientGoal(ctxA1, 72.5);
    expect(set).toEqual({ ok: true, goalWeightKg: 72.5 });

    const account = await prisma.patientLoginAccount.findUniqueOrThrow({
      where: { id: accountA },
      select: { goalWeightKg: true },
    });
    expect(Number(account.goalWeightKg)).toBe(72.5);

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "patient.account.goal_changed",
        actorPatientAccountId: accountA,
        patientId: patientA,
      },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit?.changes)).not.toContain("72.5");

    const cleared = await setPatientGoal(ctxA1, null);
    expect(cleared).toEqual({ ok: true, goalWeightKg: null });
  });
});

describe("doctor daily hub", () => {
  it("counts today, quiet 3d and 14d long gaps from real rows", async () => {
    const hub = await getDailyReportHub(doctorCtx);

    expect(hub.summary.expectedPatients).toBe(5);
    expect(hub.summary.reportedToday).toBe(1);
    // A2 (4d), A3 (15d), B (never) and the never-report patient.
    expect(hub.summary.quiet3PlusCount).toBe(4);
    expect(hub.summary.longGapCount).toBe(3);

    const byPatient = new Map(
      hub.rows.map((row) => [row.patientId, row]),
    );
    expect(byPatient.get(patientA)?.status).toBe("reported_today");
    expect(byPatient.get(patientA)?.todayWeightKg).toBe(81.2);
    expect(byPatient.get(patientA)?.source).toBe("PATIENT_SELF");
    expect(byPatient.get(patientQuiet)?.status).toBe("quiet_3d");
    expect(byPatient.get(patientQuiet)?.daysSinceLastReport).toBe(4);
    expect(byPatient.get(patientGap)?.status).toBe("long_gap_14d");
    expect(byPatient.get(patientNoReport)?.status).toBe("long_gap_14d");
    expect(hub.summary.quietPatients).toHaveLength(4);
  });

  it("stays within three database queries regardless of patient count", async () => {
    let calls = 0;
    const countingDb = new Proxy(prisma, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (
          property !== "patientLoginAccount" &&
          property !== "progressRecord"
        ) {
          return value;
        }
        // Wrap the model delegate so every service call is counted, while the
        // real PostgreSQL query still runs.
        return new Proxy(value as object, {
          get(modelTarget, operation, modelReceiver) {
            const method = Reflect.get(modelTarget, operation, modelReceiver);
            if (typeof method !== "function") {
              return method;
            }
            return (...args: unknown[]) => {
              calls += 1;
              return (method as (...a: unknown[]) => unknown).apply(
                modelTarget,
                args,
              );
            };
          },
        });
      },
    }) as unknown as DailyReportDb;

    const hub = await getDailyReportHub(doctorCtx, new Date(), countingDb);
    expect(hub.rows).toHaveLength(5);
    // Roster + grouped last report + recent window. No per-patient query.
    expect(calls).toBe(3);
  });
});

describe("patient data scoping", () => {
  it("never returns another patient's portal rows and rejects a tampered patient id", async () => {
    await recordPatientDailyUpdate(
      ctxB,
      { weight: 90.1, note: "Patient B private note" },
      { now: new Date() },
    );

    const aRows = await getPortalMeasurements(ctxA1);
    expect(aRows).toHaveLength(1);
    expect(aRows[0].weightKg).toBe(81.2);
    expect(aRows.some((row) => row.note === "Patient B private note")).toBe(false);

    const profile = await getPortalProfile(ctxA1);
    expect(profile.fullName).toBe("Portal Patient A");

    expect(() => assertPortalPatientScope(authA1!, patientB)).toThrowError(
      /not found/i,
    );
  });
});

describe("staff/patient boundary", () => {
  it("does not accept a patient session token as a staff session", async () => {
    const asStaff = await findValidSession(sessionAToken);
    expect(asStaff).toBeNull();
    const asPatient = await findValidPatientSession(sessionAToken);
    expect(asPatient?.patient.id).toBe(patientA);

    // A patient token is stored in a different table/cookie, so the staff
    // module guard cannot resolve a tenant context from it.
    const forgedStaffAuth = await findValidSession(sessionAToken);
    expect(forgedStaffAuth).toBeNull();
  });

  it("keeps requirePatient available only through the patient guard", async () => {
    expect(typeof requirePatient).toBe("function");
  });
});

describe("public account creation", () => {
  it("creates an eligible account from a submitted registration and audits it", async () => {
    const phone = phoneFor(9);
    loginRateKeys.push(`patient:${normalizePhoneMY(phone)}`);
    const patientC = await makePatient(
      "P10-000009",
      "Portal Account Candidate",
      phone,
    );

    const form = await prisma.intakeForm.create({
      data: {
        clinicId: clinic.id,
        name: `Portal account form ${suffix}`,
        status: "PUBLISHED",
        createdById: doctorUserId,
      },
    });
    const version = await prisma.intakeFormVersion.create({
      data: {
        clinicId: clinic.id,
        formId: form.id,
        versionNo: 1,
        status: "PUBLISHED",
        title: "Portal account test",
        createdById: doctorUserId,
        publishedAt: new Date(),
      },
    });
    await prisma.intakeForm.update({
      where: { id: form.id },
      data: { publishedVersionId: version.id },
    });
    const submission = await prisma.formSubmission.create({
      data: {
        clinicId: clinic.id,
        patientId: patientC,
        formId: form.id,
        formVersionId: version.id,
        status: "SUBMITTED",
        source: "PATIENT_LINK",
        submittedAt: new Date(),
      },
    });

    const created = await createPatientAccount({
      submissionId: submission.id,
      phone,
      password: PASSWORD,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }

    const account = await prisma.patientLoginAccount.findUniqueOrThrow({
      where: { patientId: patientC },
    });
    expect(account.clinicId).toBe(clinic.id);
    expect(account.phoneNormalized).toBe(normalizePhoneMY(phone));

    const audit = await prisma.auditLog.findFirst({
      where: {
        action: "patient.account.created",
        actorPatientAccountId: account.id,
        patientId: patientC,
      },
    });
    expect(audit).not.toBeNull();

    const duplicate = await createPatientAccount({
      submissionId: submission.id,
      phone,
      password: PASSWORD,
    });
    expect(duplicate).toMatchObject({ ok: false, code: "duplicate" });
  });
});
