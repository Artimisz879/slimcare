import prisma from "@/lib/database";
import { MeasurementSource, Permission, Role } from "@/generated/prisma/enums";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  hasPermission,
  requirePermission,
  type TenantContext,
} from "@/lib/auth/guards";
import { recordTenantViolation } from "@/lib/security/tenant";
import { displayBmi, normaliseMeasurement } from "./measurement";
import type { MeasurementInput } from "./schemas";

/**
 * Progress monitoring use cases.
 *
 * Recording policy (REQUIREMENTS Module 07 + Module 10):
 * - clinic owner, administrator, doctor and nurse can record measurements,
 *   including blood pressure;
 * - the same roles can view the patient's trend;
 * - only a clinician/administrator report permission can export reports;
 * - measurements are append-only. There is no update or delete path in the
 *   application, and the database trigger added in the Phase 6 migration
 *   rejects both operations.
 * Everything is scoped by `ctx.clinicId`; a UUID from another clinic is a 404.
 */

const PROGRESS_ROLES: readonly Role[] = [
  Role.CLINIC_OWNER,
  Role.CLINIC_ADMIN,
  Role.DOCTOR,
  Role.NURSE,
];

const RECORDING_ROLES: readonly Role[] = [
  Role.CLINIC_OWNER,
  Role.CLINIC_ADMIN,
  Role.DOCTOR,
  Role.NURSE,
];

export function canViewProgress(ctx: TenantContext): boolean {
  return (
    PROGRESS_ROLES.includes(ctx.role) &&
    (hasPermission(ctx, Permission.PROGRESS_READ) ||
      hasPermission(ctx, Permission.PROGRESS_WRITE))
  );
}

export function canRecordMeasurement(ctx: TenantContext): boolean {
  if (!RECORDING_ROLES.includes(ctx.role)) {
    return false;
  }
  // Owners and administrators have PROGRESS_READ but the base role matrix does
  // not grant PROGRESS_WRITE to them; the Phase 6 requirement explicitly makes
  // recording a clinic-management capability. Nurses and doctors already hold
  // PROGRESS_WRITE.
  return (
    hasPermission(ctx, Permission.PROGRESS_WRITE) ||
    ctx.role === Role.CLINIC_OWNER ||
    ctx.role === Role.CLINIC_ADMIN
  );
}

export function canExportReports(ctx: TenantContext): boolean {
  return (
    hasPermission(ctx, Permission.REPORT_READ) &&
    hasPermission(ctx, Permission.REPORT_EXPORT) &&
    PROGRESS_ROLES.includes(ctx.role) &&
    ctx.role !== Role.NURSE
  );
}

export type ProgressServiceErrorCode = "validation" | "not_found";

export class ProgressServiceError extends Error {
  readonly code: ProgressServiceErrorCode;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: ProgressServiceErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "ProgressServiceError";
    this.code = code;
    this.fieldErrors = fieldErrors ?? {};
  }
}

export interface MeasurementPoint {
  id: string;
  patientId: string;
  measuredAt: Date;
  weightKg: number | null;
  heightCm: number | null;
  waistCm: number | null;
  bmi: number | null;
  /** Display-only recompute from weight/height; stored BMI is the fallback. */
  bmiDisplay: number | null;
  systolic: number | null;
  diastolic: number | null;
  note: string | null;
  recordedByName: string;
  source: MeasurementSource;
}

export interface RecentMeasurementRow extends MeasurementPoint {
  patientCode: string;
  patientName: string;
}

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function requireProgressView(ctx: TenantContext): void {
  if (!canViewProgress(ctx)) {
    throw new ForbiddenError("You do not have permission to view progress records.");
  }
}

async function findPatientInClinic(ctx: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId: ctx.clinicId },
    select: { id: true, clinicId: true, patientCode: true, fullName: true, deletedAt: true },
  });
  if (patient) {
    return patient;
  }

  const foreign = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { clinicId: true },
  });
  if (foreign && foreign.clinicId !== ctx.clinicId) {
    await recordTenantViolation({
      actorUserId: ctx.userId,
      actorClinicId: ctx.clinicId,
      attemptedClinicId: foreign.clinicId,
      resourceType: "patient",
      resourceId: patientId,
      requestId: ctx.requestId,
    });
  }
  throw new NotFoundError("Patient not found.");
}

function mapPoint(record: {
  id: string;
  patientId: string;
  measuredAt: Date;
  weightKg: unknown;
  heightCm: unknown;
  waistCm: unknown;
  bmi: unknown;
  systolic: number | null;
  diastolic: number | null;
  notes: string | null;
  source: MeasurementSource;
  recordedBy: { fullName: string } | null;
}): MeasurementPoint {
  const weightKg = decimalToNumber(record.weightKg);
  const heightCm = decimalToNumber(record.heightCm);
  const bmi = decimalToNumber(record.bmi);
  return {
    id: record.id,
    patientId: record.patientId,
    measuredAt: record.measuredAt,
    weightKg,
    heightCm,
    waistCm: decimalToNumber(record.waistCm),
    bmi,
    bmiDisplay: displayBmi({ weightKg, heightCm, bmi }),
    systolic: record.systolic,
    diastolic: record.diastolic,
    note: record.notes,
    recordedByName:
      record.source === MeasurementSource.PATIENT_SELF
        ? "Patient (portal)"
        : (record.recordedBy?.fullName ?? "Clinic staff"),
    source: record.source,
  };
}

