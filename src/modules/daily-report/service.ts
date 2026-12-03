import prisma from "@/lib/database";
import { MeasurementSource, Permission } from "@/generated/prisma/enums";
import { requirePermission, type TenantContext } from "@/lib/auth/guards";
import {
  classifyQuietStreak,
  clinicDateOnly,
  dayBoundsUtc,
  dayStartUtc,
  type QuietStreakStatus,
} from "@/modules/portal/daily";

/**
 * Doctor daily-report hub.
 *
 * Aggregate-first: the hub loads the active patient-account roster, a grouped
 * max(measured_at) per patient, and a short recent-history window. That is a
 * fixed number of queries regardless of how many patients exist — no N+1 query
 * per row in the table.
 */

export type DailyReportSource = "PATIENT_SELF" | "STAFF";

export interface DailyReportRow {
  patientId: string;
  patientCode: string;
  patientName: string;
  lastReportDate: string | null;
  daysSinceLastReport: number | null;
  todayWeightKg: number | null;
  deltaVsLastWeekKg: number | null;
  source: DailyReportSource | null;
  status: QuietStreakStatus;
}

export interface DailyReportQuietPatient {
  patientId: string;
  patientCode: string;
  patientName: string;
  lastReportDate: string | null;
  daysSinceLastReport: number | null;
  status: QuietStreakStatus;
}

export interface DailyReportSummary {
  expectedPatients: number;
  reportedToday: number;
  quiet3PlusCount: number;
  longGapCount: number;
  averageWeeklyChangeKg: number | null;
  quietPatients: DailyReportQuietPatient[];
}

