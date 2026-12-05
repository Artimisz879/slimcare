import prisma from "@/lib/database";
import {
  ConsentPurpose,
  FormSubmissionStatus,
  MeasurementSource,
} from "@/generated/prisma/enums";
import {
  checkPasswordPolicy,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import {
  checkLoginRateLimit,
  pruneLoginAttempts,
  recordLoginAttempt,
} from "@/lib/auth/rate-limit";
import { DEFAULT_LOGIN_RATE_LIMIT } from "@/lib/auth/rate-limit-policy";
import { createPatientSession } from "@/lib/auth/patient-session";
import { recordSecurityEvent } from "@/lib/auth/security-log";
import { writeAuditLog } from "@/lib/security/audit";
import { normalizePhoneMY } from "@/modules/intake/duplicate";
import { normaliseMeasurement } from "@/modules/progress/measurement";
import {
  classifyQuietStreak,
  clinicDateOnly,
  dayBoundsUtc,
  dayStartUtc,
  planDailyMerge,
  type QuietStreakStatus,
} from "./daily";
import {
  buildMotivation,
  type PortalMotivation,
} from "./motivation";
import type {
  PatientDailyUpdateInput,
  PatientLoginInput,
} from "./schemas";

/**
 * Patient portal use cases.
 *
 * Hard rule: every read/write below filters by BOTH `clinicId` and `patientId`
 * taken from the validated patient session context. The portal never accepts a
 * clinic or patient identifier from the browser.
 */

const GENERIC_LOGIN_MESSAGE = "Incorrect phone number or password.";
const RATE_LIMIT_MESSAGE =
  "Too many sign-in attempts. Please wait a few minutes and try again.";
const BCRYPT_DUMMY_HASH =
  "$2b$12$QsBbioTPYyTGE/ol7.SHuOjdpvzXIb3VWkNVlJ919P7/cjpfmT6IW";

export interface PortalContext {
  accountId: string;
  patientId: string;
  clinicId: string;
  clinicName: string;
  clinicSlug: string;
  clinicTimezone: string;
  patientName: string;
  patientCode: string;
  phone: string;
  /** Patient-owned journey goal. Null until set in the portal. */
  goalWeightKg?: number | null;
}

export interface PortalMeasurement {
  id: string;
  measuredAt: Date;
  weightKg: number | null;
  waistCm: number | null;
  bmi: number | null;
  systolic: number | null;
  diastolic: number | null;
  note: string | null;
  source: MeasurementSource;
  recordedByName: string;
}

export interface PortalDashboard {
  today: PortalMeasurement | null;
  lastMeasurement: PortalMeasurement | null;
  recent: PortalMeasurement[];
  quietStatus: QuietStreakStatus;
  /** Kept for older callers: same value as motivation.weekly.deltaKg. */
  weeklyChangeKg: number | null;
  motivation: PortalMotivation;
}

export interface PortalClinicInfo {
  clinicName: string;
  clinicSlug: string;
  timezone: string;
  doctorName: string | null;
  nextFollowUpAt: Date | null;
  nextFollowUpSource: "consultation" | "appointment" | null;
  /** Latest existing consultation follow-up text. No new messaging system. */
  doctorNote: {
    text: string;
    doctorName: string;
    consultationDate: Date;
  } | null;
}

export interface PortalIntakeAnswer {
  label: string;
  value: unknown;
  fieldType: string;
  options: unknown;
}

export interface PortalProfile {
  fullName: string;
  patientCode: string;
  phone: string | null;
  email: string | null;
  clinicName: string;
  goalWeightKg: number | null;
  intake: {
    formName: string;
    versionNo: number;
    submittedAt: Date | null;
    answers: PortalIntakeAnswer[];
  } | null;
}

export type PatientAccountCreateResult =
  | { ok: true; accountId: string; clinicSlug: string }
  | { ok: false; code: "validation" | "duplicate" | "not_eligible"; message: string };

export type PatientLoginResult =
  | {
      ok: true;
      token: string;
      expiresAt: Date;
      accountId: string;
      patientId: string;
      clinicId: string;
    }
  | {
      ok: false;
      code: "invalid_credentials" | "rate_limited" | "account_inactive";
      message: string;
    };

export function portalContextFromAuth(auth: {
  account: { id: string; patientId: string; phone: string };
  patient: { id: string; patientCode: string; fullName: string };
  clinic: { id: string; name: string; slug: string; timezone: string };
}): PortalContext {
  return {
    accountId: auth.account.id,
    patientId: auth.account.patientId,
    clinicId: auth.clinic.id,
    clinicName: auth.clinic.name,
    clinicSlug: auth.clinic.slug,
    clinicTimezone: auth.clinic.timezone,
    patientName: auth.patient.fullName,
    patientCode: auth.patient.patientCode,
    phone: auth.account.phone,
    goalWeightKg: decimalToNumber(
      (auth.account as { goalWeightKg?: unknown }).goalWeightKg,
    ),
  };
}

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapMeasurement(record: {
  id: string;
  measuredAt: Date;
  weightKg: unknown;
  waistCm: unknown;
  bmi: unknown;
  systolic: number | null;
  diastolic: number | null;
  notes: string | null;
  source: MeasurementSource;
  recordedBy: { fullName: string } | null;
}): PortalMeasurement {
  return {
    id: record.id,
    measuredAt: record.measuredAt,
    weightKg: decimalToNumber(record.weightKg),
    waistCm: decimalToNumber(record.waistCm),
    bmi: decimalToNumber(record.bmi),
    systolic: record.systolic,
    diastolic: record.diastolic,
    note: record.notes,
    source: record.source,
    recordedByName:
      record.source === MeasurementSource.PATIENT_SELF
        ? "You"
        : (record.recordedBy?.fullName ?? "Clinic staff"),
  };
}

// ---------------------------------------------------------------------------
// Account creation (public, after a submitted QR registration)
// ---------------------------------------------------------------------------

export async function createPatientAccount(input: {
  submissionId: string;
  phone: string;
  password: string;
  ipHash?: string | null;
  userAgentHash?: string | null;
  now?: Date;
}): Promise<PatientAccountCreateResult> {
  const now = input.now ?? new Date();
  const policy = checkPasswordPolicy(input.password);
  if (!policy.ok) {
    return {
      ok: false,
      code: "validation",
      message: policy.reason ?? "Password does not meet the requirements.",
    };
  }

  const phoneNormalized = normalizePhoneMY(input.phone);
  if (!phoneNormalized) {
    return {
      ok: false,
      code: "validation",
      message: "Enter the phone number you used during registration.",
    };
  }

  const submission = await prisma.formSubmission.findFirst({
    where: {
      id: input.submissionId,
      deletedAt: null,
      submittedAt: { not: null },
      status: { not: FormSubmissionStatus.DRAFT },
      patientId: { not: null },
    },
    select: {
      id: true,
      clinicId: true,
      patientId: true,
      patient: {
        select: {
          id: true,
          patientCode: true,
          fullName: true,
          phone: true,
          phoneNormalized: true,
          registrationStatus: true,
          archivedAt: true,
          deletedAt: true,
          email: true,
        },
      },
      clinic: { select: { id: true, name: true, slug: true, status: true, deletedAt: true } },
    },
  });

  if (
    !submission ||
    !submission.patientId ||
    !submission.patient ||
    submission.patient.deletedAt !== null ||
    submission.patient.archivedAt !== null ||
    submission.patient.registrationStatus === "DRAFT" ||
    submission.clinic.status !== "ACTIVE" ||
    submission.clinic.deletedAt !== null
  ) {
    return {
      ok: false,
      code: "not_eligible",
      message:
        "We could not create an account from that registration. Ask the clinic to check your record.",
    };
  }

  const patient = submission.patient;
  const clinicId = submission.clinicId;

  const patientPhone =
    patient.phoneNormalized ?? normalizePhoneMY(patient.phone);
  if (!patientPhone || patientPhone !== phoneNormalized) {
    return {
      ok: false,
      code: "not_eligible",
      message:
        "That phone number does not match the one used during registration.",
    };
  }

  const existing = await prisma.patientLoginAccount.findFirst({
    where: {
      OR: [
        { patientId: patient.id },
        { clinicId, phoneNormalized },
      ],
    },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      code: "duplicate",
      message:
        "An account already exists for this phone number. Sign in to your portal instead.",
    };
  }

  const passwordHash = await hashPassword(input.password);

  const account = await prisma.$transaction(async (tx) => {
    const created = await tx.patientLoginAccount.create({
      data: {
        clinicId,
        patientId: patient.id,
        phone: input.phone.trim(),
        phoneNormalized,
        email: patient.email,
        passwordHash,
        status: "ACTIVE",
        createdAt: now,
      },
      select: { id: true },
    });

    // Explicit consent to portal data processing, recorded alongside the
    // account. The intake privacy consent remains separately stored.
    await tx.patientConsent.create({
      data: {
        clinicId,
        patientId: patient.id,
        purpose: ConsentPurpose.DATA_PROCESSING,
        noticeVersion: "phase10-patient-portal",
        granted: true,
        grantedAt: now,
        source: "patient_portal",
        ipHash: input.ipHash ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId,
        actorPatientAccountId: created.id,
        action: "patient.account.created",
        entityType: "patient_login_account",
        entityId: created.id,
        patientId: patient.id,
        summary: "Patient portal account created",
        changes: { source: "qr_registration_confirmation" },
        ipHash: input.ipHash ?? null,
        userAgentHash: input.userAgentHash ?? null,
      },
    });

    return created;
  });

  await recordSecurityEvent({
    eventType: "OTHER",
    severity: "LOW",
    description: "Patient portal account created",
    clinicId,
    ipHash: input.ipHash,
    metadata: { patientAccountId: account.id },
  });

  return {
    ok: true,
    accountId: account.id,
    clinicSlug: submission.clinic.slug,
  };
}

/**
 * Provisioning helper for trusted server-side flows (demo seed, future staff
 * invitation). It applies the same identity rules as public account creation
 * but does not require a submission id.
 */
export async function provisionPatientAccount(input: {
  clinicId: string;
  patientId: string;
  phone: string;
  password: string;
  now?: Date;
}): Promise<PatientAccountCreateResult> {
  const now = input.now ?? new Date();
  const policy = checkPasswordPolicy(input.password);
  if (!policy.ok) {
    return {
      ok: false,
      code: "validation",
      message: policy.reason ?? "Password does not meet the requirements.",
    };
  }
  const phoneNormalized = normalizePhoneMY(input.phone);
  if (!phoneNormalized) {
    return {
      ok: false,
      code: "validation",
      message: "Enter a valid phone number.",
    };
  }

  const patient = await prisma.patient.findFirst({
    where: { id: input.patientId, clinicId: input.clinicId, deletedAt: null },
    select: {
      id: true,
      clinicId: true,
      phone: true,
      phoneNormalized: true,
      email: true,
      archivedAt: true,
      clinic: { select: { slug: true, status: true, deletedAt: true } },
    },
  });
  if (
    !patient ||
    patient.archivedAt !== null ||
    patient.clinic.status !== "ACTIVE" ||
    patient.clinic.deletedAt !== null
  ) {
    return {
      ok: false,
      code: "not_eligible",
      message: "This patient cannot receive a portal account.",
    };
  }

  const patientPhone =
    patient.phoneNormalized ?? normalizePhoneMY(patient.phone);
  if (!patientPhone || patientPhone !== phoneNormalized) {
    return {
      ok: false,
      code: "not_eligible",
      message: "The phone number does not match the patient record.",
    };
  }

  const existing = await prisma.patientLoginAccount.findFirst({
    where: {
      OR: [
        { patientId: patient.id },
        { clinicId: input.clinicId, phoneNormalized },
      ],
    },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      code: "duplicate",
      message: "An account already exists for this patient or phone number.",
    };
  }

  const passwordHash = await hashPassword(input.password);
  const account = await prisma.$transaction(async (tx) => {
    const created = await tx.patientLoginAccount.create({
      data: {
        clinicId: input.clinicId,
        patientId: patient.id,
        phone: input.phone.trim(),
        phoneNormalized,
        email: patient.email,
        passwordHash,
        status: "ACTIVE",
        createdAt: now,
      },
      select: { id: true },
    });
    await tx.patientConsent.create({
      data: {
        clinicId: input.clinicId,
        patientId: patient.id,
        purpose: ConsentPurpose.DATA_PROCESSING,
        noticeVersion: "phase10-patient-portal",
        granted: true,
        grantedAt: now,
        source: "patient_portal",
      },
    });
    await tx.auditLog.create({
      data: {
        clinicId: input.clinicId,
        actorPatientAccountId: created.id,
        action: "patient.account.provisioned",
        entityType: "patient_login_account",
        entityId: created.id,
        patientId: patient.id,
        summary: "Patient portal account provisioned",
        changes: { source: "trusted_server" },
      },
    });
    return created;
  });

  return {
    ok: true,
    accountId: account.id,
    clinicSlug: patient.clinic.slug,
  };
}

// ---------------------------------------------------------------------------
// Login, logout, password
// ---------------------------------------------------------------------------

export async function loginPatient(
  input: PatientLoginInput & {
    ipHash?: string | null;
    userAgentHash?: string | null;
    now?: Date;
  },
): Promise<PatientLoginResult> {
  const now = input.now ?? new Date();
  const phoneNormalized = normalizePhoneMY(input.phone);
  const identifier = `patient:${phoneNormalized ?? input.phone.trim().toLowerCase()}`;

  const rate = await checkLoginRateLimit(identifier, input.ipHash, now);
  if (rate.limited) {
    await recordLoginAttempt({
      email: identifier,
      ipHash: input.ipHash,
      succeeded: false,
      now,
    });
    await recordSecurityEvent({
      eventType: "RATE_LIMITED",
      severity: "HIGH",
      description: "Patient portal sign-in blocked by rate limit",
      ipHash: input.ipHash,
    });
    return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
  }

  const matches = phoneNormalized
    ? await prisma.patientLoginAccount.findMany({
        where: {
          phoneNormalized,
          patient: { deletedAt: null, archivedAt: null },
          clinic: { status: "ACTIVE", deletedAt: null },
        },
        include: {
          patient: { select: { id: true, clinicId: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 2,
      })
    : [];
  // Phone-only usernames must be unambiguous. If the same phone is registered
  // at two clinics, fail generically rather than guessing a clinic.
  const account = matches.length === 1 ? matches[0] : null;

  if (account?.lockedUntil && account.lockedUntil.getTime() > now.getTime()) {
    return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
  }

  // Constant-time shape: always run bcrypt, even for an unknown phone.
  const passwordValid = await verifyPassword(
    input.password,
    account?.passwordHash ?? BCRYPT_DUMMY_HASH,
  );

  if (!account || !passwordValid) {
    await recordLoginAttempt({
      email: identifier,
      ipHash: input.ipHash,
      succeeded: false,
      now,
    });
    if (account) {
      const updated = await prisma.patientLoginAccount.update({
        where: { id: account.id },
        data: { failedLoginCount: { increment: 1 } },
        select: { failedLoginCount: true },
      });
      if (
        updated.failedLoginCount >= DEFAULT_LOGIN_RATE_LIMIT.maxFailuresPerEmail
      ) {
        await prisma.patientLoginAccount.update({
          where: { id: account.id },
          data: {
            lockedUntil: new Date(
              now.getTime() +
                DEFAULT_LOGIN_RATE_LIMIT.windowMinutes * 60 * 1000,
            ),
          },
        });
      }
    }
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Failed patient portal sign-in",
      clinicId: account?.clinicId ?? null,
      ipHash: input.ipHash,
      metadata: { source: "patient_portal" },
    });
    return {
      ok: false,
      code: "invalid_credentials",
      message: GENERIC_LOGIN_MESSAGE,
    };
  }

  if (account.status !== "ACTIVE") {
    await recordLoginAttempt({
      email: identifier,
      ipHash: input.ipHash,
      succeeded: true,
      now,
    });
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Patient portal sign-in by inactive account",
      clinicId: account.clinicId,
      ipHash: input.ipHash,
      metadata: { source: "patient_portal" },
    });
    return {
      ok: false,
      code: "account_inactive",
      message: "This account is not active. Contact your clinic.",
    };
  }

  const session = await createPatientSession({
    accountId: account.id,
    ipHash: input.ipHash,
    userAgentHash: input.userAgentHash,
    now,
  });

  await prisma.patientLoginAccount.update({
    where: { id: account.id },
    data: { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null },
  });

  await recordLoginAttempt({
    email: identifier,
    ipHash: input.ipHash,
    succeeded: true,
    now,
  });
  await recordSecurityEvent({
    eventType: "LOGIN_SUCCESS",
    severity: "LOW",
    description: "Successful patient portal sign-in",
    clinicId: account.clinicId,
    ipHash: input.ipHash,
    metadata: { source: "patient_portal" },
  });
  await writeAuditLog({
    clinicId: account.clinicId,
    actorPatientAccountId: account.id,
    action: "patient.account.login",
    entityType: "patient_login_account",
    entityId: account.id,
    patientId: account.patientId,
    summary: "Patient portal sign-in",
    ipHash: input.ipHash ?? null,
    userAgentHash: input.userAgentHash ?? null,
  });

  void pruneLoginAttempts(now).catch(() => undefined);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    accountId: account.id,
    patientId: account.patientId,
    clinicId: account.clinicId,
  };
}

