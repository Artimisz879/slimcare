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
import { resolveTenantContext, type TenantContext } from "@/lib/auth/guards";
import { normalizePhoneMY } from "@/modules/intake/duplicate";
import { provisionPatientAccount, type PortalContext } from "@/modules/portal/service";
import {
  AppointmentServiceError,
  cancelAppointment,
  createAppointment,
  getNextPortalAppointment,
  listPortalAppointments,
  rescheduleAppointment,
} from "@/modules/appointments/service";
import { runDueJobs } from "@/modules/jobs/service";

/**
 * Appointments + in-app notifications + reminder jobs against the real database.
 * Synthetic clinics only. Proves tenant isolation, patient-safe fields and that
 * duplicate reminders are impossible.
 */

const PASSWORD = "Appointment-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const digitTag = Date.now().toString().slice(-7);
const clinicIds: string[] = [];
const userIds: string[] = [];

let clinicA!: { id: string; name: string; slug: string; timezone: string };
let clinicB!: { id: string; name: string; slug: string; timezone: string };
let staffCtx!: TenantContext;
let patientCtx!: PortalContext;
let patientCtxB!: PortalContext;
let patientIdA = "";
let patientIdB = "";

function phoneFor(offset: number): string {
  return `01${digitTag}${offset}`.slice(0, 11);
}

