import prisma from "@/lib/database";
import { ActivityCategory, ActivityDifficulty, PatientActivityStatus } from "@/generated/prisma/enums";
import { clinicDateOnly, dayStartUtc } from "@/modules/portal/daily";
import type { PortalContext } from "@/modules/portal/service";
import { getActivity, type ActivityDifficultyKey, type ActivityCategoryKey } from "./catalog";
import {
  dailySeries,
  dateOnlyOf,
  summariseActivities,
  type ActivityDay,
  type ActivityDayRow,
  type ActivityStatus,
  type ActivitySummary,
} from "./progress";

/**
 * Patient activity use cases (general wellness library).
 *
 * Hard rule, as everywhere in the portal: the clinic and patient identifiers
 * come only from the validated patient session (`PortalContext`), never from
 * the browser. There is no code path that accepts a patient id as input.
 *
 * The catalogue lives in code; rows snapshot name/category/difficulty/minutes so
 * history stays readable if an entry is later edited or retired.
 */

const HISTORY_LIMIT = 20;
const WINDOW_DAYS = 30;

export interface PortalActivityRow {
  id: string;
  key: string;
  name: string;
  category: ActivityCategoryKey;
  difficulty: ActivityDifficultyKey;
  minutes: number;
  /** Clinic-local calendar date, YYYY-MM-DD. */
  dateOnly: string;
  status: ActivityStatus;
}

export interface PortalActivityOverview {
  /** Everything on today's list, planned first then completed. */
  today: PortalActivityRow[];
  summary: ActivitySummary;
  /** 14-day strip for the consistency view. */
  series: ActivityDay[];
  /** Completed or skipped rows from the last 30 days, newest first. */
  history: PortalActivityRow[];
}

export interface ActivityMutationMeta {
  ipHash?: string | null;
  userAgentHash?: string | null;
}

function toRow(row: {
  id: string;
  activityKey: string;
  activityName: string;
  category: ActivityCategory;
  difficulty: ActivityDifficulty;
  durationMinutes: number;
  activityDate: Date;
  status: PatientActivityStatus;
}): PortalActivityRow {
  return {
    id: row.id,
    key: row.activityKey,
    name: row.activityName,
    category: row.category as ActivityCategoryKey,
    difficulty: row.difficulty as ActivityDifficultyKey,
    minutes: row.durationMinutes,
    dateOnly: dateOnlyOf(row.activityDate),
    status: row.status as ActivityStatus,
  };
}

function orderToday(rows: PortalActivityRow[]): PortalActivityRow[] {
  const rank: Record<ActivityStatus, number> = {
    PLANNED: 0,
    COMPLETED: 1,
    SKIPPED: 2,
  };
  return [...rows].sort(
    (a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name),
  );
}

function todayWindow(now: Date, timezone: string): { dateOnly: string; start: Date } {
  const dateOnly = clinicDateOnly(now, timezone);
  return { dateOnly, start: dayStartUtc(dateOnly) };
}

/** One bounded read per request: 30 days of rows feed the summary and history. */
export async function getPortalActivityOverview(
  ctx: PortalContext,
  now: Date = new Date(),
): Promise<PortalActivityOverview> {
  const { dateOnly, start } = todayWindow(now, ctx.clinicTimezone);
  const from = new Date(start.getTime() - (WINDOW_DAYS - 1) * 24 * 60 * 60 * 1000);
  const to = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  const rows = await prisma.patientActivity.findMany({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      activityDate: { gte: from, lt: to },
    },
    orderBy: [{ activityDate: "desc" }, { activityName: "asc" }],
    select: {
      id: true,
      activityKey: true,
      activityName: true,
      category: true,
      difficulty: true,
      durationMinutes: true,
      activityDate: true,
      status: true,
    },
  });

  const mapped = rows.map(toRow);
  const dayRows: ActivityDayRow[] = mapped.map((row) => ({
    activityKey: row.key,
    activityDate: dayStartUtc(row.dateOnly),
    status: row.status,
    minutes: row.minutes,
  }));

  const today = orderToday(mapped.filter((row) => row.dateOnly === dateOnly));
  const history = mapped
    .filter((row) => row.status !== "PLANNED")
    .slice(0, HISTORY_LIMIT);

  return {
    today,
    summary: summariseActivities(dayRows, dateOnly),
    series: dailySeries(dayRows, dateOnly, 14),
    history,
  };
}

