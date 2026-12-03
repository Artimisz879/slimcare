import prisma from "@/lib/database";
import {
  ConsultationStatus,
  FormFieldType,
  ObservationType,
  Permission,
  Role,
  TreatmentPlanStatus,
} from "@/generated/prisma/enums";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  hasPermission,
  requirePermission,
  type TenantContext,
} from "@/lib/auth/guards";
import { recordTenantViolation } from "@/lib/security/tenant";
import type {
  AmendConsultationInput,
  ConsultationObservationInput,
  CreateConsultationInput,
} from "./schemas";

/**
 * Doctor workspace: consultation recording, clinic directory, patient context
 * and immutable amendment history.
 *
 * Safety rules enforced here (REQUIREMENTS §6 Module 06, §8.1):
 * - Every query is scoped by `ctx.clinicId`; foreign ids are reported as 404
 *   and recorded as tenant violations.
 * - Only a doctor with `consultation:create` may create; only a doctor with
 *   `consultation:amend` who authored the revision chain or is the patient's
 *   active primary doctor may amend. Nurses and administrators cannot write.
 * - A saved consultation is a finalised base record. Amendments always insert
 *   a new revision row with `amended_from_id` pointing at the original; no
 *   clinical column on an earlier row is updated.
 * - Every create and amendment writes an audit row. Audit payloads contain
 *   field names/counts only, never free-text clinical content.
 */

const DOCTOR_ROLE = Role.DOCTOR;

export function canCreateConsultation(ctx: TenantContext): boolean {
  return (
    ctx.role === DOCTOR_ROLE &&
    hasPermission(ctx, Permission.CONSULTATION_CREATE)
  );
}

export function canReadConsultations(ctx: TenantContext): boolean {
  return hasPermission(ctx, Permission.CONSULTATION_READ);
}

function requireConsultationDoctor(
  ctx: TenantContext,
  permission: typeof Permission.CONSULTATION_CREATE | typeof Permission.CONSULTATION_AMEND,
  message: string,
): void {
  requirePermission(ctx, permission);
  if (ctx.role !== DOCTOR_ROLE) {
    throw new ForbiddenError(message);
  }
}

async function findPatientInClinic(
  ctx: TenantContext,
  patientId: string,
) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId: ctx.clinicId, deletedAt: null },
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      dateOfBirth: true,
      gender: true,
      phone: true,
      email: true,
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
      resourceType: "patient",
      resourceId: patientId,
      requestId: ctx.requestId,
    });
  }
  throw new NotFoundError("Patient not found.");
}

async function findConsultationInClinic(
  ctx: TenantContext,
  consultationId: string,
) {
  const consultation = await prisma.consultation.findFirst({
    where: { id: consultationId, clinicId: ctx.clinicId, deletedAt: null },
  });
  if (consultation) {
    return consultation;
  }

  const foreign = await prisma.consultation.findUnique({
    where: { id: consultationId },
    select: { clinicId: true },
  });
  if (foreign && foreign.clinicId !== ctx.clinicId) {
    await recordTenantViolation({
      actorUserId: ctx.userId,
      actorClinicId: ctx.clinicId,
      attemptedClinicId: foreign.clinicId,
      resourceType: "consultation",
      resourceId: consultationId,
      requestId: ctx.requestId,
    });
  }
  throw new NotFoundError("Consultation not found.");
}

function parseConsultationDate(value: string | undefined): Date {
  if (!value) {
    return new Date();
  }
  return new Date(`${value}T00:00:00.000Z`);
}

function parseOptionalDate(value: string | undefined): Date | null {
  if (!value) {
    return null;
  }
  return new Date(`${value}T00:00:00.000Z`);
}

function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normaliseObservations(
  observations: readonly ConsultationObservationInput[],
) {
  return observations
    .map((observation) => ({
      observationType: observation.observationType as ObservationType,
      description: observation.description.trim(),
      severity: blankToNull(observation.severity),
    }))
    .filter((observation) => observation.description.length > 0);
}