async function makeClinic(label: string) {
  const record = await prisma.clinic.create({
    data: {
      name: `Appointment Lab ${label} ${suffix}`,
      slug: `appointment-lab-${label}-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
      patientCodePrefix: "APT",
      nextPatientNumber: 1,
    },
  });
  clinicIds.push(record.id);
  return { id: record.id, name: record.name, slug: record.slug, timezone: record.timezone };
}

async function makePatient(clinicId: string, code: string, name: string, phone: string) {
  const patient = await prisma.patient.create({
    data: {
      clinicId,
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

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  clinicA = await makeClinic("a");
  clinicB = await makeClinic("b");

  const roleRow = await prisma.roleDefinition.upsert({
    where: { key: Role.CLINIC_MEMBER },
    update: {},
    create: { key: Role.CLINIC_MEMBER, name: "clinic admin", isSystem: true },
  });
  const user = await prisma.user.create({
    data: {
      email: `appointments-${suffix}@example.test`,
      fullName: "Appointment Admin",
      passwordHash: await hashPassword(PASSWORD, 4),
      status: UserStatus.ACTIVE,
    },
  });
  userIds.push(user.id);
  await prisma.clinicMembership.create({
    data: {
      clinicId: clinicA.id,
      userId: user.id,
      roleId: roleRow.id,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
  const session = await createSession({ userId: user.id, clinicId: clinicA.id, ttlHours: 1 });
  const auth = await findValidSession(session.token);
  if (!auth) throw new Error("expected staff session");
  staffCtx = await resolveTenantContext(auth, clinicA.slug);

  const phoneA = phoneFor(1);
  const phoneB = phoneFor(2);
  patientIdA = await makePatient(clinicA.id, "APT-000001", "Appointment Patient A", phoneA);
  patientIdB = await makePatient(clinicB.id, "APT-000001", "Appointment Patient B", phoneB);

  const accountA = await provisionPatientAccount({
    clinicId: clinicA.id,
    patientId: patientIdA,
    phone: phoneA,
    password: PASSWORD,
  });
  const accountB = await provisionPatientAccount({
    clinicId: clinicB.id,
    patientId: patientIdB,
    phone: phoneB,
    password: PASSWORD,
  });
  if (!accountA.ok || !accountB.ok) throw new Error("account provision failed");

  patientCtx = {
    accountId: accountA.accountId,
    patientId: patientIdA,
    clinicId: clinicA.id,
    clinicName: clinicA.name,
    clinicSlug: clinicA.slug,
    clinicTimezone: clinicA.timezone,
    patientName: "Appointment Patient A",
    patientCode: "APT-000001",
    phone: phoneA,
  };
  patientCtxB = {
    accountId: accountB.accountId,
    patientId: patientIdB,
    clinicId: clinicB.id,
    clinicName: clinicB.name,
    clinicSlug: clinicB.slug,
    clinicTimezone: clinicB.timezone,
    patientName: "Appointment Patient B",
    patientCode: "APT-000001",
    phone: phoneB,
  };
});

afterAll(async () => {
  await prisma.job.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.notification.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.appointment.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patientLoginAccount.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patientConsent.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.patient.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.clinicMembership.deleteMany({ where: { clinicId: { in: clinicIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinicIds } } });
  await prisma.$disconnect();
});

describe("appointments — staff writes, patient reads", () => {
  it("creating an appointment notifies the patient and schedules one reminder job", async () => {
    const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const created = await createAppointment(staffCtx, {
      patientId: patientIdA,
      scheduledStart: start,
      scheduledEnd: new Date(start.getTime() + 30 * 60 * 1000),
      reason: "Monthly review",
      location: "Halo Wellness, Level 2",
    });

    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.clinicId).toBe(clinicA.id);
    expect(stored.patientId).toBe(patientIdA);
    expect(stored.scheduledStart.toISOString()).toBe(start.toISOString());

    const notifications = await prisma.notification.findMany({
      where: { clinicId: clinicA.id, patientId: patientIdA },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]!.subject).toBe("New appointment booked");
    expect(notifications[0]!.readAt).toBeNull();

    const jobs = await prisma.job.findMany({ where: { clinicId: clinicA.id } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.type).toBe("appointment.reminder");
    expect(jobs[0]!.status).toBe("PENDING");
  });

  it("the patient sees only patient-safe fields", async () => {
    const rows = await listPortalAppointments(patientCtx);
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.reason).toBe("Monthly review");
    expect(row.place).toBe("Halo Wellness, Level 2");
    expect(row.dateOnly).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(row)).not.toContain("notes");
    expect(Object.keys(row)).not.toContain("cancellationReason");
  });

  it("next appointment is found for the patient but not for another clinic", async () => {
    const next = await getNextPortalAppointment(patientCtx);
    expect(next).not.toBeNull();
    const other = await listPortalAppointments(patientCtxB);
    expect(other).toEqual([]);
  });

  it("rescheduling moves the appointment, notifies and replaces the reminder job", async () => {
    const rows = await listPortalAppointments(patientCtx);
    const appointmentId = rows[0]!.id;
    const moved = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

    await rescheduleAppointment(staffCtx, appointmentId, moved, null);

    const after = await listPortalAppointments(patientCtx);
    expect(after[0]!.startsAt.toISOString()).toBe(moved.toISOString());

    const notifications = await prisma.notification.findMany({
      where: { clinicId: clinicA.id, patientId: patientIdA },
      orderBy: { createdAt: "asc" },
    });
    expect(notifications.map((n) => n.subject)).toContain("Appointment moved");

    const jobs = await prisma.job.findMany({ where: { clinicId: clinicA.id } });
    const pending = jobs.filter((job) => job.status === "PENDING");
    const cancelled = jobs.filter((job) => job.status === "CANCELLED");
    expect(pending).toHaveLength(1);
    expect(cancelled).toHaveLength(1);
  });

  it("cancelling notifies the patient and leaves no pending reminder", async () => {
    const rows = await listPortalAppointments(patientCtx);
    const appointmentId = rows[0]!.id;
    await cancelAppointment(staffCtx, appointmentId);

    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
    expect(stored.status).toBe("CANCELLED");
    expect(stored.cancelledAt).not.toBeNull();

    const after = await listPortalAppointments(patientCtx);
    expect(after[0]!.status).toBe("CANCELLED");
    expect(after[0]!.isUpcoming).toBe(false);

    const notifications = await prisma.notification.findMany({
      where: { clinicId: clinicA.id, patientId: patientIdA },
    });
    expect(notifications.map((n) => n.subject)).toContain("Appointment cancelled");

    const pending = await prisma.job.count({
      where: { clinicId: clinicA.id, status: "PENDING" },
    });
    expect(pending).toBe(0);
  });

  it("another clinic cannot cancel this patient's appointment", async () => {
    const rows = await prisma.appointment.findMany({ where: { clinicId: clinicA.id } });
    const target = rows[0]!.id;

    const otherRole = await prisma.clinicMembership.findFirstOrThrow({
      where: { clinicId: clinicA.id },
      select: { userId: true },
    });
    const otherSession = await createSession({
      userId: otherRole.userId,
      clinicId: clinicB.id,
      ttlHours: 1,
    });
    const otherAuth = await findValidSession(otherSession.token);
    expect(otherAuth).not.toBeNull();

    // A membership in clinic B with a clinic A appointment id must resolve to
    // "not found", never to a cross-tenant write.
    await expect(
      cancelAppointment(
        { ...staffCtx, clinicId: clinicB.id, clinicSlug: clinicB.slug },
        target,
      ),
    ).rejects.toBeInstanceOf(AppointmentServiceError);
  });

  it("rejects a patient from another clinic", async () => {
    await expect(
      createAppointment(staffCtx, {
        patientId: patientIdB,
        scheduledStart: new Date(Date.now() + 86_400_000),
      }),
    ).rejects.toBeInstanceOf(AppointmentServiceError);
  });
});

describe("appointment reminders — idempotent job runner", () => {
  it("generates exactly one reminder even when the runner is called twice", async () => {
    const start = new Date(Date.now() + 2 * 60 * 60 * 1000); // due inside the lead window
    const created = await createAppointment(staffCtx, {
      patientId: patientIdA,
      scheduledStart: start,
      reason: "Reminder test",
    });

    const before = await prisma.notification.count({
      where: { clinicId: clinicA.id, patientId: patientIdA },
    });

    const first = await runDueJobs({ workerId: "test-worker-1" });
    expect(first.claimed).toBeGreaterThanOrEqual(1);

    const second = await runDueJobs({ workerId: "test-worker-2" });
    expect(second.claimed).toBe(0);

    const after = await prisma.notification.count({
      where: { clinicId: clinicA.id, patientId: patientIdA },
    });
    expect(after).toBe(before + 1);

    const reminder = await prisma.notification.findFirstOrThrow({
      where: { clinicId: clinicA.id, patientId: patientIdA, subject: "Appointment reminder" },
    });
    expect(reminder.appointmentId).toBe(created.id);

    const stored = await prisma.appointment.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.reminderSentAt).not.toBeNull();
  });

  it("never reminds for a cancelled appointment", async () => {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    const created = await createAppointment(staffCtx, {
      patientId: patientIdA,
      scheduledStart: start,
      reason: "Will be cancelled",
    });
    await cancelAppointment(staffCtx, created.id);

    await runDueJobs({ workerId: "test-worker-3" });

    const reminder = await prisma.notification.findFirst({
      where: {
        clinicId: clinicA.id,
        patientId: patientIdA,
        appointmentId: created.id,
        subject: "Appointment reminder",
      },
    });
    expect(reminder).toBeNull();
  });
});