export interface DailyReportHub {
  summary: DailyReportSummary;
  rows: DailyReportRow[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dateOnlyFromStored(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBetweenUtc(fromDateOnly: string, toDateOnly: string): number {
  return Math.round(
    (dayStartUtc(toDateOnly).getTime() - dayStartUtc(fromDateOnly).getTime()) /
      DAY_MS,
  );
}

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const STATUS_ORDER: Record<QuietStreakStatus, number> = {
  long_gap_14d: 0,
  quiet_3d: 1,
  recent: 2,
  reported_today: 3,
};

/**
 * The small slice of Prisma this service needs. Injectable so an integration
 * test can wrap it and assert a fixed query budget without mocking the data.
 */
export type DailyReportDb = Pick<
  typeof prisma,
  "patientLoginAccount" | "progressRecord"
>;

export async function getDailyReportHub(
  ctx: TenantContext,
  now: Date = new Date(),
  db: DailyReportDb = prisma,
): Promise<DailyReportHub> {
  requirePermission(ctx, Permission.PATIENT_READ);

  const today = clinicDateOnly(now, ctx.clinicTimezone);
  const todayBounds = dayBoundsUtc(today);
  const recentSince = new Date(todayBounds.start.getTime() - 21 * DAY_MS);
  const lastWeekCutoff = new Date(todayBounds.start.getTime() - 7 * DAY_MS);

  const accounts = await db.patientLoginAccount.findMany({
    where: {
      clinicId: ctx.clinicId,
      status: "ACTIVE",
      patient: { deletedAt: null, archivedAt: null },
    },
    select: {
      patientId: true,
      patient: { select: { patientCode: true, fullName: true } },
    },
  });

  const patientIds = accounts.map((account) => account.patientId);
  if (patientIds.length === 0) {
    return {
      summary: {
        expectedPatients: 0,
        reportedToday: 0,
        quiet3PlusCount: 0,
        longGapCount: 0,
        averageWeeklyChangeKg: null,
        quietPatients: [],
      },
      rows: [],
    };
  }

  const [lastReports, recentRows] = await Promise.all([
    db.progressRecord.groupBy({
      by: ["patientId"],
      where: {
        clinicId: ctx.clinicId,
        patientId: { in: patientIds },
        deletedAt: null,
        weightKg: { not: null },
      },
      _max: { measuredAt: true },
    }),
    db.progressRecord.findMany({
      where: {
        clinicId: ctx.clinicId,
        patientId: { in: patientIds },
        deletedAt: null,
        weightKg: { not: null },
        measuredAt: { gte: recentSince },
      },
      orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }],
      select: {
        patientId: true,
        measuredAt: true,
        weightKg: true,
        source: true,
      },
    }),
  ]);

  const lastReportByPatient = new Map(
    lastReports.map((row) => [row.patientId, row._max.measuredAt]),
  );
  const recentByPatient = new Map<string, typeof recentRows>();
  for (const row of recentRows) {
    const bucket = recentByPatient.get(row.patientId);
    if (bucket) {
      bucket.push(row);
    } else {
      recentByPatient.set(row.patientId, [row]);
    }
  }

  const rows: DailyReportRow[] = accounts.map((account) => {
    const records = recentByPatient.get(account.patientId) ?? [];
    const lastAt = lastReportByPatient.get(account.patientId) ?? null;
    const lastReportDate = lastAt ? dateOnlyFromStored(lastAt) : null;
    const daysSinceLastReport = lastReportDate
      ? daysBetweenUtc(lastReportDate, today)
      : null;

    const todayRecords = records.filter(
      (row) =>
        row.measuredAt.getTime() >= todayBounds.start.getTime() &&
        row.measuredAt.getTime() < todayBounds.end.getTime(),
    );
    const todayRow =
      todayRecords.find(
        (row) => row.source === MeasurementSource.PATIENT_SELF,
      ) ??
      todayRecords[0] ??
      null;

    // The most recent weight on/before "seven days ago" is the baseline.
    const baseline = records.find(
      (row) => row.measuredAt.getTime() <= lastWeekCutoff.getTime(),
    );
    const todayWeightKg = decimalToNumber(todayRow?.weightKg);
    const baselineWeightKg = decimalToNumber(baseline?.weightKg);
    const deltaVsLastWeekKg =
      todayWeightKg !== null && baselineWeightKg !== null
        ? Math.round((todayWeightKg - baselineWeightKg) * 100) / 100
        : null;

    return {
      patientId: account.patientId,
      patientCode: account.patient.patientCode,
      patientName: account.patient.fullName,
      lastReportDate,
      daysSinceLastReport,
      todayWeightKg,
      deltaVsLastWeekKg,
      source: todayRow
        ? todayRow.source === MeasurementSource.PATIENT_SELF
          ? "PATIENT_SELF"
          : "STAFF"
        : null,
      status: classifyQuietStreak(daysSinceLastReport),
    };
  });

  rows.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (b.daysSinceLastReport ?? 9999) - (a.daysSinceLastReport ?? 9999) ||
      a.patientName.localeCompare(b.patientName),
  );

  const quietPatients = rows
    .filter((row) => row.status === "quiet_3d" || row.status === "long_gap_14d")
    .map((row) => ({
      patientId: row.patientId,
      patientCode: row.patientCode,
      patientName: row.patientName,
      lastReportDate: row.lastReportDate,
      daysSinceLastReport: row.daysSinceLastReport,
      status: row.status,
    }));

  const deltas = rows
    .map((row) => row.deltaVsLastWeekKg)
    .filter((value): value is number => value !== null);

  return {
    summary: {
      expectedPatients: rows.length,
      reportedToday: rows.filter((row) => row.todayWeightKg !== null).length,
      quiet3PlusCount: rows.filter(
        (row) =>
          row.daysSinceLastReport === null || row.daysSinceLastReport >= 3,
      ).length,
      longGapCount: rows.filter((row) => row.status === "long_gap_14d").length,
      averageWeeklyChangeKg:
        deltas.length > 0
          ? Math.round(
              (deltas.reduce((sum, value) => sum + value, 0) / deltas.length) *
                100,
            ) / 100
          : null,
      quietPatients,
    },
    rows,
  };
}