function observationSummary(
  observations: ReadonlyArray<{ description: string }>,
): string {
  return observations
    .map((observation) => observation.description.trim())
    .join("\n");
}

function changedClinicalSections(
  previous: {
    clinicalNotes: string;
    observations: ReadonlyArray<{ description: string }>;
    assessment: string | null;
    plan: string | null;
    followUpAt: Date | null;
    followUpRecommendation: string | null;
  },
  next: {
    clinicalNotes: string;
    observations: ReadonlyArray<{ description: string }>;
    assessment: string;
    plan: string;
    followUpAt: Date | null;
    followUpRecommendation: string | null;
  },
): string[] {
  const changed: string[] = [];
  if (previous.clinicalNotes !== next.clinicalNotes) {
    changed.push("Clinical notes");
  }
  if (observationSummary(previous.observations) !== observationSummary(next.observations)) {
    changed.push("Observations");
  }
  if ((previous.assessment ?? "") !== next.assessment) {
    changed.push("Assessment");
  }
  if ((previous.plan ?? "") !== next.plan) {
    changed.push("Plan");
  }
  const previousFollowUp = previous.followUpAt?.getTime() ?? null;
  const nextFollowUp = next.followUpAt?.getTime() ?? null;
  if (previousFollowUp !== nextFollowUp) {
    changed.push("Follow-up date");
  }
  if ((previous.followUpRecommendation ?? "") !== (next.followUpRecommendation ?? "")) {
    changed.push("Follow-up recommendation");
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Patient context
// ---------------------------------------------------------------------------

export interface ConsultationPatientContext {
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    dateOfBirth: Date | null;
    gender: string | null;
    phone: string | null;
    email: string | null;
  };
  conditions: Array<{ id: string; title: string; details: string | null }>;
  allergies: Array<{
    id: string;
    allergen: string;
    reaction: string | null;
    severity: string;
  }>;
  medications: Array<{
    id: string;
    name: string;
    dosage: string | null;
    frequency: string | null;
    route: string | null;
  }>;
  questionnaire: {
    id: string;
    formName: string;
    versionNo: number;
    submittedAt: Date;
    answers: Array<{ label: string; displayValue: string }>;
  } | null;
  measurements: Array<{
    id: string;
    measuredAt: Date;
    weightKg: string | null;
    heightCm: string | null;
    bmi: string | null;
    waistCm: string | null;
    systolic: number | null;
    diastolic: number | null;
    heartRate: number | null;
    source: string;
  }>;
}

function optionLabel(options: unknown, value: unknown): string {
  if (!Array.isArray(options)) {
    return String(value);
  }
  for (const item of options) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    if (
      typeof record.value === "string" &&
      typeof record.label === "string" &&
      record.value === value
    ) {
      return record.label;
    }
  }
  return String(value);
}

function displayAnswerValue(
  fieldType: FormFieldType,
  value: unknown,
  options: unknown,
): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "—";
    }
    return value.map((item) => optionLabel(options, item)).join(", ");
  }
  if (
    fieldType === FormFieldType.SINGLE_SELECT ||
    fieldType === FormFieldType.DROPDOWN
  ) {
    return optionLabel(options, value);
  }
  if (fieldType === FormFieldType.DATE && typeof value === "string") {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en-MY", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(date);
    }
  }
  return String(value);
}

