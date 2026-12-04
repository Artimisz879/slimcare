import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  RegistrationStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { normalizePhoneMY } from "@/modules/intake/duplicate";
import { provisionPatientAccount, type PortalContext } from "@/modules/portal/service";
import { addActivityToToday, getPortalActivityOverview, setActivityStatus } from "@/modules/activities/service";
import { clinicDateOnly, dayStartUtc } from "@/modules/portal/daily";

/**
 * Activity-library integration coverage against the real PostgreSQL database.
 * Synthetic clinics only. Proves tenant isolation, per-day dedupe, snapshotting,
 * completion corrections and audit trails.
 */

const PASSWORD = "Activity-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const digitTag = Date.now().toString().slice(-7);
const clinicIds: string[] = [];

let clinicA!: { id: string; name: string; slug: string; timezone: string };
let clinicB!: { id: string; name: string; slug: string; timezone: string };
let ctxA!: PortalContext;
let ctxB!: PortalContext;

function phoneFor(offset: number): string {
  return `01${digitTag}${offset}`.slice(0, 11);
}

async function makeClinic(label: string) {
  const record = await prisma.clinic.create({
    data: {
      name: `Activity Lab ${label} ${suffix}`,
      slug: `activity-lab-${label}-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
      patientCodePrefix: "ACT",
      nextPatientNumber: 1,
    },
  });
  clinicIds.push(record.id);
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    timezone: record.timezone,
  };
}

async function makePatient(
  clinic: { id: string },
  code: string,
  name: string,
  phone: string,
) {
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
  const account = await provisionPatientAccount({
    clinicId: clinic.id,
    patientId: patient.id,
    phone,
    password: PASSWORD,
  });
  if (!account.ok) {
    throw new Error(`account provision failed: ${account.message}`);
  }
  return { patientId: patient.id, accountId: account.accountId, patient };
}

function ctxFor(
  clinic: { id: string; name: string; slug: string; timezone: string },
  patient: { patientId: string; accountId: string; patient: { fullName: string; patientCode: string } },
  phone: string,
): PortalContext {
  return {
    accountId: patient.accountId,
    patientId: patient.patientId,
    clinicId: clinic.id,
    clinicName: clinic.name,
    clinicSlug: clinic.slug,
    clinicTimezone: clinic.timezone,
    patientName: patient.patient.fullName,
    patientCode: patient.patient.patientCode,
    phone,
  };
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  clinicA = await makeClinic("a");
  clinicB = await makeClinic("b");

  const phoneA = phoneFor(1);
  const phoneB = phoneFor(2);
  const patientA = await makePatient(clinicA, "ACT-000001", "Activity Patient A", phoneA);
  const patientB = await makePatient(clinicB, "ACT-000001", "Activity Patient B", phoneB);

  ctxA = ctxFor(clinicA, patientA, phoneA);
  ctxB = ctxFor(clinicB, patientB, phoneB);
});

afterAll(async () => {
  await prisma.patientActivity.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patientLoginAccount.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patientConsent.deleteMany({
    where: { clinicId: { in: clinicIds } },
  });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("activity library — planning and completion", () => {
  it("starts empty for a new patient, with no fabricated rows", async () => {
    const overview = await getPortalActivityOverview(ctxA);
    expect(overview.today).toEqual([]);
    expect(overview.history).toEqual([]);
    expect(overview.summary.weekCompleted).toBe(0);
    expect(overview.summary.today.percent).toBe(0);
  });

  it("adds an activity to today's plan with a snapshot of the catalogue entry", async () => {
    const result = await addActivityToToday(ctxA, "walk-easy-15");
    expect(result.ok).toBe(true);

    const overview = await getPortalActivityOverview(ctxA);
    expect(overview.today).toHaveLength(1);
    expect(overview.today[0]).toMatchObject({
      key: "walk-easy-15",
      name: "Easy-paced walk",
      category: "WALKING",
      minutes: 15,
      status: "PLANNED",
    });

    const row = await prisma.patientActivity.findFirstOrThrow({
      where: { clinicId: ctxA.clinicId, patientId: ctxA.patientId },
    });
    expect(row.clinicId).toBe(ctxA.clinicId);
    expect(row.patientId).toBe(ctxA.patientId);
  });

  it("is idempotent: adding twice keeps one row for the day", async () => {
    const second = await addActivityToToday(ctxA, "walk-easy-15");
    expect(second.ok).toBe(true);
    const count = await prisma.patientActivity.count({
      where: { clinicId: ctxA.clinicId, patientId: ctxA.patientId },
    });
    expect(count).toBe(1);
  });

  it("rejects an unknown activity key", async () => {
    const result = await addActivityToToday(ctxA, "not-a-real-activity");
    expect(result.ok).toBe(false);
  });

  it("completes an activity and updates the daily percentage", async () => {
    await addActivityToToday(ctxA, "stretch-neck-shoulders");
    const done = await setActivityStatus(ctxA, "walk-easy-15", "COMPLETED");
    expect(done.ok).toBe(true);

    const overview = await getPortalActivityOverview(ctxA);
    expect(overview.summary.today.completed).toBe(1);
    expect(overview.summary.today.planned).toBe(1);
    expect(overview.summary.today.percent).toBe(50);
    expect(overview.summary.today.completedMinutes).toBe(15);
    expect(overview.summary.hasPendingToday).toBe(true);

    const row = await prisma.patientActivity.findFirstOrThrow({
      where: {
        clinicId: ctxA.clinicId,
        patientId: ctxA.patientId,
        activityKey: "walk-easy-15",
      },
    });
    expect(row.status).toBe("COMPLETED");
    expect(row.completedAt).not.toBeNull();
  });

  it("lets a patient correct an accidental completion without deleting history", async () => {
    const undone = await setActivityStatus(ctxA, "walk-easy-15", "PLANNED");
    expect(undone.ok).toBe(true);

    const row = await prisma.patientActivity.findFirstOrThrow({
      where: {
        clinicId: ctxA.clinicId,
        patientId: ctxA.patientId,
        activityKey: "walk-easy-15",
      },
    });
    expect(row.status).toBe("PLANNED");
    expect(row.completedAt).toBeNull();

    const corrections = await prisma.auditLog.count({
      where: {
        clinicId: ctxA.clinicId,
        patientId: ctxA.patientId,
        action: "activity.status.changed",
      },
    });
    // add + complete + undo have each written an audit row.
    expect(corrections).toBeGreaterThanOrEqual(2);
  });

  it("re-adding a skipped activity revives it as planned", async () => {
    await setActivityStatus(ctxA, "stretch-neck-shoulders", "SKIPPED");
    const revived = await addActivityToToday(ctxA, "stretch-neck-shoulders");
    expect(revived.ok).toBe(true);
    const overview = await getPortalActivityOverview(ctxA);
    const row = overview.today.find((item) => item.key === "stretch-neck-shoulders");
    expect(row?.status).toBe("PLANNED");
  });

  it("does not un-complete an activity when it is added again", async () => {
    await setActivityStatus(ctxA, "walk-easy-15", "COMPLETED");
    const again = await addActivityToToday(ctxA, "walk-easy-15");
    expect(again.ok).toBe(true);
    const row = await prisma.patientActivity.findFirstOrThrow({
      where: {
        clinicId: ctxA.clinicId,
        patientId: ctxA.patientId,
        activityKey: "walk-easy-15",
      },
    });
    expect(row.status).toBe("COMPLETED");
  });

  it("allows completing straight from the library without planning first", async () => {
    const result = await setActivityStatus(ctxA, "home-laundry", "COMPLETED");
    expect(result.ok).toBe(true);
    const overview = await getPortalActivityOverview(ctxA);
    const row = overview.today.find((item) => item.key === "home-laundry");
    expect(row?.status).toBe("COMPLETED");
  });

  it("records completed activities in the history window", async () => {
    const overview = await getPortalActivityOverview(ctxA);
    const keys = overview.history.map((row) => row.key);
    expect(keys).toContain("home-laundry");
    expect(overview.summary.weekCompleted).toBeGreaterThanOrEqual(1);
  });

  it("keeps the stored day aligned with the clinic calendar date", async () => {
    const row = await prisma.patientActivity.findFirstOrThrow({
      where: { clinicId: ctxA.clinicId, patientId: ctxA.patientId },
    });
    const today = clinicDateOnly(new Date(), clinicA.timezone);
    expect(row.activityDate.getTime()).toBe(dayStartUtc(today).getTime());
  });
});

describe("activity library — tenant isolation", () => {
  it("never returns another clinic's activity rows", async () => {
    const overviewB = await getPortalActivityOverview(ctxB);
    expect(overviewB.today).toEqual([]);
    expect(overviewB.history).toEqual([]);
    expect(overviewB.summary.weekCompleted).toBe(0);
  });

  it("scopes writes to the session's own patient, even for the same activity key", async () => {
    await setActivityStatus(ctxB, "walk-easy-15", "COMPLETED");

    const rowsA = await prisma.patientActivity.findMany({
      where: { clinicId: ctxA.clinicId, patientId: ctxA.patientId, activityKey: "walk-easy-15" },
    });
    const rowsB = await prisma.patientActivity.findMany({
      where: { clinicId: ctxB.clinicId, patientId: ctxB.patientId, activityKey: "walk-easy-15" },
    });

    expect(rowsA).toHaveLength(1);
    expect(rowsB).toHaveLength(1);
    expect(rowsA[0]!.id).not.toBe(rowsB[0]!.id);
    expect(rowsA[0]!.patientId).toBe(ctxA.patientId);
    expect(rowsB[0]!.patientId).toBe(ctxB.patientId);
  });

  it("enforces one row per patient, activity and day at the database level", async () => {
    const existing = await prisma.patientActivity.findFirstOrThrow({
      where: { clinicId: ctxA.clinicId, patientId: ctxA.patientId },
    });
    await expect(
      prisma.patientActivity.create({
        data: {
          clinicId: existing.clinicId,
          patientId: existing.patientId,
          activityKey: existing.activityKey,
          activityName: existing.activityName,
          category: existing.category,
          difficulty: existing.difficulty,
          durationMinutes: existing.durationMinutes,
          activityDate: existing.activityDate,
          status: "PLANNED",
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects a row that pairs a patient with another clinic", async () => {
    const patientB = await prisma.patient.findFirstOrThrow({
      where: { clinicId: ctxB.clinicId },
    });
    await expect(
      prisma.patientActivity.create({
        data: {
          clinicId: ctxA.clinicId,
          patientId: patientB.id,
          activityKey: "walk-easy-15",
          activityName: "Easy-paced walk",
          category: "WALKING",
          difficulty: "GENTLE",
          durationMinutes: 15,
          activityDate: dayStartUtc("2026-01-01"),
          status: "PLANNED",
        },
      }),
    ).rejects.toThrow();
  });
});
