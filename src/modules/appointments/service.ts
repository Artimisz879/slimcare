import prisma from "@/lib/database";
import { ForbiddenError } from "@/lib/auth/errors";
import { hasPermission, type TenantContext } from "@/lib/auth/guards";
import {
  AppointmentStatus,
  AppointmentType,
  Permission,
} from "@/generated/prisma/enums";
import { createPatientNotification } from "@/modules/notifications/service";
import { clinicDateOnly } from "@/modules/portal/daily";
import type { PortalContext } from "@/modules/portal/service";
import {
  APPOINTMENT_REMINDER_JOB,
  cancelPendingAppointmentJobs,
  enqueueJob,
  reminderLeadHours,
} from "@/modules/jobs/service";

/**
 * Appointments.
 *
 * The clinic side is the source of truth: staff create, reschedule and cancel.
 * Patients only read, and every patient read is scoped to the clinic and patient
 * ids taken from the validated patient session.
 *
 * Patient-facing DTOs deliberately omit `notes` (staff notes), `createdById`,
 * `doctorId` internals and cancellation reasons typed by staff.
 */

export class AppointmentServiceError extends Error {
  code: "validation" | "not_found" | "forbidden";

  constructor(code: "validation" | "not_found" | "forbidden", message: string) {
    super(message);
    this.name = "AppointmentServiceError";
    this.code = code;
  }
}

export const APPOINTMENT_TYPE_LABELS: Record<AppointmentType, string> = {
  INITIAL: "First visit",
  FOLLOW_UP: "Follow-up",
  CONSULTATION: "Consultation",
  OTHER: "Appointment",
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: "Scheduled",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
  RESCHEDULED: "Rescheduled",
};

export interface PortalAppointment {
  id: string;
  startsAt: Date;
  endsAt: Date | null;
  status: AppointmentStatus;
  statusLabel: string;
  type: AppointmentType;
  typeLabel: string;
  /** Clinic-local calendar date, YYYY-MM-DD. */
  dateOnly: string;
  /** Clinic-local time, e.g. "2:30 PM". */
  timeLabel: string;
  doctorName: string | null;
  place: string | null;
  reason: string | null;
  /** True only for SCHEDULED/CONFIRMED/CHECKED_IN appointments in the future. */
  isUpcoming: boolean;
}

function timeLabel(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(date);
}

function toPortalAppointment(
  row: {
    id: string;
    scheduledStart: Date;
    scheduledEnd: Date | null;
    status: AppointmentStatus;
    appointmentType: AppointmentType;
    reason: string | null;
    location: string | null;
    doctor: { fullName: string } | null;
    branch: { name: string } | null;
  },
  timezone: string,
  now: Date,
): PortalAppointment {
  const isUpcoming =
    row.scheduledStart.getTime() > now.getTime() &&
    ["SCHEDULED", "CONFIRMED", "CHECKED_IN"].includes(row.status);
  return {
    id: row.id,
    startsAt: row.scheduledStart,
    endsAt: row.scheduledEnd,
    status: row.status,
    statusLabel: APPOINTMENT_STATUS_LABELS[row.status],
    type: row.appointmentType,
    typeLabel: APPOINTMENT_TYPE_LABELS[row.appointmentType],
    dateOnly: clinicDateOnly(row.scheduledStart, timezone),
    timeLabel: timeLabel(row.scheduledStart, timezone),
    doctorName: row.doctor?.fullName ?? null,
    place: row.location ?? row.branch?.name ?? null,
    reason: row.reason,
    isUpcoming,
  };
}

const PATIENT_APPOINTMENT_SELECT = {
  id: true,
  scheduledStart: true,
  scheduledEnd: true,
  status: true,
  appointmentType: true,
  reason: true,
  location: true,
  doctor: { select: { fullName: true } },
  branch: { select: { name: true } },
} as const;

/** Bounded window: 6 months back to 12 months ahead. Never "all history". */
export async function listPortalAppointments(
  ctx: PortalContext,
  now: Date = new Date(),
): Promise<PortalAppointment[]> {
  const from = new Date(now.getTime() - 183 * 24 * 60 * 60 * 1000);
  const to = new Date(now.getTime() + 366 * 24 * 60 * 60 * 1000);
  const rows = await prisma.appointment.findMany({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      deletedAt: null,
      scheduledStart: { gte: from, lte: to },
    },
    orderBy: { scheduledStart: "asc" },
    select: PATIENT_APPOINTMENT_SELECT,
  });
  return rows.map((row) => toPortalAppointment(row, ctx.clinicTimezone, now));
}