export async function getPatientConsultationContext(
  ctx: TenantContext,
  patientId: string,
): Promise<ConsultationPatientContext> {
  requirePermission(ctx, Permission.CONSULTATION_READ);
  const patient = await findPatientInClinic(ctx, patientId);

  const [conditions, allergies, medications, submission, measurements] =
    await Promise.all([
      prisma.medicalHistory.findMany({
        where: {
          clinicId: ctx.clinicId,
          patientId,
          deletedAt: null,
          isCurrent: true,
        },
        orderBy: { recordedAt: "desc" },
        take: 20,
        select: { id: true, title: true, details: true },
      }),
      prisma.patientAllergy.findMany({
        where: {
          clinicId: ctx.clinicId,
          patientId,
          deletedAt: null,
          isActive: true,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          allergen: true,
          reaction: true,
          severity: true,
        },
      }),
      prisma.patientMedication.findMany({
        where: {
          clinicId: ctx.clinicId,
          patientId,
          deletedAt: null,
          isCurrent: true,
        },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          name: true,
          dosage: true,
          frequency: true,
          route: true,
        },
      }),
      prisma.formSubmission.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId,
          deletedAt: null,
          submittedAt: { not: null },
        },
        orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          submittedAt: true,
          createdAt: true,
          form: { select: { name: true } },
          formVersion: {
            select: {
              versionNo: true,
              fields: { orderBy: { displayOrder: "asc" } },
            },
          },
          answers: { select: { fieldId: true, value: true } },
        },
      }),
      prisma.progressRecord.findMany({
        where: { clinicId: ctx.clinicId, patientId, deletedAt: null },
        orderBy: { measuredAt: "desc" },
        take: 12,
        select: {
          id: true,
          measuredAt: true,
          weightKg: true,
          heightCm: true,
          bmi: true,
          waistCm: true,
          systolic: true,
          diastolic: true,
          heartRate: true,
          source: true,
        },
      }),
    ]);

  let questionnaire: ConsultationPatientContext["questionnaire"] = null;
  if (submission) {
    const answerByFieldId = new Map(
      submission.answers.map((answer) => [answer.fieldId, answer.value]),
    );
    const answers = submission.formVersion.fields
      .filter((field) => answerByFieldId.has(field.id))
      .map((field) => ({
        label: field.label,
        displayValue: displayAnswerValue(
          field.fieldType,
          answerByFieldId.get(field.id),
          field.options,
        ),
      }));
    questionnaire = {
      id: submission.id,
      formName: submission.form.name,
      versionNo: submission.formVersion.versionNo,
      submittedAt: submission.submittedAt ?? submission.createdAt,
      answers,
    };
  }

  return {
    patient: {
      id: patient.id,
      patientCode: patient.patientCode,
      fullName: patient.fullName,
      dateOfBirth: patient.dateOfBirth,
      gender: patient.gender,
      phone: patient.phone,
      email: patient.email,
    },
    conditions,
    allergies: allergies.map((allergy) => ({
      id: allergy.id,
      allergen: allergy.allergen,
      reaction: allergy.reaction,
      severity: allergy.severity,
    })),
    medications,
    questionnaire,
    measurements: measurements.map((measurement) => ({
      id: measurement.id,
      measuredAt: measurement.measuredAt,
      weightKg: measurement.weightKg?.toString() ?? null,
      heightCm: measurement.heightCm?.toString() ?? null,
      bmi: measurement.bmi?.toString() ?? null,
      waistCm: measurement.waistCm?.toString() ?? null,
      systolic: measurement.systolic,
      diastolic: measurement.diastolic,
      heartRate: measurement.heartRate,
      source: measurement.source,
    })),
  };
}

// ---------------------------------------------------------------------------
// Directory
// ---------------------------------------------------------------------------

export interface ConsultationListRow {
  id: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  consultationDate: Date;
  doctorName: string;
  status: ConsultationStatus;
  version: number;
  amendedFromId: string | null;
  createdAt: Date;
}

export interface ConsultationListOptions {
  q?: string;
  patientId?: string;
  take?: number;
}

export interface ConsultationListResult {
  rows: ConsultationListRow[];
  total: number;
}