export async function changePatientPassword(
  ctx: PortalContext,
  input: {
    currentPassword: string;
    newPassword: string;
    sessionId: string;
    now?: Date;
  },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const now = input.now ?? new Date();
  const policy = checkPasswordPolicy(input.newPassword);
  if (!policy.ok) {
    return {
      ok: false,
      message: policy.reason ?? "Password does not meet the requirements.",
    };
  }

  const account = await prisma.patientLoginAccount.findFirst({
    where: { id: ctx.accountId, patientId: ctx.patientId, clinicId: ctx.clinicId },
    select: { id: true, passwordHash: true },
  });
  if (!account) {
    return { ok: false, message: "Account not found." };
  }

  const valid = await verifyPassword(input.currentPassword, account.passwordHash);
  if (!valid) {
    return { ok: false, message: "Current password is incorrect." };
  }

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.patientLoginAccount.update({
      where: { id: account.id },
      data: {
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await tx.patientSession.updateMany({
      where: {
        accountId: account.id,
        revokedAt: null,
        id: { not: input.sessionId },
      },
      data: { revokedAt: now, revokedReason: "patient_password_changed" },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorPatientAccountId: account.id,
        action: "patient.account.password_changed",
        entityType: "patient_login_account",
        entityId: account.id,
        patientId: ctx.patientId,
        summary: "Patient changed portal password; other sessions revoked",
      },
    });
  });

  return { ok: true };
}