export async function getPortalAppointment(
  ctx: PortalContext,
  appointmentId: string,
  now: Date = new Date(),
): Promise<PortalAppointment | null> {
  const row = await prisma.appointment.findFirst({
    where: {
      id: appointmentId,
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      deletedAt: null,
    },
    select: PATIENT_APPOINTMENT_SELECT,
  });
  return row ? toPortalAppointment(row, ctx.clinicTimezone, now) : null;
}

export async function getNextPortalAppointment(
  ctx: PortalContext,
  now: Date = new Date(),
): Promise<PortalAppointment | null> {
  const row = await prisma.appointment.findFirst({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      deletedAt: null,
      scheduledStart: { gte: now },
      status: { in: ["SCHEDULED", "CONFIRMED"] },
    },
    orderBy: { scheduledStart: "asc" },
    select: PATIENT_APPOINTMENT_SELECT,
  });
  return row ? toPortalAppointment(row, ctx.clinicTimezone, now) : null;
}

// ---------------------------------------------------------------------------
// Staff side (source of truth)
// ---------------------------------------------------------------------------

function assertCanManage(ctx: TenantContext): void {
  if (!hasPermission(ctx, Permission.APPOINTMENT_MANAGE)) {
    throw new ForbiddenError("You do not have permission to manage appointments.");
  }
}

export interface CreateAppointmentInput {
  patientId: string;
  scheduledStart: Date;
  scheduledEnd?: Date | null;
  appointmentType?: AppointmentType;
  doctorId?: string | null;
  branchId?: string | null;
  reason?: string | null;
  location?: string | null;
  notes?: string | null;
}

function validateTimes(start: Date, end: Date | null | undefined): void {
  if (!(start instanceof Date) || Number.isNaN(start.getTime())) {
    throw new AppointmentServiceError("validation", "Choose a valid appointment date and time.");
  }
  if (end && end.getTime() <= start.getTime()) {
    throw new AppointmentServiceError("validation", "The end time must be after the start time.");
  }
}

async function patientBelongsToClinic(clinicId: string, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId, deletedAt: null },
    select: { id: true, fullName: true },
  });
  if (!patient) {
    throw new AppointmentServiceError("not_found", "Patient not found in this clinic.");
  }
  return patient;
}

function scheduleReminderJob(
  tx: Pick<typeof prisma, "job">,
  input: { clinicId: string; appointmentId: string; startsAt: Date; now: Date },
) {
  const leadMs = reminderLeadHours() * 60 * 60 * 1000;
  const runAt = new Date(input.startsAt.getTime() - leadMs);
  return enqueueJob(tx, {
    type: APPOINTMENT_REMINDER_JOB,
    clinicId: input.clinicId,
    runAt: runAt.getTime() <= input.now.getTime() ? input.now : runAt,
    idempotencyKey: `appt-reminder:${input.appointmentId}:${input.startsAt.toISOString()}`,
    payload: { appointmentId: input.appointmentId },
  });
}

function notificationBody(
  clinicName: string,
  startsAt: Date,
  timezone: string,
): string {
  const when = new Intl.DateTimeFormat("en-MY", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(startsAt);
  return `${when} at ${clinicName}. Open My Plan to see the details.`;
}

export async function createAppointment(
  ctx: TenantContext,
  input: CreateAppointmentInput,
  options: { now?: Date } = {},
): Promise<{ id: string }> {
  assertCanManage(ctx);
  const now = options.now ?? new Date();
  const end = input.scheduledEnd ?? null;
  validateTimes(input.scheduledStart, end);
  await patientBelongsToClinic(ctx.clinicId, input.patientId);

  return prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: input.patientId,
        branchId: input.branchId ?? null,
        doctorId: input.doctorId ?? null,
        createdById: ctx.userId,
        appointmentType: input.appointmentType ?? AppointmentType.CONSULTATION,
        status: AppointmentStatus.SCHEDULED,
        scheduledStart: input.scheduledStart,
        scheduledEnd: end,
        reason: input.reason ?? null,
        location: input.location ?? null,
        notes: input.notes ?? null,
      },
      select: { id: true },
    });

    await createPatientNotification(tx, {
      clinicId: ctx.clinicId,
      patientId: input.patientId,
      appointmentId: appointment.id,
      subject: "New appointment booked",
      body: notificationBody(ctx.clinicName, input.scheduledStart, ctx.clinicTimezone),
      dedupeKey: `appt-created:${appointment.id}`,
    });
    await scheduleReminderJob(tx, {
      clinicId: ctx.clinicId,
      appointmentId: appointment.id,
      startsAt: input.scheduledStart,
      now,
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "appointment.created",
        entityType: "appointment",
        entityId: appointment.id,
        patientId: input.patientId,
        summary: "Appointment created",
        changes: {
          scheduledStart: input.scheduledStart.toISOString(),
          appointmentType: input.appointmentType ?? "CONSULTATION",
        },
      },
    });
    return { id: appointment.id };
  });
}