export async function listConsultations(
  ctx: TenantContext,
  options: ConsultationListOptions = {},
): Promise<ConsultationListResult> {
  requirePermission(ctx, Permission.CONSULTATION_READ);

  const where = {
    clinicId: ctx.clinicId,
    deletedAt: null,
    ...(options.patientId ? { patientId: options.patientId } : {}),
    ...(options.q && options.q.trim()
      ? {
          patient: {
            OR: [
              {
                patientCode: {
                  contains: options.q.trim(),
                  mode: "insensitive" as const,
                },
              },
              {
                fullName: {
                  contains: options.q.trim(),
                  mode: "insensitive" as const,
                },
              },
            ],
          },
        }
      : {}),
  };

  const take = Math.min(Math.max(options.take ?? 100, 1), 200);
  const [total, rows] = await Promise.all([
    prisma.consultation.count({ where }),
    prisma.consultation.findMany({
      where,
      orderBy: [{ consultationDate: "desc" }, { version: "asc" }],
      take,
      select: {
        id: true,
        patientId: true,
        consultationDate: true,
        status: true,
        version: true,
        amendedFromId: true,
        createdAt: true,
        patient: { select: { patientCode: true, fullName: true } },
        doctor: { select: { fullName: true } },
      },
    }),
  ]);

  return {
    total,
    rows: rows.map((row) => ({
      id: row.id,
      patientId: row.patientId,
      patientCode: row.patient.patientCode,
      patientName: row.patient.fullName,
      consultationDate: row.consultationDate,
      doctorName: row.doctor.fullName,
      status: row.status,
      version: row.version,
      amendedFromId: row.amendedFromId,
      createdAt: row.createdAt,
    })),
  };
}

export async function listPatientConsultations(
  ctx: TenantContext,
  patientId: string,
): Promise<ConsultationListRow[]> {
  requirePermission(ctx, Permission.CONSULTATION_READ);
  await findPatientInClinic(ctx, patientId);
  const result = await listConsultations(ctx, {
    patientId,
    take: 200,
  });
  return result.rows;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export interface CreatedConsultation {
  id: string;
  patientId: string;
  version: number;
}

export async function createConsultation(
  ctx: TenantContext,
  input: CreateConsultationInput,
): Promise<CreatedConsultation> {
  requireConsultationDoctor(
    ctx,
    Permission.CONSULTATION_CREATE,
    "Only a doctor can record consultations.",
  );
  const patient = await findPatientInClinic(ctx, input.patientId);
  const observations = normaliseObservations(input.observations);
  const now = new Date();
  const consultationDate = parseConsultationDate(input.consultationDate);
  const followUpAt = parseOptionalDate(input.followUpAt);
  const clinicalNotes = input.clinicalNotes.trim();
  const assessment = input.assessment.trim();
  const plan = input.plan.trim();
  const followUpRecommendation = blankToNull(input.followUpRecommendation);

  return prisma.$transaction(async (tx) => {
    const consultation = await tx.consultation.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        doctorId: ctx.userId,
        status: ConsultationStatus.FINALISED,
        consultationDate,
        clinicalNotes,
        observations:
          observations.length > 0
            ? observations.map((observation) => observation.description).join("\n")
            : null,
        assessment,
        plan,
        followUpAt,
        followUpRecommendation,
        finalisedAt: now,
        version: 1,
      },
      select: { id: true, version: true },
    });

    if (observations.length > 0) {
      await tx.clinicalObservation.createMany({
        data: observations.map((observation) => ({
          clinicId: ctx.clinicId,
          patientId: patient.id,
          consultationId: consultation.id,
          recordedById: ctx.userId,
          observationType: observation.observationType,
          description: observation.description,
          severity: observation.severity,
          observedAt: consultationDate,
        })),
      });
    }

    await tx.clinicalAssessment.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        consultationId: consultation.id,
        assessedById: ctx.userId,
        assessmentDate: consultationDate,
        assessment,
        recommendations: followUpRecommendation,
      },
    });

    await tx.treatmentPlan.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        consultationId: consultation.id,
        createdById: ctx.userId,
        title: "Consultation plan",
        description: plan,
        status: TreatmentPlanStatus.ACTIVE,
        startDate: consultationDate,
        reviewAt: followUpAt,
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "consultation.created",
        entityType: "consultation",
        entityId: consultation.id,
        patientId: patient.id,
        summary: "Consultation recorded and finalised",
        changes: {
          patientCode: patient.patientCode,
          version: consultation.version,
          observationCount: observations.length,
          hasAssessment: assessment.length > 0,
          hasPlan: plan.length > 0,
          hasFollowUp: followUpAt !== null || followUpRecommendation !== null,
        },
        requestId: ctx.requestId,
      },
    });

    return {
      id: consultation.id,
      patientId: patient.id,
      version: consultation.version,
    };
  });
}