/** Adds an activity to today's list. Idempotent: re-adding never un-completes. */
export async function addActivityToToday(
  ctx: PortalContext,
  activityKey: string,
  now: Date = new Date(),
  meta: ActivityMutationMeta = {},
): Promise<{ ok: boolean; message: string; status?: ActivityStatus }> {
  const activity = getActivity(activityKey);
  if (!activity) {
    return { ok: false, message: "That activity is not available." };
  }
  const { start } = todayWindow(now, ctx.clinicTimezone);

  const existing = await prisma.patientActivity.findUnique({
    where: {
      clinicId_patientId_activityKey_activityDate: {
        clinicId: ctx.clinicId,
        patientId: ctx.patientId,
        activityKey: activity.key,
        activityDate: start,
      },
    },
    select: { id: true, status: true },
  });

  if (existing && existing.status !== PatientActivityStatus.SKIPPED) {
    return {
      ok: true,
      message:
        existing.status === PatientActivityStatus.COMPLETED
          ? "Already completed today."
          : "Already on today's list.",
      status: existing.status as ActivityStatus,
    };
  }

  await prisma.$transaction(async (tx) => {
    const row = existing
      ? await tx.patientActivity.update({
          where: { id: existing.id },
          data: {
            status: PatientActivityStatus.PLANNED,
            completedAt: null,
            // Refresh the snapshot for a deliberately re-added activity.
            activityName: activity.name,
            category: activity.category,
            difficulty: activity.difficulty,
            durationMinutes: activity.minutes,
          },
          select: { id: true },
        })
      : await tx.patientActivity.create({
          data: {
            clinicId: ctx.clinicId,
            patientId: ctx.patientId,
            activityKey: activity.key,
            activityName: activity.name,
            category: activity.category,
            difficulty: activity.difficulty,
            durationMinutes: activity.minutes,
            activityDate: start,
            status: PatientActivityStatus.PLANNED,
          },
          select: { id: true },
        });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorPatientAccountId: ctx.accountId,
        action: existing ? "activity.plan.readded" : "activity.plan.added",
        entityType: "patient_activity",
        entityId: row.id,
        patientId: ctx.patientId,
        summary: "Patient added an activity to today's plan",
        changes: { activityKey: activity.key, category: activity.category },
        ipHash: meta.ipHash ?? null,
        userAgentHash: meta.userAgentHash ?? null,
      },
    });
  });

  return { ok: true, message: "Added to today.", status: "PLANNED" };
}

/**
 * Sets today's state for one activity. A completion correction (completed →
 * planned) is allowed and audited; the original row is never deleted.
 */
export async function setActivityStatus(
  ctx: PortalContext,
  activityKey: string,
  status: ActivityStatus,
  now: Date = new Date(),
  meta: ActivityMutationMeta = {},
): Promise<{ ok: boolean; message: string }> {
  const activity = getActivity(activityKey);
  if (!activity) {
    return { ok: false, message: "That activity is not available." };
  }
  if (!["PLANNED", "COMPLETED", "SKIPPED"].includes(status)) {
    return { ok: false, message: "Unknown activity state." };
  }
  const { start } = todayWindow(now, ctx.clinicTimezone);
  const prismaStatus =
    status === "COMPLETED"
      ? PatientActivityStatus.COMPLETED
      : status === "SKIPPED"
        ? PatientActivityStatus.SKIPPED
        : PatientActivityStatus.PLANNED;

  const existing = await prisma.patientActivity.findUnique({
    where: {
      clinicId_patientId_activityKey_activityDate: {
        clinicId: ctx.clinicId,
        patientId: ctx.patientId,
        activityKey: activity.key,
        activityDate: start,
      },
    },
    select: { id: true, status: true },
  });

  if (!existing) {
    // Completing straight from the library without planning first is allowed.
    await prisma.$transaction(async (tx) => {
      const row = await tx.patientActivity.create({
        data: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          activityKey: activity.key,
          activityName: activity.name,
          category: activity.category,
          difficulty: activity.difficulty,
          durationMinutes: activity.minutes,
          activityDate: start,
          status: prismaStatus,
          completedAt: status === "COMPLETED" ? now : null,
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorPatientAccountId: ctx.accountId,
          action: "activity.status.changed",
          entityType: "patient_activity",
          entityId: row.id,
          patientId: ctx.patientId,
          summary: "Patient set an activity state for today",
          changes: { activityKey: activity.key, from: null, to: status },
          ipHash: meta.ipHash ?? null,
          userAgentHash: meta.userAgentHash ?? null,
        },
      });
    });
    return { ok: true, message: statusMessage(status) };
  }

  if (existing.status === prismaStatus) {
    return { ok: true, message: statusMessage(status) };
  }

  await prisma.$transaction(async (tx) => {
    await tx.patientActivity.update({
      where: { id: existing.id },
      data: {
        status: prismaStatus,
        completedAt: status === "COMPLETED" ? now : null,
      },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorPatientAccountId: ctx.accountId,
        action: "activity.status.changed",
        entityType: "patient_activity",
        entityId: existing.id,
        patientId: ctx.patientId,
        summary: "Patient changed an activity state for today",
        changes: { activityKey: activity.key, from: existing.status, to: status },
        ipHash: meta.ipHash ?? null,
        userAgentHash: meta.userAgentHash ?? null,
      },
    });
  });

  return { ok: true, message: statusMessage(status) };
}

function statusMessage(status: ActivityStatus): string {
  if (status === "COMPLETED") {
    return "Marked as done.";
  }
  if (status === "SKIPPED") {
    return "Marked as skipped. That is completely fine.";
  }
  return "Moved back to today's list.";
}