/**
 * Set or clear the patient-owned goal weight. This is a personal tracking
 * preference, not a clinical prescription, and is scoped by the session
 * account/patient/clinic triple.
 */
export async function setPatientGoal(
  ctx: PortalContext,
  goalWeightKg: number | null,
  options: { ipHash?: string | null; userAgentHash?: string | null } = {},
): Promise<{ ok: true; goalWeightKg: number | null } | { ok: false; message: string }> {
  if (
    goalWeightKg !== null &&
    (!Number.isFinite(goalWeightKg) || goalWeightKg <= 0 || goalWeightKg > 400)
  ) {
    return { ok: false, message: "Enter a goal weight between 1 and 400 kg." };
  }
  const value = goalWeightKg === null ? null : Math.round(goalWeightKg * 100) / 100;

  const account = await prisma.patientLoginAccount.findFirst({
    where: {
      id: ctx.accountId,
      patientId: ctx.patientId,
      clinicId: ctx.clinicId,
    },
    select: { id: true },
  });
  if (!account) {
    return { ok: false, message: "Account not found." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.patientLoginAccount.update({
      where: { id: account.id },
      data: { goalWeightKg: value },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorPatientAccountId: account.id,
        action: "patient.account.goal_changed",
        entityType: "patient_login_account",
        entityId: account.id,
        patientId: ctx.patientId,
        summary: "Patient updated their personal goal weight",
        // Record the action and field name, not the value itself.
        changes: { field: "goal_weight_kg", state: value === null ? "cleared" : "set" },
        ipHash: options.ipHash ?? null,
        userAgentHash: options.userAgentHash ?? null,
      },
    });
  });

  return { ok: true, goalWeightKg: value };
}