// ---------------------------------------------------------------------------
// Amendment
// ---------------------------------------------------------------------------

async function doctorIsPartOfRevisionChain(
  ctx: TenantContext,
  rootId: string,
): Promise<boolean> {
  const authored = await prisma.consultation.findFirst({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      doctorId: ctx.userId,
      OR: [{ id: rootId }, { amendedFromId: rootId }],
    },
    select: { id: true },
  });
  return authored !== null;
}

async function doctorIsPrimaryDoctorOfRecord(
  ctx: TenantContext,
  patientId: string,
): Promise<boolean> {
  const assignment = await prisma.patientAssignment.findFirst({
    where: {
      clinicId: ctx.clinicId,
      patientId,
      userId: ctx.userId,
      assignmentType: "PRIMARY_DOCTOR",
      isActive: true,
      deletedAt: null,
    },
    select: { id: true },
  });
  return assignment !== null;
}

async function canDoctorAmendChain(
  ctx: TenantContext,
  rootId: string,
  patientId: string,
): Promise<boolean> {
  if (
    ctx.role !== DOCTOR_ROLE ||
    !hasPermission(ctx, Permission.CONSULTATION_AMEND)
  ) {
    return false;
  }
  if (await doctorIsPartOfRevisionChain(ctx, rootId)) {
    return true;
  }
  return doctorIsPrimaryDoctorOfRecord(ctx, patientId);
}

export interface AmendedConsultation {
  id: string;
  patientId: string;
  version: number;
  originalId: string;
  previousId: string;
}

