import prisma from "@/lib/database";
import { Prisma } from "@/generated/prisma/client";
import {
  ConsentPurpose,
  FormFieldType,
  FormSubmissionStatus,
  FormVersionStatus,
  Gender,
  IdentificationType,
  IntakeFormStatus,
  Permission,
  RegistrationStatus,
  SubmissionSource,
} from "@/generated/prisma/enums";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { requirePermission, type TenantContext } from "@/lib/auth/guards";
import { hashToken } from "@/lib/auth/token";
import { validateRegistrationToken } from "@/modules/clinics/service";
import {
  DUPLICATE_MATCH_LABELS,
  normalizeIdNumber,
  normalizeName,
  normalizePhoneMY,
  pickDuplicateMatch,
  type DuplicateMatch,
  type DuplicateMatchType,
} from "./duplicate";
import {
  parseFormSettings,
  type ConsentNotice,
  type SectionDefinition,
} from "./default-form";
import {
  validateAnswersAgainstVersion,
  type AnswerValue,
  type SubmissionAnswerInput,
  type ValidatedAnswer,
  type VersionFieldDefinition,
} from "./validation";

/**
 * Patient intake submission and staff review services.
 *
 * Public submissions are token-scoped; the clinic, form and version all come
 * from the locked token row and the clinic's published form, never from the
 * request body. Duplicate matches are flagged for staff and are never merged
 * automatically (ARCHITECTURE §7.4–§7.5).
 */

export type IntakeSubmissionErrorCode =
  | "invalid_token"
  | "expired_token"
  | "revoked_token"
  | "exhausted_token"
  | "clinic_unavailable"
  | "form_unavailable"
  | "validation";

export class IntakeSubmissionError extends Error {
  readonly code: IntakeSubmissionErrorCode;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: IntakeSubmissionErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "IntakeSubmissionError";
    this.code = code;
    this.fieldErrors = fieldErrors ?? {};
  }
}

export interface SubmitRegistrationMeta {
  ipHash?: string;
  userAgentHash?: string;
}

export interface SubmitRegistrationResult {
  submissionId: string;
  clinicName: string;
  clinicSlug: string;
  patientCode: string | null;
  duplicateReviewRequired: boolean;
  duplicateMatchType: DuplicateMatchType | null;
}

export interface PublicFormField {
  id: string;
  fieldKey: string;
  fieldType: FormFieldType;
  label: string;
  description: string | null;
  placeholder: string | null;
  required: boolean;
  displayOrder: number;
  validation: unknown;
  options: unknown;
  sectionKey: string | null;
}

export interface PublicIntakeForm {
  formId: string;
  formVersionId: string;
  versionNo: number;
  name: string;
  title: string;
  description: string | null;
  sections: SectionDefinition[];
  consent: ConsentNotice;
  fields: PublicFormField[];
}

export type PublicIntakeFormResult =
  | {
      ok: true;
      tokenId: string;
      clinic: { id: string; name: string; timezone: string };
      form: PublicIntakeForm;
    }
  | {
      ok: false;
      reason:
        | "invalid"
        | "expired"
        | "revoked"
        | "exhausted"
        | "clinic_unavailable"
        | "no_published_form"
        | "form_disabled";
    };

interface LockedTokenRow {
  id: string;
  clinic_id: string;
  purpose: string;
  expires_at: Date;
  revoked_at: Date | null;
  used_count: number;
  max_uses: number;
}

interface PublishedFormRow {
  formId: string;
  formVersionId: string;
  versionNo: number;
  name: string;
  title: string;
  description: string | null;
  settings: unknown;
  fields: Array<{
    id: string;
    fieldKey: string;
    fieldType: FormFieldType;
    label: string;
    description: string | null;
    placeholder: string | null;
    required: boolean;
    displayOrder: number;
    validation: unknown;
    options: unknown;
    sectionKey: string | null;
  }>;
}

function toVersionFields(form: PublishedFormRow): VersionFieldDefinition[] {
  return form.fields.map((field) => ({
    id: field.id,
    fieldKey: field.fieldKey,
    fieldType: field.fieldType,
    label: field.label,
    required: field.required,
    displayOrder: field.displayOrder,
    validation: field.validation,
    options: field.options,
    sectionKey: field.sectionKey,
  }));
}

type RegistrationFormResolution =
  | { kind: "published"; form: PublishedFormRow }
  | { kind: "disabled"; form: { id: string; name: string } }
  | { kind: "missing" };

/**
 * Resolves the form used by public registration.
 *
 * Resolution rule (documented, because the original schema had no explicit
 * clinic → form link): use `clinics.default_intake_form_id`. Only when that
 * pointer is empty (a legacy clinic) fall back to the oldest template form with
 * a published version, then the oldest form with any published version. Once a
 * clinic default is set it is authoritative: disabling that form closes
 * registration instead of silently switching to another form.
 */