// ---------------------------------------------------------------------------
// Daily self-service update
// ---------------------------------------------------------------------------

export async function recordPatientDailyUpdate(
  ctx: PortalContext,
  input: PatientDailyUpdateInput,
  options: { now?: Date; ipHash?: string | null; userAgentHash?: string | null } = {},
): Promise<{ id: string; created: boolean }> {
  const now = options.now ?? new Date();
  const dateOnly = clinicDateOnly(now, ctx.clinicTimezone);
  const dayStart = dayStartUtc(dateOnly);
  const bounds = dayBoundsUtc(dateOnly);

  const normalised = normaliseMeasurement({
    measuredAt: dateOnly,
    weight: input.weight,
    weightUnit: "kg",
    waistCm: input.waistCm,
    systolic: input.systolic,
    diastolic: input.diastolic,
    note: input.note,
  });
  if (!normalised.ok || !normalised.value) {
    throw new Error(
      Object.values(normalised.fieldErrors)[0] ??
        "Check your measurements and try again.",
    );
  }
  const value = normalised.value;

  const existing = await prisma.progressRecord.findFirst({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      source: MeasurementSource.PATIENT_SELF,
      deletedAt: null,
      measuredAt: { gte: bounds.start, lt: bounds.end },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, measuredAt: true },
  });
  const plan = planDailyMerge(existing, dayStart);
  const recordedFields = [
    value.weightKg !== null ? "weight" : null,
    value.waistCm !== null ? "waist" : null,
    value.systolic !== null ? "blood_pressure" : null,
    value.note !== null ? "note" : null,
  ].filter((field): field is string => field !== null);

  const write = async (): Promise<{ id: string; created: boolean }> => {
    if (plan.action === "update" && plan.rowId) {
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.progressRecord.update({
          where: { id: plan.rowId! },
          data: {
            measuredAt: dayStart,
            weightKg: value.weightKg,
            waistCm: value.waistCm,
            systolic: value.systolic,
            diastolic: value.diastolic,
            bmi: value.bmi,
            notes: value.note,
            source: MeasurementSource.PATIENT_SELF,
            recordedByPatientAccountId: ctx.accountId,
          },
          select: { id: true },
        });
        await tx.auditLog.create({
          data: {
            clinicId: ctx.clinicId,
            actorPatientAccountId: ctx.accountId,
            action: "progress.patient_update.updated",
            entityType: "progress_record",
            entityId: row.id,
            patientId: ctx.patientId,
            summary: "Patient daily update refreshed for the same day",
            changes: { recordedFields, source: MeasurementSource.PATIENT_SELF },
            ipHash: options.ipHash ?? null,
            userAgentHash: options.userAgentHash ?? null,
          },
        });
        return row;
      });
      return { id: updated.id, created: false };
    }

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.progressRecord.create({
        data: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          recordedById: null,
          recordedByPatientAccountId: ctx.accountId,
          measuredAt: dayStart,
          weightKg: value.weightKg,
          waistCm: value.waistCm,
          systolic: value.systolic,
          diastolic: value.diastolic,
          bmi: value.bmi,
          notes: value.note,
          source: MeasurementSource.PATIENT_SELF,
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorPatientAccountId: ctx.accountId,
          action: "progress.patient_update.created",
          entityType: "progress_record",
          entityId: row.id,
          patientId: ctx.patientId,
          summary: "Patient daily update submitted",
          changes: { recordedFields, source: MeasurementSource.PATIENT_SELF },
          ipHash: options.ipHash ?? null,
          userAgentHash: options.userAgentHash ?? null,
        },
      });
      return row;
    });
    return { id: created.id, created: true };
  };

  try {
    return await write();
  } catch (error) {
    // A concurrent double-tap can lose the create race. The unique daily index
    // rejects the second insert; reload and update it instead of surfacing an
    // error or creating a duplicate row.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      const raced = await prisma.progressRecord.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          source: MeasurementSource.PATIENT_SELF,
          deletedAt: null,
          measuredAt: { gte: bounds.start, lt: bounds.end },
        },
        select: { id: true, measuredAt: true },
      });
      const retryPlan = planDailyMerge(raced, dayStart);
      return writeWithPlan(retryPlan, ctx, value, recordedFields, options);
    }
    throw error;
  }
}