/**
 * Records one new measurement row. Existing rows are never touched: a repeat
 * visit always appends a new history row (Scenario F).
 */
export async function recordMeasurement(
  ctx: TenantContext,
  patientId: string,
  input: MeasurementInput,
): Promise<{ id: string; bmi: number | null }> {
  if (!canRecordMeasurement(ctx)) {
    throw new ForbiddenError(
      "Your role cannot record progress measurements.",
    );
  }

  const patient = await findPatientInClinic(ctx, patientId);
  if (patient.deletedAt) {
    throw new ProgressServiceError(
      "validation",
      "Archived patients cannot receive new measurements. Restore or review the record first.",
    );
  }

  const normalised = normaliseMeasurement({
    measuredAt: input.measuredAt,
    weight: input.weight,
    weightUnit: input.weightUnit,
    height: input.height,
    heightUnit: input.heightUnit,
    waistCm: input.waistCm,
    systolic: input.systolic,
    diastolic: input.diastolic,
    note: input.note,
  });
  if (!normalised.ok || !normalised.value) {
    throw new ProgressServiceError(
      "validation",
      "Check the measurement values and try again.",
      normalised.fieldErrors,
    );
  }

  const value = normalised.value;
  const recordedFields = [
    value.weightKg !== null ? "weight" : null,
    value.heightCm !== null ? "height" : null,
    value.waistCm !== null ? "waist" : null,
    value.systolic !== null ? "blood_pressure" : null,
  ].filter((field): field is string => field !== null);

  const created = await prisma.$transaction(async (tx) => {
    const record = await tx.progressRecord.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        recordedById: ctx.userId,
        measuredAt: value.measuredAt,
        weightKg: value.weightKg,
        heightCm: value.heightCm,
        waistCm: value.waistCm,
        systolic: value.systolic,
        diastolic: value.diastolic,
        bmi: value.bmi,
        notes: value.note,
        source: MeasurementSource.STAFF_MEASURED,
      },
      select: { id: true, bmi: true },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "progress.measurement.recorded",
        entityType: "progress_record",
        entityId: record.id,
        patientId: patient.id,
        summary: "Progress measurement recorded",
        // Field names only: clinical values are not copied into audit logs.
        changes: {
          recordedFields,
          source: MeasurementSource.STAFF_MEASURED,
        },
        requestId: ctx.requestId,
      },
    });

    return record;
  });

  return { id: created.id, bmi: decimalToNumber(created.bmi) };
}

/**
 * Chronological (oldest first) history for charts. Keeping the ordering in the
 * service guarantees every chart consumer receives the same series shape.
 */
export async function listPatientMeasurements(
  ctx: TenantContext,
  patientId: string,
): Promise<MeasurementPoint[]> {
  requireProgressView(ctx);
  await findPatientInClinic(ctx, patientId);

  const records = await prisma.progressRecord.findMany({
    where: { clinicId: ctx.clinicId, patientId, deletedAt: null },
    orderBy: [{ measuredAt: "asc" }, { createdAt: "asc" }],
    include: { recordedBy: { select: { fullName: true } } },
  });

  return records.map(mapPoint);
}

/** Explicit alias used by the chart component's data contract. */
export const getProgressSeries = listPatientMeasurements;

export async function listRecentMeasurements(
  ctx: TenantContext,
  limit = 25,
): Promise<RecentMeasurementRow[]> {
  requireProgressView(ctx);
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)));

  const records = await prisma.progressRecord.findMany({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      patient: { deletedAt: null },
    },
    orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }],
    take: safeLimit,
    include: {
      recordedBy: { select: { fullName: true } },
      patient: { select: { patientCode: true, fullName: true } },
    },
  });

  return records.map((record) => ({
    ...mapPoint(record),
    patientCode: record.patient.patientCode,
    patientName: record.patient.fullName,
  }));
}

/**
 * Measurements are history. There is deliberately no edit or delete service
 * path, and these guards make the policy explicit for callers and tests.
 */
export async function updateMeasurement(
  _ctx: TenantContext,
  _measurementId: string,
): Promise<never> {
  void _ctx;
  void _measurementId;
  throw new ForbiddenError(
    "Progress measurements are append-only and cannot be edited.",
  );
}

export async function deleteMeasurement(
  _ctx: TenantContext,
  _measurementId: string,
): Promise<never> {
  void _ctx;
  void _measurementId;
  throw new ForbiddenError(
    "Progress measurements are append-only and cannot be deleted.",
  );
}

export function requireReportAccess(ctx: TenantContext): void {
  requirePermission(ctx, Permission.REPORT_READ);
  requirePermission(ctx, Permission.REPORT_EXPORT);
  if (!canExportReports(ctx)) {
    throw new ForbiddenError("Your role cannot export clinic reports.");
  }
}
