import { existsSync } from "node:fs";
import path from "node:path";
import prisma from "@/lib/database";
import { NotFoundError } from "@/lib/auth/errors";
import { type TenantContext } from "@/lib/auth/guards";
import { recordTenantViolation } from "@/lib/security/tenant";
import {
  canExportReports,
  listPatientMeasurements,
  type MeasurementPoint,
} from "@/modules/progress/service";
import { rangeToInterval } from "./schemas";
import { renderClinicActivityPdf, renderPatientProgressPdf } from "./pdf";

/**
 * Reporting data assembly + generation orchestration.
 *
 * Reports are always built from clinic-scoped database rows, never from a
 * client-supplied file or cached public artifact. Every successful generation
 * writes a `report_generated` audit row.
 */

export interface ReportClinic {
  id: string;
  name: string;
  legalName: string | null;
  registrationNo: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  timezone: string;
  brandColor: string;
  logoKey: string | null;
}

export interface ReportPatient {
  id: string;
  patientCode: string;
  fullName: string;
  dateOfBirth: Date | null;
  gender: string | null;
  phone: string | null;
  email: string | null;
  registrationStatus: string;
  createdAt: Date;
}

export interface PatientConsultationRow {
  id: string;
  consultationDate: Date;
  status: string;
  doctorName: string;
}

export interface PatientProgressReportData {
  clinic: ReportClinic;
  patient: ReportPatient;
  generatedAt: Date;
  measurements: MeasurementPoint[];
  consultations: PatientConsultationRow[];
  consultationsAvailable: boolean;
}

export interface ClinicActivityRow {
  id: string;
  patientCode: string;
  fullName: string;
  registrationStatus: string;
  createdAt: Date;
}

export interface ClinicActivityReportData {
  clinic: ReportClinic;
  from: string;
  to: string;
  generatedAt: Date;
  totalRegistrations: number;
  registrations: ClinicActivityRow[];
}

/**
 * The consultations module is built by another phase. Reports include
 * consultation history only when that module is present in this checkout; the
 * data query is guarded so this branch builds and reports correctly without it.
 */
export function isConsultationsModuleAvailable(): boolean {
  return existsSync(
    path.join(process.cwd(), "src", "modules", "consultations", "service.ts"),
  );
}

function requireReportExport(ctx: TenantContext): void {
  if (!canExportReports(ctx)) {
    throw new NotFoundError("Report not found.");
  }
}

async function loadClinic(ctx: TenantContext): Promise<ReportClinic> {
  const clinic = await prisma.clinic.findFirst({
    where: { id: ctx.clinicId, deletedAt: null },
    include: { clinicSettings: { where: { key: "branding" } } },
  });
  if (!clinic) {
    throw new NotFoundError("Clinic not found.");
  }
  const branding = clinic.clinicSettings[0]?.value as
    | { brandColor?: unknown }
    | undefined;
  return {
    id: clinic.id,
    name: clinic.name,
    legalName: clinic.legalName,
    registrationNo: clinic.registrationNo,
    email: clinic.email,
    phone: clinic.phone,
    website: clinic.website,
    addressLine1: clinic.addressLine1,
    addressLine2: clinic.addressLine2,
    city: clinic.city,
    state: clinic.state,
    postcode: clinic.postcode,
    country: clinic.country,
    timezone: clinic.timezone,
    brandColor:
      typeof branding?.brandColor === "string"
        ? branding.brandColor
        : "#0d9488",
    logoKey: clinic.logoKey,
  };
}

async function findPatient(ctx: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId: ctx.clinicId },
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      dateOfBirth: true,
      gender: true,
      phone: true,
      email: true,
      registrationStatus: true,
      createdAt: true,
    },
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
      resourceType: "patient_report",
      resourceId: patientId,
      requestId: ctx.requestId,
    });
  }
  throw new NotFoundError("Patient not found.");
}

export async function buildPatientProgressReport(
  ctx: TenantContext,
  patientId: string,
): Promise<PatientProgressReportData> {
  requireReportExport(ctx);
  const [clinic, patient] = await Promise.all([
    loadClinic(ctx),
    findPatient(ctx, patientId),
  ]);
  const measurements = await listPatientMeasurements(ctx, patientId);
  const consultationsAvailable = isConsultationsModuleAvailable();
  const consultations = consultationsAvailable
    ? await prisma.consultation.findMany({
        where: { clinicId: ctx.clinicId, patientId, deletedAt: null },
        orderBy: { consultationDate: "asc" },
        select: {
          id: true,
          consultationDate: true,
          status: true,
          doctor: { select: { fullName: true } },
        },
      })
    : [];

  return {
    clinic,
    patient,
    generatedAt: new Date(),
    measurements,
    consultationsAvailable,
    consultations: consultations.map((row) => ({
      id: row.id,
      consultationDate: row.consultationDate,
      status: row.status,
      doctorName: row.doctor.fullName,
    })),
  };
}

export async function buildClinicActivityReport(
  ctx: TenantContext,
  from: string,
  to: string,
): Promise<ClinicActivityReportData> {
  requireReportExport(ctx);
  const clinic = await loadClinic(ctx);
  const { start, endExclusive } = rangeToInterval(from, to);

  const where = {
    clinicId: ctx.clinicId,
    createdAt: { gte: start, lt: endExclusive },
    deletedAt: null,
  };

  const [totalRegistrations, patients] = await Promise.all([
    prisma.patient.count({ where }),
    prisma.patient.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { patientCode: "asc" }],
      take: 5_000,
      select: {
        id: true,
        patientCode: true,
        fullName: true,
        registrationStatus: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    clinic,
    from,
    to,
    generatedAt: new Date(),
    totalRegistrations,
    registrations: patients,
  };
}

async function auditReportGenerated(
  ctx: TenantContext,
  input: {
    reportType: "patient_progress" | "clinic_activity";
    patientId?: string | null;
    from?: string | null;
    to?: string | null;
    rowCount: number;
  },
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      clinicId: ctx.clinicId,
      actorUserId: ctx.userId,
      action: "report_generated",
      entityType: "report",
      entityId: input.patientId ?? null,
      patientId: input.patientId ?? null,
      summary:
        input.reportType === "patient_progress"
          ? "Patient progress PDF generated"
          : "Clinic activity PDF generated",
      changes: {
        reportType: input.reportType,
        from: input.from ?? null,
        to: input.to ?? null,
        rowCount: input.rowCount,
      },
      requestId: ctx.requestId,
    },
  });
}

export interface GeneratedReport {
  bytes: Uint8Array;
  filename: string;
}

export async function generatePatientProgressPdf(
  ctx: TenantContext,
  patientId: string,
): Promise<GeneratedReport> {
  const data = await buildPatientProgressReport(ctx, patientId);
  const bytes = await renderPatientProgressPdf(data);
  await auditReportGenerated(ctx, {
    reportType: "patient_progress",
    patientId: data.patient.id,
    rowCount: data.measurements.length,
  });
  return {
    bytes,
    filename: `progress-${data.patient.patientCode}-${data.generatedAt
      .toISOString()
      .slice(0, 10)}.pdf`,
  };
}

export async function generateClinicActivityPdf(
  ctx: TenantContext,
  from: string,
  to: string,
): Promise<GeneratedReport> {
  const data = await buildClinicActivityReport(ctx, from, to);
  const bytes = await renderClinicActivityPdf(data);
  await auditReportGenerated(ctx, {
    reportType: "clinic_activity",
    from,
    to,
    rowCount: data.totalRegistrations,
  });
  return {
    bytes,
    filename: `clinic-activity-${from}-to-${to}.pdf`,
  };
}