async function writeWithPlan(
  plan: { action: "create" | "update"; rowId: string | null },
  ctx: PortalContext,
  value: {
    weightKg: number | null;
    waistCm: number | null;
    systolic: number | null;
    diastolic: number | null;
    bmi: number | null;
    note: string | null;
  },
  recordedFields: string[],
  options: { now?: Date; ipHash?: string | null; userAgentHash?: string | null },
): Promise<{ id: string; created: boolean }> {
  const dayStart = dayStartUtc(clinicDateOnly(options.now ?? new Date(), ctx.clinicTimezone));
  if (plan.action === "update" && plan.rowId) {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.progressRecord.update({
        where: { id: plan.rowId! },
        data: {
          measuredAt: dayStart,
          weightKg: value.weightKg,
          waistCm: value.waistCm,
          systolic: value.systolic,
          diastolic: value.diastolic,
          bmi: value.bmi,
          notes: value.note,
          source: MeasurementSource.PATIENT_SELF,
          recordedByPatientAccountId: ctx.accountId,
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorPatientAccountId: ctx.accountId,
          action: "progress.patient_update.updated",
          entityType: "progress_record",
          entityId: row.id,
          patientId: ctx.patientId,
          summary: "Patient daily update refreshed for the same day",
          changes: { recordedFields, source: MeasurementSource.PATIENT_SELF },
          ipHash: options.ipHash ?? null,
          userAgentHash: options.userAgentHash ?? null,
        },
      });
      return row;
    });
    return { id: updated.id, created: false };
  }
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.progressRecord.create({
      data: {
        clinicId: ctx.clinicId,
        patientId: ctx.patientId,
        recordedById: null,
        recordedByPatientAccountId: ctx.accountId,
        measuredAt: dayStart,
        weightKg: value.weightKg,
        waistCm: value.waistCm,
        systolic: value.systolic,
        diastolic: value.diastolic,
        bmi: value.bmi,
        notes: value.note,
        source: MeasurementSource.PATIENT_SELF,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorPatientAccountId: ctx.accountId,
        action: "progress.patient_update.created",
        entityType: "progress_record",
        entityId: row.id,
        patientId: ctx.patientId,
        summary: "Patient daily update submitted",
        changes: { recordedFields, source: MeasurementSource.PATIENT_SELF },
        ipHash: options.ipHash ?? null,
        userAgentHash: options.userAgentHash ?? null,
      },
    });
    return row;
  });
  return { id: created.id, created: true };
}

