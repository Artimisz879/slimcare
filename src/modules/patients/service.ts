import prisma from "@/lib/database";
import { Prisma } from "@/generated/prisma/client";
import {
  AllergySeverity,
  FormFieldType,
  Gender,
  IdentificationType,
  MedicalHistoryCategory,
  Permission,
  RegistrationStatus,
  Role,
  type Role as RoleType,
} from "@/generated/prisma/enums";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  hasPermission,
  requirePermission,
  type TenantContext,
} from "@/lib/auth/guards";
import { recordTenantViolation } from "@/lib/security/tenant";
import { normalizeIdNumber, normalizeName, normalizePhoneMY } from "@/modules/intake/duplicate";
import {
  parseDateOnly,
  todayDateOnly,
  validateAnswersAgainstVersion,
  type VersionFieldDefinition,
} from "@/modules/intake/validation";
import type {
  AllergyInput,
  CreatePatientInput,
  MedicalHistoryInput,
  MedicationInput,
  PatientDirectoryQuery,
  PersonalInfoInput,
} from "./schemas";

/**
 * Patient directory, profile and medical-history use cases.
 *
 * Every query is scoped by `ctx.clinicId`. A UUID supplied by a form is never
 * trusted: a row that exists in another clinic is reported as 404 and records a
 * tenant violation (ARCHITECTURE §3.2, Scenario D). Platform administrators
 * have no patient permission and are rejected before any query runs.
 */

const PERSONAL_EDITOR_ROLES: readonly RoleType[] = [
  Role.CLINIC_OWNER,
  Role.CLINIC_MEMBER,
];

const MEDICAL_EDITOR_ROLES: readonly RoleType[] = [
  Role.CLINIC_OWNER,
  Role.CLINIC_MEMBER,
];

const ARCHIVE_ROLES: readonly RoleType[] = [
  Role.CLINIC_OWNER,
  Role.CLINIC_MEMBER,
];

export function canCreatePatient(ctx: TenantContext): boolean {
  return hasPermission(ctx, Permission.PATIENT_CREATE);
}

export function canEditPersonalInfo(ctx: TenantContext): boolean {
  return (
    hasPermission(ctx, Permission.PATIENT_UPDATE) &&
    PERSONAL_EDITOR_ROLES.includes(ctx.role)
  );
}

export function canEditMedicalHistory(ctx: TenantContext): boolean {
  return (
    hasPermission(ctx, Permission.MEDICAL_WRITE) &&
    MEDICAL_EDITOR_ROLES.includes(ctx.role)
  );
}

export function canArchivePatient(ctx: TenantContext): boolean {
  return (
    hasPermission(ctx, Permission.PATIENT_DELETE) &&
    ARCHIVE_ROLES.includes(ctx.role)
  );
}

export type PatientServiceErrorCode =
  | "validation"
  | "duplicate_id"
  | "conflict";

export class PatientServiceError extends Error {
  readonly code: PatientServiceErrorCode;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: PatientServiceErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "PatientServiceError";
    this.code = code;
    this.fieldErrors = fieldErrors ?? {};
  }
}

function requireRoleIn(
  ctx: TenantContext,
  allowed: readonly RoleType[],
  message: string,
): void {
  if (!allowed.includes(ctx.role)) {
    throw new ForbiddenError(message);
  }
}

async function findPatientInClinic(
  ctx: TenantContext,
  patientId: string,
) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId: ctx.clinicId },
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

function dateOnly(value: string | undefined | null): Date | null {
  if (!value) {
    return null;
  }
  return parseDateOnly(value);
}

