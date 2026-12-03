import prisma from "@/lib/database";
import { getPatientSessionTtlHours } from "./config";
import { getSessionInvalidReason, sessionExpiryFrom } from "./session-policy";
import { generateToken, hashToken } from "./token";

/**
 * Patient portal session handling.
 *
 * Design decision (Phase 10): patient sessions live in `patient_sessions` and
 * use the `slimcare_patient_session` cookie, not `user_sessions`. Reusing the
 * staff table with a discriminator would make it too easy for a future guard to
 * forget the discriminator and treat a patient as staff. Two separate types of
 * token cannot cross the boundary by construction.
 */

export interface PatientAccountIdentity {
  id: string;
  clinicId: string;
  patientId: string;
  phone: string;
  status: string;
  /** Prisma Decimal in practice; converted at the portal boundary. */
  goalWeightKg: unknown;
}

export interface PatientAuthContext {
  session: {
    id: string;
    accountId: string;
    expiresAt: Date;
    lastSeenAt: Date | null;
    createdAt: Date;
  };
  account: PatientAccountIdentity;
  patient: {
    id: string;
    clinicId: string;
    patientCode: string;
    fullName: string;
    phone: string | null;
    email: string | null;
    registrationStatus: string;
    archivedAt: Date | null;
    deletedAt: Date | null;
  };
  clinic: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    status: string;
  };
}

export interface CreatePatientSessionInput {
  accountId: string;
  ipHash?: string | null;
  userAgentHash?: string | null;
  ttlHours?: number;
  now?: Date;
}

export interface CreatedPatientSession {
  token: string;
  expiresAt: Date;
  sessionId: string;
}

const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

export async function createPatientSession(
  input: CreatePatientSessionInput,
): Promise<CreatedPatientSession> {
  const now = input.now ?? new Date();
  const ttlHours = input.ttlHours ?? getPatientSessionTtlHours();
  const expiresAt = sessionExpiryFrom(now, ttlHours);
  const token = generateToken();

  const record = await prisma.patientSession.create({
    data: {
      accountId: input.accountId,
      tokenHash: hashToken(token),
      ipHash: input.ipHash ?? null,
      userAgentHash: input.userAgentHash ?? null,
      expiresAt,
      createdAt: now,
    },
    select: { id: true },
  });

  return { token, expiresAt, sessionId: record.id };
}

export async function findValidPatientSession(
  rawToken: string | null | undefined,
  now: Date = new Date(),
): Promise<PatientAuthContext | null> {
  if (!rawToken) {
    return null;
  }

  const record = await prisma.patientSession.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      account: {
        include: {
          patient: {
            select: {
              id: true,
              clinicId: true,
              patientCode: true,
              fullName: true,
              phone: true,
              email: true,
              registrationStatus: true,
              archivedAt: true,
              deletedAt: true,
            },
          },
          clinic: {
            select: {
              id: true,
              name: true,
              slug: true,
              timezone: true,
              status: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!record) {
    return null;
  }

  const invalidReason = getSessionInvalidReason(
    {
      expiresAt: record.expiresAt,
      revokedAt: record.revokedAt,
      userStatus: record.account.status,
      userDeletedAt: record.account.patient.deletedAt,
    },
    now,
  );

  if (
    invalidReason ||
    record.account.patient.archivedAt !== null ||
    record.account.clinic.status !== "ACTIVE" ||
    record.account.clinic.deletedAt !== null
  ) {
    return null;
  }

  if (
    !record.lastSeenAt ||
    now.getTime() - record.lastSeenAt.getTime() >= LAST_SEEN_WRITE_INTERVAL_MS
  ) {
    void prisma.patientSession
      .update({ where: { id: record.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);
  }

  return {
    session: {
      id: record.id,
      accountId: record.accountId,
      expiresAt: record.expiresAt,
      lastSeenAt: record.lastSeenAt,
      createdAt: record.createdAt,
    },
    account: {
      id: record.account.id,
      clinicId: record.account.clinicId,
      patientId: record.account.patientId,
      phone: record.account.phone,
      status: record.account.status,
      goalWeightKg: record.account.goalWeightKg,
    },
    patient: record.account.patient,
    clinic: {
      id: record.account.clinic.id,
      name: record.account.clinic.name,
      slug: record.account.clinic.slug,
      timezone: record.account.clinic.timezone,
      status: record.account.clinic.status,
    },
  };
}

export async function revokePatientSessionByToken(
  rawToken: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.patientSession.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: now, revokedReason: reason },
  });
}

export async function revokeAllPatientSessions(
  accountId: string,
  reason: string,
  options: { now?: Date; exceptSessionId?: string } = {},
): Promise<number> {
  const result = await prisma.patientSession.updateMany({
    where: {
      accountId,
      revokedAt: null,
      ...(options.exceptSessionId
        ? { id: { not: options.exceptSessionId } }
        : {}),
    },
    data: { revokedAt: options.now ?? new Date(), revokedReason: reason },
  });
  return result.count;
}