// ---------------------------------------------------------------------------
// Portal reads (always scoped by session clinic + patient)
// ---------------------------------------------------------------------------

export async function getPortalMeasurements(
  ctx: PortalContext,
): Promise<PortalMeasurement[]> {
  const rows = await prisma.progressRecord.findMany({
    where: {
      clinicId: ctx.clinicId,
      patientId: ctx.patientId,
      deletedAt: null,
    },
    orderBy: [{ measuredAt: "asc" }, { createdAt: "asc" }],
    include: { recordedBy: { select: { fullName: true } } },
  });
  return rows.map(mapMeasurement);
}

/**
 * Dashboard summary. Accepts an already-loaded measurement list so the portal
 * page can fetch progress exactly once per request and derive every card from
 * that single result (no duplicate server-side query for the same rows).
 */
export async function getPortalDashboard(
  ctx: PortalContext,
  now: Date = new Date(),
  alreadyLoaded?: PortalMeasurement[],
): Promise<PortalDashboard> {
  const dateOnly = clinicDateOnly(now, ctx.clinicTimezone);
  const bounds = dayBoundsUtc(dateOnly);

  // Ascending by measuredAt then createdAt, matching getPortalMeasurements.
  const ascending = alreadyLoaded ?? (await getPortalMeasurements(ctx));
  const measurements = ascending.slice(Math.max(0, ascending.length - 30)).reverse();
  const lastMeasurement = ascending[ascending.length - 1] ?? null;

  const todayRows = ascending.filter(
    (row) =>
      row.measuredAt.getTime() >= bounds.start.getTime() &&
      row.measuredAt.getTime() < bounds.end.getTime(),
  );
  const todayRow = todayRows[todayRows.length - 1] ?? null;
  const lastDate = lastMeasurement
    ? clinicDateOnly(lastMeasurement.measuredAt, ctx.clinicTimezone)
    : null;
  const daysSince = lastDate
    ? Math.max(
        0,
        Math.round(
          (dayStartUtc(dateOnly).getTime() - dayStartUtc(lastDate).getTime()) /
            (24 * 60 * 60 * 1000),
        ),
      )
    : null;

  const motivation = buildMotivation(
    ascending.map((row) => ({
      dateOnly: clinicDateOnly(row.measuredAt, ctx.clinicTimezone),
      weightKg: row.weightKg,
    })),
    {
      todayDateOnly: dateOnly,
      goalWeightKg: ctx.goalWeightKg ?? null,
    },
  );

  return {
    today: todayRow,
    lastMeasurement,
    recent: measurements,
    quietStatus: classifyQuietStreak(daysSince),
    weeklyChangeKg: motivation.weekly.deltaKg,
    motivation,
  };
}