function blankToNull(value: string | undefined | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function mapIdType(value: string | undefined | null): IdentificationType | null {
  switch (value) {
    case "nric":
      return IdentificationType.NRIC;
    case "passport":
      return IdentificationType.PASSPORT;
    case "other":
      return IdentificationType.OTHER;
    default:
      return null;
  }
}

function mapGender(value: string | undefined | null): Gender | null {
  switch (value) {
    case "male":
      return Gender.MALE;
    case "female":
      return Gender.FEMALE;
    case "other":
      return Gender.OTHER;
    case "undisclosed":
      return Gender.UNDISCLOSED;
    default:
      return null;
  }
}

function displayDateValue(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    return value;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Directory
// ---------------------------------------------------------------------------

export interface PatientDirectoryRow {
  id: string;
  patientCode: string;
  fullName: string;
  phone: string | null;
  registrationStatus: RegistrationStatus;
  createdAt: Date;
  archivedAt: Date | null;
  lastConsultation: {
    id: string;
    consultationDate: Date;
    doctorName: string;
  } | null;
}

export interface PatientDirectoryResult {
  rows: PatientDirectoryRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listPatients(
  ctx: TenantContext,
  query: PatientDirectoryQuery,
): Promise<PatientDirectoryResult> {
  requirePermission(ctx, Permission.PATIENT_READ);

  const where: Prisma.PatientWhereInput = {
    clinicId: ctx.clinicId,
    deletedAt: query.archived === "archived" ? { not: null } : null,
  };

  if (query.status) {
    where.registrationStatus = query.status as RegistrationStatus;
  }

  const search = query.q.trim();
  if (search) {
    const digits = search.replace(/\D/g, "");
    const conditions: Prisma.PatientWhereInput[] = [
      { patientCode: { contains: search, mode: "insensitive" } },
      { fullName: { contains: search, mode: "insensitive" } },
      { phone: { contains: search } },
      { normalizedName: { contains: normalizeName(search) } },
    ];
    if (digits.length >= 3) {
      conditions.push({ phoneNormalized: { contains: digits } });
    }
    where.OR = conditions;
  }

  const direction: Prisma.SortOrder = query.dir;
  const orderBy: Prisma.PatientOrderByWithRelationInput =
    query.sort === "code"
      ? { patientCode: direction }
      : query.sort === "name"
        ? { fullName: direction }
        : query.sort === "phone"
          ? { phone: direction }
          : query.sort === "status"
            ? { registrationStatus: direction }
            : { createdAt: direction };

  const skip = (query.page - 1) * query.pageSize;
  const [total, patients] = await Promise.all([
    prisma.patient.count({ where }),
    prisma.patient.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip,
      take: query.pageSize,
      select: {
        id: true,
        patientCode: true,
        fullName: true,
        phone: true,
        registrationStatus: true,
        createdAt: true,
        archivedAt: true,
        consultations: {
          where: { deletedAt: null },
          orderBy: { consultationDate: "desc" },
          take: 1,
          select: {
            id: true,
            consultationDate: true,
            doctor: { select: { fullName: true } },
          },
        },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));

  return {
    rows: patients.map((patient) => ({
      id: patient.id,
      patientCode: patient.patientCode,
      fullName: patient.fullName,
      phone: patient.phone,
      registrationStatus: patient.registrationStatus,
      createdAt: patient.createdAt,
      archivedAt: patient.archivedAt,
      lastConsultation: patient.consultations[0]
        ? {
            id: patient.consultations[0].id,
            consultationDate: patient.consultations[0].consultationDate,
            doctorName: patient.consultations[0].doctor.fullName,
          }
        : null,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages,
  };
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export interface PatientProfile {
  id: string;
  patientCode: string;
  fullName: string;
  normalizedName: string;
  idType: IdentificationType | null;
  idNumber: string | null;
  dateOfBirth: Date | null;
  gender: Gender | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  preferredLanguage: string | null;
  registrationStatus: RegistrationStatus;
  registrationSource: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  archivedReason: string | null;
  archivedByName: string | null;
  duplicateOf: {
    id: string;
    patientCode: string;
    fullName: string;
  } | null;
  medicalHistory: Array<{
    id: string;
    category: MedicalHistoryCategory;
    title: string;
    details: string | null;
    onsetDate: Date | null;
    isCurrent: boolean;
    recordedAt: Date;
    recordedByName: string;
  }>;
  allergies: Array<{
    id: string;
    allergen: string;
    reaction: string | null;
    severity: AllergySeverity;
    isActive: boolean;
    notedAt: Date | null;
    notes: string | null;
  }>;
  medications: Array<{
    id: string;
    name: string;
    dosage: string | null;
    frequency: string | null;
    route: string | null;
    startedAt: Date | null;
    endedAt: Date | null;
    isCurrent: boolean;
    notes: string | null;
  }>;
  submissions: Array<{
    id: string;
    status: string;
    submittedAt: Date | null;
    createdAt: Date;
    formName: string;
    versionNo: number;
  }>;
  consultations: Array<{
    id: string;
    consultationDate: Date;
    status: string;
    doctorName: string;
  }>;
  latestMeasurements: {
    source: "progress" | "submission" | null;
    measuredAt: Date | null;
    weightKg: string | null;
    heightCm: string | null;
    waistCm: string | null;
  };
}

export async function getPatientProfile(
  ctx: TenantContext,
  patientId: string,
): Promise<PatientProfile> {
  requirePermission(ctx, Permission.PATIENT_READ);

  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId: ctx.clinicId },
    include: {
      archivedBy: { select: { fullName: true } },
      duplicateOf: { select: { id: true, patientCode: true, fullName: true } },
      medicalHistories: {
        where: { deletedAt: null },
        orderBy: { recordedAt: "desc" },
        include: { recordedBy: { select: { fullName: true } } },
      },
      allergies: {
        where: { deletedAt: null },
        orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      },
      medications: {
        where: { deletedAt: null },
        orderBy: [{ isCurrent: "desc" }, { createdAt: "desc" }],
      },
      formSubmissions: {
        where: { deletedAt: null },
        orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
        take: 50,
        include: {
          form: { select: { name: true } },
          formVersion: { select: { versionNo: true } },
        },
      },
      consultations: {
        where: { deletedAt: null },
        orderBy: { consultationDate: "desc" },
        take: 50,
        include: { doctor: { select: { fullName: true } } },
      },
      progressRecords: {
        where: { deletedAt: null },
        orderBy: { measuredAt: "desc" },
        take: 1,
      },
    },
  });

  if (!patient) {
    await findPatientInClinic(ctx, patientId);
    throw new NotFoundError("Patient not found.");
  }

  let latestMeasurements: PatientProfile["latestMeasurements"] = {
    source: null,
    measuredAt: null,
    weightKg: null,
    heightCm: null,
    waistCm: null,
  };

  const progress = patient.progressRecords[0];
  if (progress) {
    latestMeasurements = {
      source: "progress",
      measuredAt: progress.measuredAt,
      weightKg: progress.weightKg?.toString() ?? null,
      heightCm: progress.heightCm?.toString() ?? null,
      waistCm: progress.waistCm?.toString() ?? null,
    };
  } else {
    const latestSubmission = await prisma.formSubmission.findFirst({
      where: {
        clinicId: ctx.clinicId,
        patientId,
        deletedAt: null,
        submittedAt: { not: null },
      },
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
      select: {
        submittedAt: true,
        createdAt: true,
        answers: {
          where: {
            fieldKey: { in: ["height_cm", "weight_kg", "waist_cm"] },
          },
          select: { fieldKey: true, value: true },
        },
      },
    });
    if (latestSubmission && latestSubmission.answers.length > 0) {
      const values = new Map(
        latestSubmission.answers.map((answer) => [
          answer.fieldKey,
          displayDateValue(answer.value),
        ]),
      );
      latestMeasurements = {
        source: "submission",
        measuredAt: latestSubmission.submittedAt ?? latestSubmission.createdAt,
        weightKg: values.get("weight_kg") ?? null,
        heightCm: values.get("height_cm") ?? null,
        waistCm: values.get("waist_cm") ?? null,
      };
    }
  }

  return {
    id: patient.id,
    patientCode: patient.patientCode,
    fullName: patient.fullName,
    normalizedName: patient.normalizedName,
    idType: patient.idType,
    idNumber: patient.idNumber,
    dateOfBirth: patient.dateOfBirth,
    gender: patient.gender,
    phone: patient.phone,
    email: patient.email,
    addressLine1: patient.addressLine1,
    addressLine2: patient.addressLine2,
    city: patient.city,
    state: patient.state,
    postcode: patient.postcode,
    country: patient.country,
    preferredLanguage: patient.preferredLanguage,
    registrationStatus: patient.registrationStatus,
    registrationSource: patient.registrationSource,
    notes: patient.notes,
    createdAt: patient.createdAt,
    updatedAt: patient.updatedAt,
    archivedAt: patient.archivedAt,
    archivedReason: patient.archivedReason,
    archivedByName: patient.archivedBy?.fullName ?? null,
    duplicateOf: patient.duplicateOf,
    medicalHistory: patient.medicalHistories.map((record) => ({
      id: record.id,
      category: record.category,
      title: record.title,
      details: record.details,
      onsetDate: record.onsetDate,
      isCurrent: record.isCurrent,
      recordedAt: record.recordedAt,
      recordedByName: record.recordedBy.fullName,
    })),
    allergies: patient.allergies.map((record) => ({
      id: record.id,
      allergen: record.allergen,
      reaction: record.reaction,
      severity: record.severity,
      isActive: record.isActive,
      notedAt: record.notedAt,
      notes: record.notes,
    })),
    medications: patient.medications.map((record) => ({
      id: record.id,
      name: record.name,
      dosage: record.dosage,
      frequency: record.frequency,
      route: record.route,
      startedAt: record.startedAt,
      endedAt: record.endedAt,
      isCurrent: record.isCurrent,
      notes: record.notes,
    })),
    submissions: patient.formSubmissions.map((submission) => ({
      id: submission.id,
      status: submission.status,
      submittedAt: submission.submittedAt,
      createdAt: submission.createdAt,
      formName: submission.form.name,
      versionNo: submission.formVersion.versionNo,
    })),
    consultations: patient.consultations.map((consultation) => ({
      id: consultation.id,
      consultationDate: consultation.consultationDate,
      status: consultation.status,
      doctorName: consultation.doctor.fullName,
    })),
    latestMeasurements,
  };
}

// ---------------------------------------------------------------------------
// Activity history (append-only audit rows for this patient)
// ---------------------------------------------------------------------------

export interface PatientActivityRow {
  id: string;
  action: string;
  summary: string | null;
  changes: Prisma.JsonValue | null;
  actorName: string | null;
  createdAt: Date;
}

export async function listPatientActivity(
  ctx: TenantContext,
  patientId: string,
): Promise<PatientActivityRow[]> {
  requirePermission(ctx, Permission.PATIENT_READ);
  await findPatientInClinic(ctx, patientId);

  const rows = await prisma.auditLog.findMany({
    where: { clinicId: ctx.clinicId, patientId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      action: true,
      summary: true,
      changes: true,
      createdAt: true,
      actor: { select: { fullName: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    summary: row.summary,
    changes: row.changes,
    actorName: row.actor?.fullName ?? null,
    createdAt: row.createdAt,
  }));
}

// ---------------------------------------------------------------------------
// Manual patient creation (walk-ins)
// ---------------------------------------------------------------------------

/**
 * Synthetic field definitions for the staff create form. They deliberately use
 * the same frozen-version validator as public intake so a walk-in record obeys
 * identical type, length, option and date rules (including "no future DOB").
 */
const STAFF_CREATE_FIELDS: VersionFieldDefinition[] = [
  {
    id: "full_name",
    fieldKey: "full_name",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Full name",
    required: true,
    displayOrder: 10,
    validation: { minLength: 2, maxLength: 120 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "id_type",
    fieldKey: "id_type",
    fieldType: FormFieldType.DROPDOWN,
    label: "Identification type",
    required: true,
    displayOrder: 20,
    validation: null,
    options: [
      { value: "nric", label: "NRIC (MyKad or MyKid)" },
      { value: "passport", label: "Passport" },
      { value: "other", label: "Other identification" },
    ],
    sectionKey: "personal",
  },
  {
    id: "id_number",
    fieldKey: "id_number",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Identification number",
    required: true,
    displayOrder: 30,
    validation: { minLength: 5, maxLength: 40 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "date_of_birth",
    fieldKey: "date_of_birth",
    fieldType: FormFieldType.DATE,
    label: "Date of birth",
    required: true,
    displayOrder: 40,
    validation: { minDate: "1900-01-01", maxDate: "today" },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "gender",
    fieldKey: "gender",
    fieldType: FormFieldType.SINGLE_SELECT,
    label: "Gender",
    required: true,
    displayOrder: 50,
    validation: null,
    options: [
      { value: "male", label: "Male" },
      { value: "female", label: "Female" },
      { value: "other", label: "Other" },
      { value: "undisclosed", label: "Prefer not to say" },
    ],
    sectionKey: "personal",
  },
  {
    id: "phone",
    fieldKey: "phone",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Phone number",
    required: true,
    displayOrder: 60,
    validation: { format: "phone", minLength: 8, maxLength: 20 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "email",
    fieldKey: "email",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Email address",
    required: false,
    displayOrder: 70,
    validation: { format: "email", maxLength: 254 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "address_line1",
    fieldKey: "address_line1",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Address line 1",
    required: true,
    displayOrder: 80,
    validation: { maxLength: 160 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "address_line2",
    fieldKey: "address_line2",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Address line 2",
    required: false,
    displayOrder: 90,
    validation: { maxLength: 160 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "city",
    fieldKey: "city",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "City",
    required: true,
    displayOrder: 100,
    validation: { maxLength: 80 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "state",
    fieldKey: "state",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "State",
    required: true,
    displayOrder: 110,
    validation: { maxLength: 80 },
    options: null,
    sectionKey: "personal",
  },
  {
    id: "postcode",
    fieldKey: "postcode",
    fieldType: FormFieldType.SHORT_TEXT,
    label: "Postcode",
    required: false,
    displayOrder: 120,
    validation: { maxLength: 20 },
    options: null,
    sectionKey: "personal",
  },
];

interface ValidatedDemographics {
  fullName: string;
  normalizedName: string;
  idType: IdentificationType | null;
  idNumber: string | null;
  idNumberNormalized: string | null;
  dateOfBirth: Date | null;
  gender: Gender | null;
  phone: string | null;
  phoneNormalized: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
}

function demographicsFromValidated(
  values: Map<string, string | number | boolean | string[]>,
): ValidatedDemographics {
  const text = (key: string): string | null => {
    const value = values.get(key);
    return typeof value === "string" ? value.trim() : null;
  };
  const fullName = text("full_name")?.trim() ?? "";
  return {
    fullName,
    normalizedName: normalizeName(fullName),
    idType: mapIdType(text("id_type")),
    idNumber: text("id_number"),
    idNumberNormalized: normalizeIdNumber(text("id_number")),
    dateOfBirth: dateOnly(text("date_of_birth")),
    gender: mapGender(text("gender")),
    phone: text("phone"),
    phoneNormalized: normalizePhoneMY(text("phone")),
    email: text("email"),
    addressLine1: text("address_line1"),
    addressLine2: text("address_line2"),
    city: text("city"),
    state: text("state"),
    postcode: text("postcode"),
  };
}

function validateStaffPatientInput(
  input: CreatePatientInput,
): { ok: true; demographics: ValidatedDemographics } | {
  ok: false;
  fieldErrors: Record<string, string>;
  message: string;
} {
  const answers = [
    { fieldId: "full_name", value: input.fullName },
    { fieldId: "id_type", value: input.idType },
    { fieldId: "id_number", value: input.idNumber },
    { fieldId: "date_of_birth", value: input.dateOfBirth },
    { fieldId: "gender", value: input.gender },
    { fieldId: "phone", value: input.phone },
    { fieldId: "email", value: input.email ?? "" },
    { fieldId: "address_line1", value: input.addressLine1 },
    { fieldId: "address_line2", value: input.addressLine2 ?? "" },
    { fieldId: "city", value: input.city },
    { fieldId: "state", value: input.state },
    { fieldId: "postcode", value: input.postcode ?? "" },
  ];

  const validated = validateAnswersAgainstVersion(
    STAFF_CREATE_FIELDS,
    answers,
    new Date(),
  );
  if (!validated.ok) {
    const fieldErrors: Record<string, string> = {};
    for (const answer of answers) {
      const error = validated.fieldErrors[answer.fieldId];
      if (error) {
        fieldErrors[answer.fieldId] = error;
      }
    }
    return {
      ok: false,
      fieldErrors,
      message: "Check the highlighted fields and try again.",
    };
  }

  const values = new Map(
    validated.answers.map((answer) => [answer.field.fieldKey, answer.value]),
  );
  return { ok: true, demographics: demographicsFromValidated(values) };
}

async function allocatePatientCode(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<string> {
  const counter = await tx.clinic.update({
    where: { id: clinicId },
    data: { nextPatientNumber: { increment: 1 } },
    select: { nextPatientNumber: true, patientCodePrefix: true },
  });
  return `${counter.patientCodePrefix}-${String(counter.nextPatientNumber - 1).padStart(6, "0")}`;
}

async function assertIdNumberAvailable(
  ctx: TenantContext,
  idNumberNormalized: string | null,
  excludePatientId?: string,
): Promise<void> {
  if (!idNumberNormalized) {
    return;
  }
  const existing = await prisma.patient.findFirst({
    where: {
      clinicId: ctx.clinicId,
      idNumberNormalized,
      ...(excludePatientId ? { NOT: { id: excludePatientId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new PatientServiceError(
      "duplicate_id",
      "This identification number already belongs to another patient in this clinic.",
      { idNumber: "This identification number is already registered." },
    );
  }
}

export interface CreatedPatient {
  id: string;
  patientCode: string;
}

export async function createPatient(
  ctx: TenantContext,
  input: CreatePatientInput,
): Promise<CreatedPatient> {
  requirePermission(ctx, Permission.PATIENT_CREATE);

  const checked = validateStaffPatientInput(input);
  if (!checked.ok) {
    throw new PatientServiceError("validation", checked.message, checked.fieldErrors);
  }
  const demographics = checked.demographics;
  await assertIdNumberAvailable(ctx, demographics.idNumberNormalized);

  return prisma.$transaction(async (tx) => {
    const patientCode = await allocatePatientCode(tx, ctx.clinicId);
    const patient = await tx.patient.create({
      data: {
        clinicId: ctx.clinicId,
        patientCode,
        fullName: demographics.fullName,
        normalizedName: demographics.normalizedName,
        idType: demographics.idType,
        idNumber: demographics.idNumber,
        idNumberNormalized: demographics.idNumberNormalized,
        dateOfBirth: demographics.dateOfBirth,
        gender: demographics.gender,
        phone: demographics.phone,
        phoneNormalized: demographics.phoneNormalized,
        email: demographics.email,
        addressLine1: demographics.addressLine1,
        addressLine2: demographics.addressLine2,
        city: demographics.city,
        state: demographics.state,
        postcode: demographics.postcode,
        country: "MY",
        preferredLanguage: blankToNull(input.preferredLanguage),
        registrationStatus: RegistrationStatus.SUBMITTED,
        registrationSource: "staff_created",
        createdById: ctx.userId,
      },
      select: { id: true, patientCode: true },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.created",
        entityType: "patient",
        entityId: patient.id,
        patientId: patient.id,
        summary: "Patient record created by clinic staff",
        changes: {
          patientCode: patient.patientCode,
          source: "staff_created",
        },
        requestId: ctx.requestId,
      },
    });

    return { id: patient.id, patientCode: patient.patientCode };
  });
}

// ---------------------------------------------------------------------------
// Personal information edit
// ---------------------------------------------------------------------------

function sameDate(a: Date | null, b: Date | null): boolean {
  if (!a && !b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return a.getTime() === b.getTime();
}

export async function updatePatientPersonalInfo(
  ctx: TenantContext,
  patientId: string,
  input: PersonalInfoInput,
): Promise<void> {
  requirePermission(ctx, Permission.PATIENT_UPDATE);
  requireRoleIn(
    ctx,
    PERSONAL_EDITOR_ROLES,
    "Your role cannot edit patient personal information.",
  );

  const patient = await findPatientInClinic(ctx, patientId);
  const dateOfBirth = dateOnly(input.dateOfBirth);
  if (dateOfBirth && input.dateOfBirth && input.dateOfBirth > todayDateOnly()) {
    throw new PatientServiceError("validation", "Date of birth cannot be in the future.", {
      dateOfBirth: "Date of birth cannot be in the future.",
    });
  }

  const idNumber = blankToNull(input.idNumber);
  const idNumberNormalized = normalizeIdNumber(idNumber);
  if (idNumberNormalized !== patient.idNumberNormalized) {
    await assertIdNumberAvailable(ctx, idNumberNormalized, patientId);
  }

  const next = {
    fullName: input.fullName.trim(),
    normalizedName: normalizeName(input.fullName),
    idType: mapIdType(input.idType),
    idNumber,
    idNumberNormalized,
    dateOfBirth,
    gender: mapGender(input.gender),
    phone: blankToNull(input.phone),
    phoneNormalized: normalizePhoneMY(input.phone),
    email: blankToNull(input.email),
    addressLine1: blankToNull(input.addressLine1),
    addressLine2: blankToNull(input.addressLine2),
    city: blankToNull(input.city),
    state: blankToNull(input.state),
    postcode: blankToNull(input.postcode),
    preferredLanguage: blankToNull(input.preferredLanguage),
  };

  const changedFields: string[] = [];
  for (const [key, value] of Object.entries(next)) {
    if (key === "dateOfBirth") {
      if (!sameDate(patient.dateOfBirth, value as Date | null)) {
        changedFields.push(key);
      }
      continue;
    }
    const previous = (patient as unknown as Record<string, unknown>)[key];
    if (previous !== value) {
      changedFields.push(key);
    }
  }

  if (changedFields.length === 0) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.patient.update({
      where: { id: patient.id },
      data: next,
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.updated",
        entityType: "patient",
        entityId: patient.id,
        patientId: patient.id,
        summary: "Patient personal information updated",
        // Field names only: audit rows never store ID numbers, phones or
        // addresses (ARCHITECTURE §10 logging hygiene).
        changes: { changedFields },
        requestId: ctx.requestId,
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Medical history, allergies and medications
// ---------------------------------------------------------------------------

function requireMedicalWrite(ctx: TenantContext): void {
  requirePermission(ctx, Permission.MEDICAL_WRITE);
  requireRoleIn(
    ctx,
    MEDICAL_EDITOR_ROLES,
    "Your role cannot edit medical history.",
  );
}

export async function addMedicalHistory(
  ctx: TenantContext,
  patientId: string,
  input: MedicalHistoryInput,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);

  await prisma.$transaction(async (tx) => {
    const record = await tx.medicalHistory.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        category: input.category as MedicalHistoryCategory,
        title: input.title,
        details: blankToNull(input.details),
        onsetDate: dateOnly(input.onsetDate),
        isCurrent: input.isCurrent,
        source: "staff_entry",
        recordedById: ctx.userId,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.medical_history.created",
        entityType: "medical_history",
        entityId: record.id,
        patientId: patient.id,
        summary: "Medical history item added",
        changes: { category: input.category },
        requestId: ctx.requestId,
      },
    });
  });
}

export async function archiveMedicalHistory(
  ctx: TenantContext,
  patientId: string,
  recordId: string,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);
  const record = await prisma.medicalHistory.findFirst({
    where: { id: recordId, clinicId: ctx.clinicId, patientId: patient.id, deletedAt: null },
    select: { id: true },
  });
  if (!record) {
    throw new NotFoundError("Medical history item not found.");
  }

  await prisma.$transaction(async (tx) => {
    // Soft removal: retained history is never hard-deleted.
    await tx.medicalHistory.update({
      where: { id: record.id },
      data: { deletedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.medical_history.archived",
        entityType: "medical_history",
        entityId: record.id,
        patientId: patient.id,
        summary: "Medical history item removed from the active list",
        requestId: ctx.requestId,
      },
    });
  });
}

export async function addAllergy(
  ctx: TenantContext,
  patientId: string,
  input: AllergyInput,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);

  await prisma.$transaction(async (tx) => {
    const record = await tx.patientAllergy.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        allergen: input.allergen,
        reaction: blankToNull(input.reaction),
        severity: input.severity as AllergySeverity,
        isActive: input.isActive,
        notedAt: dateOnly(input.notedAt),
        notes: blankToNull(input.notes),
        recordedById: ctx.userId,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.allergy.created",
        entityType: "patient_allergy",
        entityId: record.id,
        patientId: patient.id,
        summary: "Allergy added",
        changes: { severity: input.severity },
        requestId: ctx.requestId,
      },
    });
  });
}

export async function archiveAllergy(
  ctx: TenantContext,
  patientId: string,
  recordId: string,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);
  const record = await prisma.patientAllergy.findFirst({
    where: { id: recordId, clinicId: ctx.clinicId, patientId: patient.id, deletedAt: null },
    select: { id: true },
  });
  if (!record) {
    throw new NotFoundError("Allergy not found.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.patientAllergy.update({
      where: { id: record.id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.allergy.archived",
        entityType: "patient_allergy",
        entityId: record.id,
        patientId: patient.id,
        summary: "Allergy removed from the active list",
        requestId: ctx.requestId,
      },
    });
  });
}

export async function addMedication(
  ctx: TenantContext,
  patientId: string,
  input: MedicationInput,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);

  await prisma.$transaction(async (tx) => {
    const record = await tx.patientMedication.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: patient.id,
        name: input.name,
        dosage: blankToNull(input.dosage),
        frequency: blankToNull(input.frequency),
        route: blankToNull(input.route),
        startedAt: dateOnly(input.startedAt),
        endedAt: dateOnly(input.endedAt),
        isCurrent: input.isCurrent,
        notes: blankToNull(input.notes),
        source: "staff_entry",
        recordedById: ctx.userId,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.medication.created",
        entityType: "patient_medication",
        entityId: record.id,
        patientId: patient.id,
        summary: "Medication added",
        requestId: ctx.requestId,
      },
    });
  });
}

export async function archiveMedication(
  ctx: TenantContext,
  patientId: string,
  recordId: string,
): Promise<void> {
  requireMedicalWrite(ctx);
  const patient = await findPatientInClinic(ctx, patientId);
  const record = await prisma.patientMedication.findFirst({
    where: { id: recordId, clinicId: ctx.clinicId, patientId: patient.id, deletedAt: null },
    select: { id: true },
  });
  if (!record) {
    throw new NotFoundError("Medication not found.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.patientMedication.update({
      where: { id: record.id },
      data: { deletedAt: new Date(), isCurrent: false },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.medication.archived",
        entityType: "patient_medication",
        entityId: record.id,
        patientId: patient.id,
        summary: "Medication removed from the active list",
        requestId: ctx.requestId,
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Soft archive
// ---------------------------------------------------------------------------

export async function archivePatient(
  ctx: TenantContext,
  patientId: string,
  reason: string,
): Promise<void> {
  requirePermission(ctx, Permission.PATIENT_DELETE);
  requireRoleIn(
    ctx,
    ARCHIVE_ROLES,
    "Only a clinic owner or administrator can archive a patient.",
  );

  const patient = await findPatientInClinic(ctx, patientId);
  if (patient.deletedAt) {
    throw new PatientServiceError("conflict", "This patient is already archived.");
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.patient.update({
      where: { id: patient.id },
      // Archive is a visibility change, never a hard delete. Clinical records
      // remain attached and the reason is retained with the patient row.
      data: {
        deletedAt: now,
        archivedAt: now,
        archivedById: ctx.userId,
        archivedReason: reason.trim(),
      },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "patient.archived",
        entityType: "patient",
        entityId: patient.id,
        patientId: patient.id,
        summary: "Patient record archived",
        changes: {
          patientCode: patient.patientCode,
          reason: reason.trim(),
        },
        requestId: ctx.requestId,
      },
    });
  });
}
