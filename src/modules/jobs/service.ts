import prisma from "@/lib/database";
import { JobStatus, NotificationPriority } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { createPatientNotification } from "@/modules/notifications/service";

/**
 * Durable, database-backed job queue (no in-process timers).
 *
 * Jobs are claimed with a conditional UPDATE so two workers can never run the
 * same row: the claim only succeeds while the row is still PENDING and due.
 * `idempotency_key` is unique, so re-submitting the same event (a retried action,
 * a re-created appointment) never schedules duplicate work.
 */

export const APPOINTMENT_REMINDER_JOB = "appointment.reminder";

/** Default lead time for the in-app reminder. Configurable via env. */
export function reminderLeadHours(): number {
  const raw = Number(process.env.APPOINTMENT_REMINDER_HOURS ?? "24");
  return Number.isFinite(raw) && raw > 0 && raw <= 168 ? raw : 24;
}

/** Accepts either the root client or a transaction client. */
type JobTx = Pick<typeof prisma, "job">;

/** Schedules one job. Returns `created: false` if the idempotency key exists. */
export async function enqueueJob(
  tx: JobTx,
  input: {
    type: string;
    payload: Record<string, unknown>;
    runAt: Date;
    idempotencyKey: string;
    clinicId?: string | null;
  },
): Promise<{ id: string; created: boolean }> {
  const existing = await tx.job.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true },
  });
  if (existing) {
    return { id: existing.id, created: false };
  }
  const job = await tx.job.create({
    data: {
      clinicId: input.clinicId ?? null,
      type: input.type,
      payload: input.payload as Prisma.InputJsonValue,
      runAt: input.runAt,
      idempotencyKey: input.idempotencyKey,
      status: JobStatus.PENDING,
    },
    select: { id: true },
  });
  return { id: job.id, created: true };
}

/** Cancels pending jobs for an appointment so a reschedule cannot double-notify. */
export async function cancelPendingAppointmentJobs(
  appointmentId: string,
): Promise<number> {
  const pending = await prisma.job.findMany({
    where: {
      type: APPOINTMENT_REMINDER_JOB,
      status: JobStatus.PENDING,
    },
    select: { id: true, payload: true },
  });
  const ids = pending
    .filter(
      (job) =>
        (job.payload as { appointmentId?: string } | null)?.appointmentId ===
        appointmentId,
    )
    .map((job) => job.id);
  if (ids.length === 0) {
    return 0;
  }
  const result = await prisma.job.updateMany({
    where: { id: { in: ids }, status: JobStatus.PENDING },
    data: { status: JobStatus.CANCELLED },
  });
  return result.count;
}

export interface JobRunSummary {
  claimed: number;
  succeeded: number;
  failed: number;
}

/** Claims and runs due jobs. Safe to call concurrently. */
export async function runDueJobs(options: {
  now?: Date;
  limit?: number;
  workerId?: string;
} = {}): Promise<JobRunSummary> {
  const now = options.now ?? new Date();
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
  const workerId = options.workerId ?? `worker-${process.pid}`;

  const due = await prisma.job.findMany({
    where: {
      status: JobStatus.PENDING,
      runAt: { lte: now },
      OR: [
        { lockedAt: null },
        { lockedAt: { lt: new Date(now.getTime() - 10 * 60 * 1000) } },
      ],
    },
    orderBy: { runAt: "asc" },
    take: limit,
    select: { id: true },
  });

  let succeeded = 0;
  let failed = 0;

  for (const candidate of due) {
    const claimed = await prisma.job.updateMany({
      where: { id: candidate.id, status: JobStatus.PENDING },
      data: { status: JobStatus.RUNNING, lockedAt: now, lockedBy: workerId, attempts: { increment: 1 } },
    });
    if (claimed.count === 0) {
      continue;
    }
    const job = await prisma.job.findUnique({ where: { id: candidate.id } });
    if (!job) {
      continue;
    }
    try {
      await executeJob(job.id, job.type, (job.payload ?? {}) as Record<string, unknown>, now);
      await prisma.job.update({
        where: { id: job.id },
        data: { status: JobStatus.SUCCEEDED, completedAt: new Date(), lastError: null },
      });
      succeeded += 1;
    } catch (error) {
      const attemptsLeft = job.attempts + 1 < job.maxAttempts;
      await prisma.job.update({
        where: { id: job.id },
        data: {
          status: attemptsLeft ? JobStatus.PENDING : JobStatus.DEAD_LETTER,
          lockedAt: null,
          lockedBy: null,
          lastError: error instanceof Error ? error.message.slice(0, 500) : "unknown error",
          runAt: attemptsLeft ? new Date(now.getTime() + 5 * 60 * 1000) : job.runAt,
        },
      });
      failed += 1;
    }
  }

  return { claimed: due.length, succeeded, failed };
}

async function executeJob(
  jobId: string,
  type: string,
  payload: Record<string, unknown>,
  now: Date,
): Promise<void> {
  if (type !== APPOINTMENT_REMINDER_JOB) {
    throw new Error(`Unknown job type: ${type}`);
  }
  const appointmentId = typeof payload.appointmentId === "string" ? payload.appointmentId : null;
  if (!appointmentId) {
    throw new Error("appointment.reminder requires appointmentId");
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: {
      id: true,
      clinicId: true,
      patientId: true,
      status: true,
      scheduledStart: true,
      deletedAt: true,
      reminderSentAt: true,
      clinic: { select: { name: true, timezone: true } },
    },
  });

  // Nothing to remind about: cancelled, deleted, already past, or already sent.
  if (
    !appointment ||
    appointment.deletedAt ||
    appointment.reminderSentAt ||
    ["CANCELLED", "RESCHEDULED", "COMPLETED", "NO_SHOW"].includes(appointment.status) ||
    appointment.scheduledStart.getTime() <= now.getTime()
  ) {
    return;
  }

  const startIso = appointment.scheduledStart.toISOString();
  const when = new Intl.DateTimeFormat("en-MY", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: appointment.clinic.timezone,
  }).format(appointment.scheduledStart);

  await prisma.$transaction(async (tx) => {
    await createPatientNotification(tx, {
      clinicId: appointment.clinicId,
      patientId: appointment.patientId,
      appointmentId: appointment.id,
      subject: "Appointment reminder",
      body: `Your appointment at ${appointment.clinic.name} is coming up: ${when}.`,
      dedupeKey: `appt-reminder:${appointment.id}:${startIso}`,
      priority: NotificationPriority.HIGH,
    });
    await tx.appointment.update({
      where: { id: appointment.id },
      data: { reminderSentAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        clinicId: appointment.clinicId,
        action: "appointment.reminder.sent",
        entityType: "appointment",
        entityId: appointment.id,
        patientId: appointment.patientId,
        summary: `In-app reminder generated by job ${jobId}`,
        changes: { jobId, scheduledStart: startIso },
      },
    });
  });
}