export async function getPortalClinicInfo(
  ctx: PortalContext,
  now: Date = new Date(),
): Promise<PortalClinicInfo> {
  const [
    consultation,
    appointment,
    primaryDoctor,
    doctorMembership,
    latestNote,
  ] = await Promise.all([
      prisma.consultation.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          deletedAt: null,
          followUpAt: { gte: now },
          status: { in: ["FINALISED", "AMENDED"] },
        },
        orderBy: { followUpAt: "asc" },
        select: { followUpAt: true, doctor: { select: { fullName: true } } },
      }),
      prisma.appointment.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          deletedAt: null,
          scheduledStart: { gte: now },
          status: { in: ["SCHEDULED", "CONFIRMED"] },
        },
        orderBy: { scheduledStart: "asc" },
        select: { scheduledStart: true, doctor: { select: { fullName: true } } },
      }),
      prisma.patientAssignment.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          isActive: true,
          deletedAt: null,
          assignmentType: "PRIMARY_DOCTOR",
        },
        orderBy: { assignedAt: "desc" },
        select: { user: { select: { fullName: true } } },
      }),
      prisma.clinicMembership.findFirst({
        where: {
          clinicId: ctx.clinicId,
          status: "ACTIVE",
          deletedAt: null,
          // Roles no longer encode "doctor"; the job title is the label.
          jobTitle: { contains: "doctor", mode: "insensitive" },
        },
        orderBy: { createdAt: "asc" },
        select: { user: { select: { fullName: true } } },
      }),
      prisma.consultation.findFirst({
        where: {
          clinicId: ctx.clinicId,
          patientId: ctx.patientId,
          deletedAt: null,
          status: { in: ["FINALISED", "AMENDED"] },
          followUpRecommendation: { not: null },
        },
        orderBy: { consultationDate: "desc" },
        select: {
          followUpRecommendation: true,
          consultationDate: true,
          doctor: { select: { fullName: true } },
        },
      }),
    ]);

  const nextFollowUpAt = consultation?.followUpAt ?? appointment?.scheduledStart ?? null;
  const nextFollowUpSource = consultation
    ? ("consultation" as const)
    : appointment
      ? ("appointment" as const)
      : null;
  const doctorName =
    primaryDoctor?.user.fullName ??
    consultation?.doctor?.fullName ??
    appointment?.doctor?.fullName ??
    doctorMembership?.user.fullName ??
    null;

  const noteText = latestNote?.followUpRecommendation?.trim();
  return {
    clinicName: ctx.clinicName,
    clinicSlug: ctx.clinicSlug,
    timezone: ctx.clinicTimezone,
    doctorName,
    nextFollowUpAt,
    nextFollowUpSource,
    doctorNote:
      latestNote && noteText
        ? {
            text: noteText,
            doctorName: latestNote.doctor.fullName,
            consultationDate: latestNote.consultationDate,
          }
        : null,
  };
}