export async function rescheduleAppointment(
  ctx: TenantContext,
  appointmentId: string,
  scheduledStart: Date,
  scheduledEnd?: Date | null,
  options: { now?: Date } = {},
): Promise<{ id: string }> {
  assertCanManage(ctx);
  const now = options.now ?? new Date();
  validateTimes(scheduledStart, scheduledEnd ?? null);

  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, clinicId: ctx.clinicId, deletedAt: null },
    select: { id: true, patientId: true, status: true, scheduledStart: true },
  });
  if (!existing) {
    throw new AppointmentServiceError("not_found", "Appointment not found.");
  }
  if (existing.status === AppointmentStatus.CANCELLED) {
    throw new AppointmentServiceError("validation", "A cancelled appointment cannot be rescheduled.");
  }

  await cancelPendingAppointmentJobs(appointmentId);

  return prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        scheduledStart,
        scheduledEnd: scheduledEnd ?? null,
        status: AppointmentStatus.SCHEDULED,
        reminderSentAt: null,
      },
    });
    await createPatientNotification(tx, {
      clinicId: ctx.clinicId,
      patientId: existing.patientId,
      appointmentId,
      subject: "Appointment moved",
      body: notificationBody(ctx.clinicName, scheduledStart, ctx.clinicTimezone),
      dedupeKey: `appt-rescheduled:${appointmentId}:${scheduledStart.toISOString()}`,
    });
    await scheduleReminderJob(tx, {
      clinicId: ctx.clinicId,
      appointmentId,
      startsAt: scheduledStart,
      now,
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "appointment.rescheduled",
        entityType: "appointment",
        entityId: appointmentId,
        patientId: existing.patientId,
        summary: "Appointment rescheduled",
        changes: {
          from: existing.scheduledStart.toISOString(),
          to: scheduledStart.toISOString(),
        },
      },
    });
    return { id: appointmentId };
  });
}

export async function cancelAppointment(
  ctx: TenantContext,
  appointmentId: string,
  reason?: string | null,
): Promise<{ id: string }> {
  assertCanManage(ctx);
  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, clinicId: ctx.clinicId, deletedAt: null },
    select: { id: true, patientId: true, scheduledStart: true, status: true },
  });
  if (!existing) {
    throw new AppointmentServiceError("not_found", "Appointment not found.");
  }
  if (existing.status === AppointmentStatus.CANCELLED) {
    return { id: appointmentId };
  }

  await cancelPendingAppointmentJobs(appointmentId);

  return prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: reason ?? null,
      },
    });
    await createPatientNotification(tx, {
      clinicId: ctx.clinicId,
      patientId: existing.patientId,
      appointmentId,
      subject: "Appointment cancelled",
      // No clinical or staff-facing reason in the body.
      body: `Your appointment on ${new Intl.DateTimeFormat("en-MY", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: ctx.clinicTimezone,
      }).format(existing.scheduledStart)} has been cancelled. Contact the clinic to arrange a new time.`,
      dedupeKey: `appt-cancelled:${appointmentId}`,
      priority: "HIGH",
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "appointment.cancelled",
        entityType: "appointment",
        entityId: appointmentId,
        patientId: existing.patientId,
        summary: "Appointment cancelled",
        changes: { scheduledStart: existing.scheduledStart.toISOString() },
      },
    });
    return { id: appointmentId };
  });
}

export interface StaffAppointmentRow {
  id: string;
  patientId: string;
  patientName: string;
  startsAt: Date;
  status: AppointmentStatus;
  type: AppointmentType;
  doctorName: string | null;
  isUpcoming: boolean;
}

/** Bounded list for the clinic appointments page (next 90 days by default). */
export async function listClinicAppointments(
  ctx: TenantContext,
  options: { days?: number; now?: Date } = {},
): Promise<StaffAppointmentRow[]> {
  const now = options.now ?? new Date();
  const days = Math.min(Math.max(options.days ?? 90, 1), 365);
  const rows = await prisma.appointment.findMany({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      scheduledStart: { gte: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000), lte: new Date(now.getTime() + days * 24 * 60 * 60 * 1000) },
    },
    orderBy: { scheduledStart: "asc" },
    take: 200,
    select: {
      id: true,
      patientId: true,
      scheduledStart: true,
      status: true,
      appointmentType: true,
      patient: { select: { fullName: true } },
      doctor: { select: { fullName: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    patientId: row.patientId,
    patientName: row.patient.fullName,
    startsAt: row.scheduledStart,
    status: row.status,
    type: row.appointmentType,
    doctorName: row.doctor?.fullName ?? null,
    isUpcoming:
      row.scheduledStart.getTime() >= now.getTime() - 60 * 60 * 1000 &&
      row.status !== "CANCELLED",
  }));
}