export async function amendConsultation(
  ctx: TenantContext,
  input: AmendConsultationInput,
): Promise<AmendedConsultation> {
  requireConsultationDoctor(
    ctx,
    Permission.CONSULTATION_AMEND,
    "Only a doctor can amend consultations.",
  );
  const source = await findConsultationInClinic(ctx, input.consultationId);
  const rootId = source.amendedFromId ?? source.id;

  if (!(await canDoctorAmendChain(ctx, rootId, source.patientId))) {
    throw new ForbiddenError(
      "Only the doctor who authored this consultation or the patient's doctor of record can amend it.",
    );
  }

  const observations = normaliseObservations(input.observations);
  const now = new Date();
  const clinicalNotes = input.clinicalNotes.trim();
  const assessment = input.assessment.trim();
  const plan = input.plan.trim();
  const followUpAt = parseOptionalDate(input.followUpAt);
  const followUpRecommendation = blankToNull(input.followUpRecommendation);
  const amendmentReason = input.amendmentReason.trim();

  const [sourceObservations, aggregate] = await Promise.all([
    prisma.clinicalObservation.findMany({
      where: {
        clinicId: ctx.clinicId,
        consultationId: source.id,
        deletedAt: null,
      },
      orderBy: { createdAt: "asc" },
      select: { description: true },
    }),
    prisma.consultation.aggregate({
      where: {
        clinicId: ctx.clinicId,
        deletedAt: null,
        OR: [{ id: rootId }, { amendedFromId: rootId }],
      },
      _max: { version: true },
    }),
  ]);

  const nextVersion = (aggregate._max.version ?? source.version) + 1;

  return prisma.$transaction(async (tx) => {
    const revision = await tx.consultation.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: source.patientId,
        doctorId: ctx.userId,
        appointmentId: source.appointmentId,
        status: ConsultationStatus.AMENDED,
        // An amendment corrects the documentation of the same encounter; the
        // encounter date is never moved by a correction.
        consultationDate: source.consultationDate,
        clinicalNotes,
        observations:
          observations.length > 0
            ? observations.map((observation) => observation.description).join("\n")
            : null,
        assessment,
        plan,
        followUpAt,
        followUpRecommendation,
        finalisedAt: now,
        amendedFromId: rootId,
        amendmentReason,
        version: nextVersion,
      },
      select: { id: true, version: true },
    });

    if (observations.length > 0) {
      await tx.clinicalObservation.createMany({
        data: observations.map((observation) => ({
          clinicId: ctx.clinicId,
          patientId: source.patientId,
          consultationId: revision.id,
          recordedById: ctx.userId,
          observationType: observation.observationType,
          description: observation.description,
          severity: observation.severity,
          observedAt: source.consultationDate,
        })),
      });
    }

    await tx.clinicalAssessment.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: source.patientId,
        consultationId: revision.id,
        assessedById: ctx.userId,
        assessmentDate: source.consultationDate,
        assessment,
        recommendations: followUpRecommendation,
      },
    });

    await tx.treatmentPlan.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: source.patientId,
        consultationId: revision.id,
        createdById: ctx.userId,
        title: "Consultation plan",
        description: plan,
        status: TreatmentPlanStatus.ACTIVE,
        startDate: source.consultationDate,
        reviewAt: followUpAt,
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "consultation.amended",
        entityType: "consultation",
        entityId: revision.id,
        patientId: source.patientId,
        summary: "Consultation amended with a new revision",
        changes: {
          originalConsultationId: rootId,
          previousConsultationId: source.id,
          version: revision.version,
          amendmentReason,
          changedSections: changedClinicalSections(
            {
              clinicalNotes: source.clinicalNotes,
              observations: sourceObservations,
              assessment: source.assessment,
              plan: source.plan,
              followUpAt: source.followUpAt,
              followUpRecommendation: source.followUpRecommendation,
            },
            {
              clinicalNotes,
              observations,
              assessment,
              plan,
              followUpAt,
              followUpRecommendation,
            },
          ),
        },
        requestId: ctx.requestId,
      },
    });

    return {
      id: revision.id,
      patientId: source.patientId,
      version: revision.version,
      originalId: rootId,
      previousId: source.id,
    };
  });
}

// ---------------------------------------------------------------------------
// Detail and revision history
// ---------------------------------------------------------------------------

export interface ConsultationObservationView {
  id: string;
  observationType: ObservationType;
  description: string;
  severity: string | null;
}

export interface ConsultationRevisionView {
  id: string;
  version: number;
  status: ConsultationStatus;
  doctorId: string;
  doctorName: string;
  createdAt: Date;
  consultationDate: Date;
  amendmentReason: string | null;
  changedSections: string[];
  clinicalNotes: string;
  observations: ConsultationObservationView[];
  assessment: string | null;
  plan: string | null;
  followUpAt: Date | null;
  followUpRecommendation: string | null;
}

export interface ConsultationDetail {
  id: string;
  rootId: string;
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    dateOfBirth: Date | null;
    gender: string | null;
    phone: string | null;
    email: string | null;
  };
  doctorName: string;
  consultationDate: Date;
  status: ConsultationStatus;
  version: number;
  amendedFromId: string | null;
  amendmentReason: string | null;
  clinicalNotes: string;
  observations: ConsultationObservationView[];
  assessment: string | null;
  plan: string | null;
  followUpAt: Date | null;
  followUpRecommendation: string | null;
  createdAt: Date;
  finalisedAt: Date | null;
  canAmend: boolean;
  revisions: ConsultationRevisionView[];
}