export async function getPortalProfile(
  ctx: PortalContext,
): Promise<PortalProfile> {
  const [patient, submission] = await Promise.all([
    prisma.patient.findFirst({
      where: { id: ctx.patientId, clinicId: ctx.clinicId, deletedAt: null },
      select: { fullName: true, patientCode: true, phone: true, email: true },
    }),
    prisma.formSubmission.findFirst({
      where: {
        clinicId: ctx.clinicId,
        patientId: ctx.patientId,
        deletedAt: null,
        status: { not: FormSubmissionStatus.DRAFT },
      },
      orderBy: { submittedAt: "desc" },
      select: {
        submittedAt: true,
        form: { select: { name: true } },
        formVersion: { select: { versionNo: true } },
        answers: {
          select: {
            value: true,
            field: {
              select: {
                label: true,
                fieldType: true,
                options: true,
                displayOrder: true,
                sectionKey: true,
              },
            },
          },
        },
      },
    }),
  ]);

  if (!patient) {
    throw new Error("Patient record not found.");
  }

  const answers = (submission?.answers ?? [])
    .slice()
    .sort((a, b) => a.field.displayOrder - b.field.displayOrder)
    .filter((answer) => answer.field.sectionKey !== "consent")
    .map((answer) => ({
      label: answer.field.label,
      value: answer.value,
      fieldType: answer.field.fieldType,
      options: answer.field.options,
    }));

  return {
    fullName: patient.fullName,
    patientCode: patient.patientCode,
    phone: patient.phone,
    email: patient.email,
    clinicName: ctx.clinicName,
    goalWeightKg: ctx.goalWeightKg ?? null,
    intake: submission
      ? {
          formName: submission.form.name,
          versionNo: submission.formVersion.versionNo,
          submittedAt: submission.submittedAt,
          answers,
        }
      : null,
  };
}

/** Exposed for the doctor hub; same classification used by the portal. */
export { classifyQuietStreak };
