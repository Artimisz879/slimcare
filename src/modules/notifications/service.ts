import prisma from "@/lib/database";
import { NotificationPriority, NotificationStatus } from "@/generated/prisma/enums";
import type { PortalContext } from "@/modules/portal/service";

/**
 * In-app notifications for patients.
 *
 * Everything here is tenant-scoped: a clinic id always comes from a validated
 * context (staff `TenantContext.clinicId` or patient `PortalContext.clinicId`),
 * never from a request body. Patient-facing subjects and bodies carry scheduling
 * facts only — never clinical detail or identity numbers.
 */

export interface PatientNotification {
  id: string;
  subject: string;
  body: string | null;
  priority: NotificationPriority;
  readAt: Date | null;
  createdAt: Date;
  appointmentId: string | null;
}

interface CreateNotificationInput {
  clinicId: string;
  patientId: string;
  subject: string;
  body?: string | null;
  appointmentId?: string | null;
  dedupeKey: string;
  priority?: NotificationPriority;
}

/** Accepts either the root client or a transaction client. */
type NotificationTx = Pick<typeof prisma, "notification">;

/**
 * Writes one in-app notification, idempotent on `dedupeKey`.
 *
 * The unique constraint is (clinic_id, dedupe_key), so the same event can be
 * replayed by a retried job or a double-submitted action without producing a
 * second inbox row. Returns `{ created: false }` when the row already existed.
 */
export async function createPatientNotification(
  tx: NotificationTx,
  input: CreateNotificationInput,
): Promise<{ id: string; created: boolean }> {
  const existing = await tx.notification.findUnique({
    where: { clinicId_dedupeKey: { clinicId: input.clinicId, dedupeKey: input.dedupeKey } },
    select: { id: true },
  });
  if (existing) {
    return { id: existing.id, created: false };
  }
  const created = await tx.notification.create({
    data: {
      clinicId: input.clinicId,
      patientId: input.patientId,
      appointmentId: input.appointmentId ?? null,
      channel: "IN_APP",
      priority: input.priority ?? NotificationPriority.NORMAL,
      // In-app notifications are delivered by definition: they are readable the
      // next time the patient opens the portal, online or not at write time.
      status: NotificationStatus.SENT,
      sentAt: new Date(),
      subject: input.subject,
      body: input.body ?? null,
      dedupeKey: input.dedupeKey,
      payload: { appointmentId: input.appointmentId ?? null },
    },
    select: { id: true },
  });
  return { id: created.id, created: true };
}

export async function listPatientNotifications(
  ctx: PortalContext,
  options: { limit?: number } = {},
): Promise<PatientNotification[]> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const rows = await prisma.notification.findMany({
    where: { clinicId: ctx.clinicId, patientId: ctx.patientId, channel: "IN_APP" },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      subject: true,
      body: true,
      priority: true,
      readAt: true,
      createdAt: true,
      appointmentId: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    subject: row.subject ?? "Update from your clinic",
    body: row.body,
    priority: row.priority,
    readAt: row.readAt,
    createdAt: row.createdAt,
    appointmentId: row.appointmentId,
  }));
}

export async function countUnreadNotifications(ctx: PortalContext): Promise<number> {
  return prisma.notification.count({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      channel: "IN_APP",
      readAt: null,
    },
  });
}

/** Marks one notification read. A different patient's id simply matches nothing. */
export async function markNotificationRead(
  ctx: PortalContext,
  notificationId: string,
): Promise<{ ok: boolean }> {
  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  return { ok: result.count > 0 };
}

export async function markAllNotificationsRead(
  ctx: PortalContext,
): Promise<{ count: number }> {
  const result = await prisma.notification.updateMany({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      channel: "IN_APP",
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  return { count: result.count };
}

/** Index existence note: (clinic_id, patient_id, created_at) is added by the
 * appointment phase migration so the inbox stays a bounded index scan. */