async function resolveRegistrationForm(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<RegistrationFormResolution> {
  const clinic = await tx.clinic.findUnique({
    where: { id: clinicId },
    select: { defaultIntakeFormId: true },
  });

  const include = {
    publishedVersion: {
      include: { fields: { orderBy: { displayOrder: "asc" as const } } },
    },
  };

  let form = null;
  if (clinic?.defaultIntakeFormId) {
    form = await tx.intakeForm.findFirst({
      where: {
        id: clinic.defaultIntakeFormId,
        clinicId,
        deletedAt: null,
      },
      include,
    });
    if (!form) {
      return { kind: "missing" };
    }
    if (form.status !== IntakeFormStatus.PUBLISHED) {
      return { kind: "disabled", form: { id: form.id, name: form.name } };
    }
  } else {
    form = await tx.intakeForm.findFirst({
      where: {
        clinicId,
        deletedAt: null,
        isTemplate: true,
        publishedVersionId: { not: null },
      },
      orderBy: { createdAt: "asc" },
      include,
    });
    if (!form) {
      form = await tx.intakeForm.findFirst({
        where: {
          clinicId,
          deletedAt: null,
          publishedVersionId: { not: null },
        },
        orderBy: { createdAt: "asc" },
        include,
      });
    }
    if (!form) {
      return { kind: "missing" };
    }
    if (form.status !== IntakeFormStatus.PUBLISHED) {
      return { kind: "disabled", form: { id: form.id, name: form.name } };
    }
  }

  if (
    !form.publishedVersion ||
    form.publishedVersion.status !== FormVersionStatus.PUBLISHED
  ) {
    return { kind: "disabled", form: { id: form.id, name: form.name } };
  }

  return {
    kind: "published",
    form: {
      formId: form.id,
      formVersionId: form.publishedVersion.id,
      versionNo: form.publishedVersion.versionNo,
      name: form.name,
      title: form.publishedVersion.title,
      description: form.publishedVersion.description,
      settings: form.publishedVersion.settings,
      fields: form.publishedVersion.fields.map((field) => ({
        id: field.id,
        fieldKey: field.fieldKey,
        fieldType: field.fieldType,
        label: field.label,
        description: field.description,
        placeholder: field.placeholder,
        required: field.required,
        displayOrder: field.displayOrder,
        validation: field.validation,
        options: field.options,
        sectionKey: field.sectionKey,
      })),
    },
  };
}

async function loadPublishedForm(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<PublishedFormRow> {
  const resolved = await resolveRegistrationForm(tx, clinicId);
  if (resolved.kind !== "published") {
    throw new IntakeSubmissionError(
      "form_unavailable",
      "This clinic is not accepting registrations right now.",
    );
  }
  return resolved.form;
}

function buildSections(
  parsedSections: readonly SectionDefinition[],
  fields: readonly PublicFormField[],
): SectionDefinition[] {
  if (parsedSections.length > 0) {
    return [...parsedSections];
  }
  const seen = new Map<string, SectionDefinition>();
  for (const field of fields) {
    const key = field.sectionKey ?? "other";
    if (!seen.has(key)) {
      const title = key
        .split(/[_-]/g)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
      seen.set(key, { key, title });
    }
  }
  return [...seen.values()];
}

export function consentFromSettings(settings: unknown): ConsentNotice | null {
  return parseFormSettings(settings).consent;
}

/**
 * Public form loader for `/register/[token]`. Uses the clinics module's token
 * validator (hash, purpose, expiry, revocation, usage limit and clinic status)
 * then returns the published version and its frozen fields.
 */
export async function getPublicIntakeForm(
  rawToken: string,
): Promise<PublicIntakeFormResult> {
  const validation = await validateRegistrationToken(rawToken);
  if (!validation.ok) {
    return {
      ok: false,
      reason:
        validation.reason === "invalid"
          ? "invalid"
          : validation.reason === "expired"
            ? "expired"
            : validation.reason === "revoked"
              ? "revoked"
              : validation.reason === "exhausted"
                ? "exhausted"
                : "clinic_unavailable",
    };
  }

  const resolved = await prisma.$transaction((tx) =>
    resolveRegistrationForm(tx, validation.clinic.id),
  );
  if (resolved.kind === "disabled") {
    return { ok: false, reason: "form_disabled" };
  }
  if (resolved.kind === "missing") {
    return { ok: false, reason: "no_published_form" };
  }

  const form = resolved.form;
  const consent = consentFromSettings(form.settings);
  if (!consent) {
    return { ok: false, reason: "no_published_form" };
  }
  const settings = parseFormSettings(form.settings);
  const fields: PublicFormField[] = form.fields.map((field) => ({ ...field }));
  return {
    ok: true,
    tokenId: validation.tokenId,
    clinic: {
      id: validation.clinic.id,
      name: validation.clinic.name,
      timezone: validation.clinic.timezone,
    },
    form: {
      formId: form.formId,
      formVersionId: form.formVersionId,
      versionNo: form.versionNo,
      name: form.name,
      title: form.title,
      description: form.description,
      sections: buildSections(settings.sections, fields),
      consent,
      fields,
    },
  };
}

// ---------------------------------------------------------------------------
// Answer extraction helpers
// ---------------------------------------------------------------------------

function mapIdType(value: string | null): IdentificationType | null {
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

function mapGender(value: string | null): Gender | null {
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

function asText(value: AnswerValue | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function asDate(value: AnswerValue | undefined): Date | null {
  if (typeof value !== "string") {
    return null;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function valuesByKey(answers: readonly ValidatedAnswer[]): Map<string, AnswerValue> {
  return new Map(answers.map((answer) => [answer.field.fieldKey, answer.value]));
}

function answersByKeyFromRows(
  rows: ReadonlyArray<{ fieldKey: string; value: Prisma.JsonValue }>,
): Map<string, AnswerValue> {
  const map = new Map<string, AnswerValue>();
  for (const row of rows) {
    const value = row.value;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      (Array.isArray(value) && value.every((item) => typeof item === "string"))
    ) {
      map.set(row.fieldKey, value as AnswerValue);
    }
  }
  return map;
}

export interface PatientDemographics {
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

export function demographicsFromAnswers(values: Map<string, AnswerValue>): PatientDemographics {
  const fullName = asText(values.get("full_name"))?.trim() ?? "";
  return {
    fullName,
    normalizedName: normalizeName(fullName),
    idType: mapIdType(asText(values.get("id_type"))),
    idNumber: asText(values.get("id_number"))?.trim() ?? null,
    idNumberNormalized: normalizeIdNumber(asText(values.get("id_number"))),
    dateOfBirth: asDate(values.get("date_of_birth")),
    gender: mapGender(asText(values.get("gender"))),
    phone: asText(values.get("phone"))?.trim() ?? null,
    phoneNormalized: normalizePhoneMY(asText(values.get("phone"))),
    email: asText(values.get("email"))?.trim() ?? null,
    addressLine1: asText(values.get("address_line1"))?.trim() ?? null,
    addressLine2: asText(values.get("address_line2"))?.trim() ?? null,
    city: asText(values.get("city"))?.trim() ?? null,
    state: asText(values.get("state"))?.trim() ?? null,
    postcode: asText(values.get("postcode"))?.trim() ?? null,
  };
}

export async function allocatePatientCode(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<string> {
  // Postgres holds the row lock until commit, so concurrent submissions
  // serialise on the clinic counter instead of colliding on patient_code.
  const counter = await tx.clinic.update({
    where: { id: clinicId },
    data: { nextPatientNumber: { increment: 1 } },
    select: { nextPatientNumber: true, patientCodePrefix: true },
  });
  return `${counter.patientCodePrefix}-${String(counter.nextPatientNumber - 1).padStart(6, "0")}`;
}

export async function createPatientFromDemographics(
  tx: Prisma.TransactionClient,
  input: {
    clinicId: string;
    demographics: PatientDemographics;
    duplicateOfPatientId?: string | null;
  },
): Promise<{ id: string; patientCode: string }> {
  const { demographics } = input;
  if (!demographics.fullName) {
    throw new IntakeSubmissionError(
      "validation",
      "This form is missing the patient name required for registration.",
    );
  }

  const patientCode = await allocatePatientCode(tx, input.clinicId);
  const patient = await tx.patient.create({
    data: {
      clinicId: input.clinicId,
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
      registrationStatus: RegistrationStatus.SUBMITTED,
      registrationSource: "patient_link",
      duplicateOfPatientId: input.duplicateOfPatientId ?? null,
    },
    select: { id: true, patientCode: true },
  });
  return patient;
}

export async function grantPrivacyConsent(
  tx: Prisma.TransactionClient,
  input: {
    clinicId: string;
    patientId: string;
    noticeVersion: string;
    ipHash?: string | null;
  },
): Promise<void> {
  const existing = await tx.patientConsent.findFirst({
    where: {
      clinicId: input.clinicId,
      patientId: input.patientId,
      purpose: ConsentPurpose.PRIVACY_NOTICE,
      noticeVersion: input.noticeVersion,
      withdrawnAt: null,
    },
    select: { id: true },
  });
  if (existing) {
    return;
  }
  await tx.patientConsent.create({
    data: {
      clinicId: input.clinicId,
      patientId: input.patientId,
      purpose: ConsentPurpose.PRIVACY_NOTICE,
      noticeVersion: input.noticeVersion,
      granted: true,
      grantedAt: new Date(),
      source: "patient_link",
      ipHash: input.ipHash ?? null,
    },
  });
}

async function findDuplicateMatch(
  tx: Prisma.TransactionClient,
  clinicId: string,
  demographics: PatientDemographics,
  idNumberNormalizedFromAnswers: string | null,
): Promise<DuplicateMatch | null> {
  const conditions: Prisma.PatientWhereInput[] = [];
  if (idNumberNormalizedFromAnswers) {
    conditions.push({ idNumberNormalized: idNumberNormalizedFromAnswers });
  }
  if (demographics.phoneNormalized) {
    conditions.push({ phoneNormalized: demographics.phoneNormalized });
  }
  if (demographics.normalizedName && demographics.dateOfBirth) {
    conditions.push({
      normalizedName: demographics.normalizedName,
      dateOfBirth: demographics.dateOfBirth,
    });
  }
  if (conditions.length === 0) {
    return null;
  }

  const candidates = await tx.patient.findMany({
    where: {
      clinicId,
      deletedAt: null,
      OR: conditions,
    },
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      idNumberNormalized: true,
      phoneNormalized: true,
      normalizedName: true,
      dateOfBirth: true,
    },
    take: 20,
  });

  return pickDuplicateMatch(
    {
      idNumberNormalized: idNumberNormalizedFromAnswers,
      phoneNormalized: demographics.phoneNormalized,
      normalizedName: demographics.normalizedName,
      dateOfBirth: demographics.dateOfBirth,
    },
    candidates,
  );
}

// ---------------------------------------------------------------------------
// Submission pipeline (one transaction)
// ---------------------------------------------------------------------------

export async function submitRegistration(
  rawToken: string,
  answers: readonly SubmissionAnswerInput[],
  meta: SubmitRegistrationMeta = {},
): Promise<SubmitRegistrationResult> {
  const now = new Date();
  const tokenHash = hashToken(rawToken);

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT id, clinic_id, purpose::text AS purpose, expires_at, revoked_at,
               used_count, max_uses
        FROM registration_tokens
        WHERE token_hash = ${tokenHash}
        FOR UPDATE
      `;
      const token = rows[0];
      if (!token || token.purpose !== "patient_registration") {
        throw new IntakeSubmissionError("invalid_token", "This registration link is not valid.");
      }
      if (token.revoked_at) {
        throw new IntakeSubmissionError("revoked_token", "This registration link was revoked.");
      }
      if (token.expires_at.getTime() <= now.getTime()) {
        throw new IntakeSubmissionError("expired_token", "This registration link has expired.");
      }
      if (token.used_count >= token.max_uses) {
        throw new IntakeSubmissionError(
          "exhausted_token",
          "This registration link is no longer available.",
        );
      }

      const clinic = await tx.clinic.findFirst({
        where: { id: token.clinic_id, deletedAt: null, status: "ACTIVE" },
        select: { id: true, name: true, slug: true },
      });
      if (!clinic) {
        throw new IntakeSubmissionError(
          "clinic_unavailable",
          "This clinic is not accepting registrations.",
        );
      }

      const form = await loadPublishedForm(tx, clinic.id);
      const versionFields = toVersionFields(form);
      const validated = validateAnswersAgainstVersion(versionFields, answers, now);
      if (!validated.ok) {
        throw new IntakeSubmissionError(
          "validation",
          validated.formError,
          validated.fieldErrors,
        );
      }

      const consent = consentFromSettings(form.settings);
      if (!consent) {
        throw new IntakeSubmissionError(
          "form_unavailable",
          "This form is not available for submission.",
        );
      }

      const values = valuesByKey(validated.answers);
      const demographics = demographicsFromAnswers(values);
      if (!demographics.fullName) {
        throw new IntakeSubmissionError(
          "validation",
          "Full name is required to register.",
          {},
        );
      }

      const duplicate = await findDuplicateMatch(
        tx,
        clinic.id,
        demographics,
        demographics.idNumberNormalized,
      );

      let patientId: string;
      let createdPatientCode: string | null = null;
      if (duplicate) {
        // Never create a second patient or overwrite the candidate. The
        // submission is linked to the candidate so staff can decide.
        patientId = duplicate.candidate.id;
      } else {
        const patient = await createPatientFromDemographics(tx, {
          clinicId: clinic.id,
          demographics,
        });
        patientId = patient.id;
        createdPatientCode = patient.patientCode;
      }

      const consentSnapshot = {
        noticeVersion: consent.noticeVersion,
        title: consent.title,
        purpose: consent.purpose,
        text: consent.text,
        clinicName: clinic.name,
        accepted: true,
        acceptedAt: now.toISOString(),
      };

      const submission = await tx.formSubmission.create({
        data: {
          clinicId: clinic.id,
          patientId,
          formId: form.formId,
          formVersionId: form.formVersionId,
          status: FormSubmissionStatus.DRAFT,
          source: SubmissionSource.PATIENT_LINK,
          registrationTokenId: token.id,
          consentSnapshot: consentSnapshot as Prisma.InputJsonValue,
          duplicateReviewRequired: Boolean(duplicate),
          duplicateMatchType: duplicate?.matchType ?? null,
          duplicateCandidatePatientId: duplicate?.candidate.id ?? null,
        },
        select: { id: true },
      });

      await tx.formAnswer.createMany({
        data: validated.answers.map((answer) => ({
          clinicId: clinic.id,
          submissionId: submission.id,
          fieldId: answer.field.id,
          fieldKey: answer.field.fieldKey,
          value: answer.value as Prisma.InputJsonValue,
        })),
      });

      const submitted = await tx.formSubmission.update({
        where: { id: submission.id },
        data: { status: FormSubmissionStatus.SUBMITTED, submittedAt: now },
        select: { id: true },
      });

      if (!duplicate) {
        await grantPrivacyConsent(tx, {
          clinicId: clinic.id,
          patientId,
          noticeVersion: consent.noticeVersion,
          ipHash: meta.ipHash,
        });
      }

      await tx.registrationToken.update({
        where: { id: token.id },
        data: { usedCount: { increment: 1 }, lastUsedAt: now },
      });

      await tx.auditLog.create({
        data: {
          clinicId: clinic.id,
          action: "intake.submission.draft_created",
          entityType: "form_submission",
          entityId: submitted.id,
          patientId,
          summary: "Patient intake draft created from a registration link",
          changes: {
            formId: form.formId,
            formVersionId: form.formVersionId,
            answerCount: validated.answers.length,
          },
          ipHash: meta.ipHash ?? null,
          userAgentHash: meta.userAgentHash ?? null,
        },
      });
      await tx.auditLog.create({
        data: {
          clinicId: clinic.id,
          action: "intake.submission.submitted",
          entityType: "form_submission",
          entityId: submitted.id,
          patientId,
          summary: duplicate
            ? "Patient intake submitted and flagged for duplicate review"
            : "Patient intake submitted",
          changes: {
            formId: form.formId,
            formVersionId: form.formVersionId,
            versionNo: form.versionNo,
            answerCount: validated.answers.length,
            duplicateMatchType: duplicate?.matchType ?? null,
            duplicateReviewRequired: Boolean(duplicate),
          },
          ipHash: meta.ipHash ?? null,
          userAgentHash: meta.userAgentHash ?? null,
        },
      });

      return {
        submissionId: submitted.id,
        clinicName: clinic.name,
        clinicSlug: clinic.slug,
        patientCode: createdPatientCode,
        duplicateReviewRequired: Boolean(duplicate),
        duplicateMatchType: duplicate?.matchType ?? null,
      } satisfies SubmitRegistrationResult;
    },
    { timeout: 20_000 },
  );
}

// ---------------------------------------------------------------------------
// Staff intake form overview
// ---------------------------------------------------------------------------

export interface IntakeFormOverviewRow {
  id: string;
  name: string;
  status: string;
  isTemplate: boolean;
  isDefault: boolean;
  updatedAt: Date;
  submissionCount: number;
  publishedVersion: {
    id: string;
    versionNo: number;
    status: string;
    title: string;
    fieldCount: number;
    sectionCount: number;
    consentVersion: string | null;
    publishedAt: Date | null;
    checksum: string | null;
  } | null;
  draftVersion: {
    id: string;
    versionNo: number;
    fieldCount: number;
    updatedAt: Date;
  } | null;
}

export async function listIntakeForms(
  ctx: TenantContext,
): Promise<IntakeFormOverviewRow[]> {
  requirePermission(ctx, Permission.INTAKE_READ);

  const [clinic, forms] = await Promise.all([
    prisma.clinic.findUnique({
      where: { id: ctx.clinicId },
      select: { defaultIntakeFormId: true },
    }),
    prisma.intakeForm.findMany({
      where: { clinicId: ctx.clinicId, deletedAt: null },
      orderBy: [{ isTemplate: "desc" }, { createdAt: "asc" }],
      include: {
        publishedVersion: {
          include: { _count: { select: { fields: true } } },
        },
        draftVersion: {
          include: { _count: { select: { fields: true } } },
        },
        _count: { select: { submissions: true } },
      },
    }),
  ]);

  return forms.map((form) => {
    const settings = form.publishedVersion
      ? parseFormSettings(form.publishedVersion.settings)
      : null;
    return {
      id: form.id,
      name: form.name,
      status: form.status,
      isTemplate: form.isTemplate,
      isDefault: clinic?.defaultIntakeFormId === form.id,
      updatedAt: form.updatedAt,
      submissionCount: form._count.submissions,
      publishedVersion: form.publishedVersion
        ? {
            id: form.publishedVersion.id,
            versionNo: form.publishedVersion.versionNo,
            status: form.publishedVersion.status,
            title: form.publishedVersion.title,
            fieldCount: form.publishedVersion._count.fields,
            sectionCount: settings?.sections.length ?? 0,
            consentVersion: settings?.consent?.noticeVersion ?? null,
            publishedAt: form.publishedVersion.publishedAt,
            checksum: form.publishedVersion.checksum,
          }
        : null,
      draftVersion: form.draftVersion
        ? {
            id: form.draftVersion.id,
            versionNo: form.draftVersion.versionNo,
            fieldCount: form.draftVersion._count.fields,
            updatedAt: form.draftVersion.updatedAt,
          }
        : null,
    };
  });
}

export interface RegistrationFormSummary {
  kind: "published" | "disabled" | "missing";
  formId: string | null;
  name: string | null;
  versionNo: number | null;
}

/** Staff-facing description of the form public registration will use. */
export async function getRegistrationFormSummary(
  ctx: TenantContext,
): Promise<RegistrationFormSummary> {
  requirePermission(ctx, Permission.INTAKE_READ);
  const resolved = await prisma.$transaction((tx) =>
    resolveRegistrationForm(tx, ctx.clinicId),
  );
  if (resolved.kind === "published") {
    return {
      kind: "published",
      formId: resolved.form.formId,
      name: resolved.form.name,
      versionNo: resolved.form.versionNo,
    };
  }
  if (resolved.kind === "disabled") {
    return {
      kind: "disabled",
      formId: resolved.form.id,
      name: resolved.form.name,
      versionNo: null,
    };
  }
  return { kind: "missing", formId: null, name: null, versionNo: null };
}

// ---------------------------------------------------------------------------
// Staff submission queue and review
// ---------------------------------------------------------------------------

export interface SubmissionSummary {
  id: string;
  status: FormSubmissionStatus;
  submittedAt: Date | null;
  createdAt: Date;
  duplicateReviewRequired: boolean;
  duplicateMatchType: DuplicateMatchType | null;
  duplicateMatchLabel: string | null;
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string | null;
  } | null;
  duplicateCandidate: {
    id: string;
    patientCode: string;
    fullName: string;
  } | null;
  formName: string;
  versionNo: number;
}

export async function listSubmissions(
  ctx: TenantContext,
): Promise<SubmissionSummary[]> {
  requirePermission(ctx, Permission.INTAKE_SUBMISSION_READ);

  const rows = await prisma.formSubmission.findMany({
    where: { clinicId: ctx.clinicId, deletedAt: null },
    orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      patient: {
        select: { id: true, patientCode: true, fullName: true, phone: true },
      },
      duplicateCandidate: {
        select: { id: true, patientCode: true, fullName: true },
      },
      form: { select: { name: true } },
      formVersion: { select: { versionNo: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    submittedAt: row.submittedAt,
    createdAt: row.createdAt,
    duplicateReviewRequired: row.duplicateReviewRequired,
    duplicateMatchType: (row.duplicateMatchType as DuplicateMatchType | null) ?? null,
    duplicateMatchLabel: row.duplicateMatchType
      ? DUPLICATE_MATCH_LABELS[row.duplicateMatchType as DuplicateMatchType] ?? row.duplicateMatchType
      : null,
    patient: row.patient
      ? {
          id: row.patient.id,
          patientCode: row.patient.patientCode,
          fullName: row.patient.fullName,
          phone: row.patient.phone,
        }
      : null,
    duplicateCandidate: row.duplicateCandidate
      ? {
          id: row.duplicateCandidate.id,
          patientCode: row.duplicateCandidate.patientCode,
          fullName: row.duplicateCandidate.fullName,
        }
      : null,
    formName: row.form.name,
    versionNo: row.formVersion.versionNo,
  }));
}

export interface SubmissionAnswerView {
  fieldId: string;
  fieldKey: string;
  label: string;
  fieldType: FormFieldType;
  displayValue: string;
  isSensitive: boolean;
}

export interface SubmissionSectionView {
  key: string;
  title: string;
  description: string | null;
  answers: SubmissionAnswerView[];
}

export interface SubmissionDetail {
  id: string;
  status: FormSubmissionStatus;
  submittedAt: Date | null;
  createdAt: Date;
  reviewedAt: Date | null;
  duplicateReviewRequired: boolean;
  duplicateMatchType: DuplicateMatchType | null;
  duplicateMatchLabel: string | null;
  consentSnapshot: Record<string, unknown> | null;
  patient: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string | null;
    dateOfBirth: Date | null;
  } | null;
  duplicateCandidate: {
    id: string;
    patientCode: string;
    fullName: string;
    phone: string | null;
  } | null;
  form: { id: string; name: string };
  formVersion: { id: string; versionNo: number; title: string; checksum: string | null };
  sections: SubmissionSectionView[];
}

function displayValueFor(
  fieldType: FormFieldType,
  value: unknown,
  rawOptions: unknown,
): string {
  const options = Array.isArray(rawOptions)
    ? rawOptions.flatMap((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return [];
        }
        const record = item as Record<string, unknown>;
        return typeof record.value === "string" && typeof record.label === "string"
          ? [{ value: record.value, label: record.label }]
          : [];
      })
    : [];

  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    if (fieldType === FormFieldType.YES_NO) {
      return value ? "Yes" : "No";
    }
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "—";
    }
    return value
      .map((item) => {
        const option = options.find((candidate) => candidate.value === item);
        return option?.label ?? String(item);
      })
      .join(", ");
  }
  if (fieldType === FormFieldType.SINGLE_SELECT || fieldType === FormFieldType.DROPDOWN) {
    const option = options.find((candidate) => candidate.value === value);
    return option?.label ?? String(value);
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

const SECTION_FALLBACK: Record<string, string> = {
  personal: "About you",
  measurements: "Measurements",
  medical: "Medical information",
  additional: "Your goals",
  consent: "Privacy and consent",
};

export async function getSubmissionDetail(
  ctx: TenantContext,
  submissionId: string,
): Promise<SubmissionDetail> {
  requirePermission(ctx, Permission.INTAKE_SUBMISSION_READ);

  const submission = await prisma.formSubmission.findFirst({
    where: { id: submissionId, clinicId: ctx.clinicId, deletedAt: null },
    include: {
      patient: {
        select: {
          id: true,
          patientCode: true,
          fullName: true,
          phone: true,
          dateOfBirth: true,
        },
      },
      duplicateCandidate: {
        select: { id: true, patientCode: true, fullName: true, phone: true },
      },
      form: { select: { id: true, name: true } },
      formVersion: {
        include: { fields: { orderBy: { displayOrder: "asc" } } },
      },
      answers: true,
    },
  });

  if (!submission) {
    throw new NotFoundError("Submission not found.");
  }

  const settings = parseFormSettings(submission.formVersion.settings);
  const answerByFieldId = new Map(
    submission.answers.map((answer) => [answer.fieldId, answer.value]),
  );

  const sections: SubmissionSectionView[] = [];
  const sectionMap = new Map<string, SubmissionSectionView>();

  const settingsSections: SectionDefinition[] =
    settings.sections.length > 0
      ? settings.sections
      : [...new Set(
          submission.formVersion.fields.map((field) => field.sectionKey ?? "other"),
        )].map((key) => ({
          key,
          title: SECTION_FALLBACK[key] ?? key,
        }));

  for (const section of settingsSections) {
    const view: SubmissionSectionView = {
      key: section.key,
      title: section.title,
      description: section.description ?? null,
      answers: [],
    };
    sectionMap.set(section.key, view);
    sections.push(view);
  }

  for (const field of submission.formVersion.fields) {
    if (!answerByFieldId.has(field.id)) {
      continue;
    }
    const key = field.sectionKey ?? "other";
    let section = sectionMap.get(key);
    if (!section) {
      section = {
        key,
        title: SECTION_FALLBACK[key] ?? key,
        description: null,
        answers: [],
      };
      sectionMap.set(key, section);
      sections.push(section);
    }
    section.answers.push({
      fieldId: field.id,
      fieldKey: field.fieldKey,
      label: field.label,
      fieldType: field.fieldType,
      displayValue: displayValueFor(
        field.fieldType,
        answerByFieldId.get(field.id),
        field.options,
      ),
      isSensitive: field.isSensitive,
    });
  }

  const consent =
    submission.consentSnapshot &&
    typeof submission.consentSnapshot === "object" &&
    !Array.isArray(submission.consentSnapshot)
      ? (submission.consentSnapshot as Record<string, unknown>)
      : null;

  return {
    id: submission.id,
    status: submission.status,
    submittedAt: submission.submittedAt,
    createdAt: submission.createdAt,
    reviewedAt: submission.reviewedAt,
    duplicateReviewRequired: submission.duplicateReviewRequired,
    duplicateMatchType: (submission.duplicateMatchType as DuplicateMatchType | null) ?? null,
    duplicateMatchLabel: submission.duplicateMatchType
      ? DUPLICATE_MATCH_LABELS[submission.duplicateMatchType as DuplicateMatchType] ??
        submission.duplicateMatchType
      : null,
    consentSnapshot: consent,
    patient: submission.patient
      ? {
          id: submission.patient.id,
          patientCode: submission.patient.patientCode,
          fullName: submission.patient.fullName,
          phone: submission.patient.phone,
          dateOfBirth: submission.patient.dateOfBirth,
        }
      : null,
    duplicateCandidate: submission.duplicateCandidate
      ? {
          id: submission.duplicateCandidate.id,
          patientCode: submission.duplicateCandidate.patientCode,
          fullName: submission.duplicateCandidate.fullName,
          phone: submission.duplicateCandidate.phone,
        }
      : null,
    form: { id: submission.form.id, name: submission.form.name },
    formVersion: {
      id: submission.formVersion.id,
      versionNo: submission.formVersion.versionNo,
      title: submission.formVersion.title,
      checksum: submission.formVersion.checksum,
    },
    sections: sections.filter((section) => section.answers.length > 0 || section.key === "consent"),
  };
}

const REVIEW_STATUSES: readonly FormSubmissionStatus[] = [
  FormSubmissionStatus.UNDER_REVIEW,
  FormSubmissionStatus.REVIEWED,
  FormSubmissionStatus.REQUIRES_INFO,
];

export async function setSubmissionReviewStatus(
  ctx: TenantContext,
  input: { submissionId: string; status: FormSubmissionStatus },
): Promise<void> {
  requirePermission(ctx, Permission.INTAKE_SUBMISSION_REVIEW);
  if (!REVIEW_STATUSES.includes(input.status)) {
    throw new ForbiddenError("That review status cannot be set from here.");
  }

  const submission = await prisma.formSubmission.findFirst({
    where: { id: input.submissionId, clinicId: ctx.clinicId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!submission) {
    throw new NotFoundError("Submission not found.");
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.formSubmission.update({
      where: { id: submission.id },
      data: {
        status: input.status,
        reviewedById: ctx.userId,
        reviewedAt: input.status === FormSubmissionStatus.REVIEWED ? now : null,
      },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.submission.status_changed",
        entityType: "form_submission",
        entityId: submission.id,
        summary: `Submission status changed from ${submission.status} to ${input.status}`,
        changes: { from: submission.status, to: input.status },
        requestId: ctx.requestId,
      },
    });
  });
}

export type DuplicateDecision = "link_existing" | "create_new";

export async function resolveDuplicate(
  ctx: TenantContext,
  input: { submissionId: string; decision: DuplicateDecision },
): Promise<void> {
  requirePermission(ctx, Permission.INTAKE_SUBMISSION_REVIEW);

  await prisma.$transaction(async (tx) => {
    const submission = await tx.formSubmission.findFirst({
      where: { id: input.submissionId, clinicId: ctx.clinicId, deletedAt: null },
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true } },
        duplicateCandidate: { select: { id: true, patientCode: true, fullName: true } },
        formVersion: {
          include: { fields: { orderBy: { displayOrder: "asc" } } },
        },
        answers: true,
      },
    });
    if (!submission) {
      throw new NotFoundError("Submission not found.");
    }
    if (
      !submission.duplicateReviewRequired ||
      !submission.duplicateCandidatePatientId
    ) {
      throw new ForbiddenError("This submission is not flagged for duplicate review.");
    }

    const candidateId =
      submission.duplicateCandidatePatientId ?? submission.duplicateCandidate?.id ?? null;
    if (!candidateId) {
      throw new NotFoundError("Duplicate candidate not found.");
    }

    const snapshot =
      submission.consentSnapshot &&
      typeof submission.consentSnapshot === "object" &&
      !Array.isArray(submission.consentSnapshot)
        ? (submission.consentSnapshot as Record<string, unknown>)
        : null;
    const noticeVersion =
      typeof snapshot?.noticeVersion === "string" ? snapshot.noticeVersion : "unknown";

    if (input.decision === "link_existing") {
      await tx.formSubmission.update({
        where: { id: submission.id },
        data: { duplicateReviewRequired: false },
      });
      await grantPrivacyConsent(tx, {
        clinicId: ctx.clinicId,
        patientId: candidateId,
        noticeVersion,
      });
      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorUserId: ctx.userId,
          action: "intake.submission.duplicate_linked",
          entityType: "form_submission",
          entityId: submission.id,
          patientId: candidateId,
          summary: "Staff linked the submission to the existing patient",
          changes: {
            duplicateMatchType: submission.duplicateMatchType,
            candidatePatientId: candidateId,
          },
          requestId: ctx.requestId,
        },
      });
      return;
    }

    if (submission.duplicateMatchType === "id_exact") {
      throw new ForbiddenError(
        "This identification number already belongs to an existing patient. Link the submission to that patient instead.",
      );
    }

    const values = answersByKeyFromRows(submission.answers);
    const demographics = demographicsFromAnswers(values);
    const patient = await createPatientFromDemographics(tx, {
      clinicId: ctx.clinicId,
      demographics,
      duplicateOfPatientId: candidateId,
    });

    await grantPrivacyConsent(tx, {
      clinicId: ctx.clinicId,
      patientId: patient.id,
      noticeVersion,
    });

    await tx.formSubmission.update({
      where: { id: submission.id },
      data: {
        patientId: patient.id,
        duplicateReviewRequired: false,
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.submission.duplicate_new_patient",
        entityType: "form_submission",
        entityId: submission.id,
        patientId: patient.id,
        summary: "Staff kept the submission as a new patient record",
        changes: {
          duplicateMatchType: submission.duplicateMatchType,
          candidatePatientId: candidateId,
          newPatientId: patient.id,
          newPatientCode: patient.patientCode,
        },
        requestId: ctx.requestId,
      },
    });
  }, { timeout: 20_000 });
}