export async function getConsultationDetail(
  ctx: TenantContext,
  consultationId: string,
): Promise<ConsultationDetail> {
  requirePermission(ctx, Permission.CONSULTATION_READ);
  const consultation = await findConsultationInClinic(ctx, consultationId);
  const rootId = consultation.amendedFromId ?? consultation.id;

  const rows = await prisma.consultation.findMany({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      OR: [{ id: rootId }, { amendedFromId: rootId }],
    },
    orderBy: [{ version: "asc" }, { createdAt: "asc" }],
    include: {
      doctor: { select: { id: true, fullName: true } },
      patient: {
        select: {
          id: true,
          patientCode: true,
          fullName: true,
          dateOfBirth: true,
          gender: true,
          phone: true,
          email: true,
        },
      },
      clinicalObservations: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          observationType: true,
          description: true,
          severity: true,
        },
      },
    },
  });

  const revisions: ConsultationRevisionView[] = rows.map((row, index) => {
    const previous = index > 0 ? rows[index - 1] : null;
    return {
      id: row.id,
      version: row.version,
      status: row.status,
      doctorId: row.doctor.id,
      doctorName: row.doctor.fullName,
      createdAt: row.createdAt,
      consultationDate: row.consultationDate,
      amendmentReason: row.amendmentReason,
      changedSections: previous
        ? changedClinicalSections(
            {
              clinicalNotes: previous.clinicalNotes,
              observations: previous.clinicalObservations,
              assessment: previous.assessment,
              plan: previous.plan,
              followUpAt: previous.followUpAt,
              followUpRecommendation: previous.followUpRecommendation,
            },
            {
              clinicalNotes: row.clinicalNotes,
              observations: row.clinicalObservations,
              assessment: row.assessment ?? "",
              plan: row.plan ?? "",
              followUpAt: row.followUpAt,
              followUpRecommendation: row.followUpRecommendation,
            },
          )
        : [],
      clinicalNotes: row.clinicalNotes,
      observations: row.clinicalObservations.map((observation) => ({
        id: observation.id,
        observationType: observation.observationType,
        description: observation.description,
        severity: observation.severity,
      })),
      assessment: row.assessment,
      plan: row.plan,
      followUpAt: row.followUpAt,
      followUpRecommendation: row.followUpRecommendation,
    };
  });

  const root = rows.find((row) => row.id === rootId) ?? rows[0];
  const primary = rows.find((row) => row.id === consultation.id) ?? root;

  return {
    id: primary.id,
    rootId,
    patient: {
      id: primary.patient.id,
      patientCode: primary.patient.patientCode,
      fullName: primary.patient.fullName,
      dateOfBirth: primary.patient.dateOfBirth,
      gender: primary.patient.gender,
      phone: primary.patient.phone,
      email: primary.patient.email,
    },
    doctorName: primary.doctor.fullName,
    consultationDate: primary.consultationDate,
    status: primary.status,
    version: primary.version,
    amendedFromId: primary.amendedFromId,
    amendmentReason: primary.amendmentReason,
    clinicalNotes: primary.clinicalNotes,
    observations: primary.clinicalObservations.map((observation) => ({
      id: observation.id,
      observationType: observation.observationType,
      description: observation.description,
      severity: observation.severity,
    })),
    assessment: primary.assessment,
    plan: primary.plan,
    followUpAt: primary.followUpAt,
    followUpRecommendation: primary.followUpRecommendation,
    createdAt: primary.createdAt,
    finalisedAt: primary.finalisedAt,
    canAmend: await canDoctorAmendChain(ctx, rootId, primary.patient.id),
    revisions,
  };
}

// ---------------------------------------------------------------------------
// Patient selector for the clinic-wide consultation page
// ---------------------------------------------------------------------------

export interface ConsultationPatientOption {
  id: string;
  patientCode: string;
  fullName: string;
}

export async function listConsultationPatientOptions(
  ctx: TenantContext,
): Promise<ConsultationPatientOption[]> {
  requireConsultationDoctor(
    ctx,
    Permission.CONSULTATION_CREATE,
    "Only a doctor can record consultations.",
  );
  return prisma.patient.findMany({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      archivedAt: null,
    },
    orderBy: [{ fullName: "asc" }, { patientCode: "asc" }],
    take: 500,
    select: { id: true, patientCode: true, fullName: true },
  });
}
