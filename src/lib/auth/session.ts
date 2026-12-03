import prisma from "@/lib/database";
import { getSessionTtlHours } from "./config";
import { getSessionInvalidReason } from "./session-policy";
import { generateToken, hashToken } from "./token";
import { sessionExpiryFrom } from "./session-policy";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  status: string;
  mfaEnabled: boolean;
}

export interface AuthSession {
  id: string;
  userId: string;
  clinicId: string | null;
  expiresAt: Date;
  mfaVerifiedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
}

export interface AuthContext {
  session: AuthSession;
  user: AuthUser;
}

export interface CreateSessionInput {
  userId: string;
  clinicId?: string | null;
  ipHash?: string | null;
  userAgentHash?: string | null;
  mfaVerifiedAt?: Date | null;
  ttlHours?: number;
  now?: Date;
}

export interface CreatedSession {
  /** Raw token. Returned exactly once and never persisted in plaintext. */
  token: string;
  expiresAt: Date;
  session: AuthSession;
}

const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

function toAuthSession(record: {
  id: string;
  userId: string;
  clinicId: string | null;
  expiresAt: Date;
  mfaVerifiedAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
}): AuthSession {
  return {
    id: record.id,
    userId: record.userId,
    clinicId: record.clinicId,
    expiresAt: record.expiresAt,
    mfaVerifiedAt: record.mfaVerifiedAt,
    lastSeenAt: record.lastSeenAt,
    createdAt: record.createdAt,
  };
}

export async function createSession(
  input: CreateSessionInput,
): Promise<CreatedSession> {
  const now = input.now ?? new Date();
  const ttlHours = input.ttlHours ?? getSessionTtlHours();
  const expiresAt = sessionExpiryFrom(now, ttlHours);
  const token = generateToken();
  const tokenHash = hashToken(token);

  const record = await prisma.userSession.create({
    data: {
      userId: input.userId,
      clinicId: input.clinicId ?? null,
      tokenHash,
      csrfHash: null,
      userAgentHash: input.userAgentHash ?? null,
      ipHash: input.ipHash ?? null,
      mfaVerifiedAt: input.mfaVerifiedAt ?? null,
      expiresAt,
      createdAt: now,
    },
  });

  return { token, expiresAt, session: toAuthSession(record) };
}

/**
 * Server-side session validation. Loads the session by token hash and rejects
 * revoked/expired sessions plus suspended or deleted users. Clinic membership
 * is validated separately on every tenant request (guards.ts).
 */
export async function findValidSession(
  rawToken: string | null | undefined,
  now: Date = new Date(),
): Promise<AuthContext | null> {
  if (!rawToken) {
    return null;
  }

  const record = await prisma.userSession.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          fullName: true,
          status: true,
          deletedAt: true,
          mfaEnabled: true,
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
      userStatus: record.user.status,
      userDeletedAt: record.user.deletedAt,
    },
    now,
  );

  if (invalidReason) {
    return null;
  }

  if (
    !record.lastSeenAt ||
    now.getTime() - record.lastSeenAt.getTime() >= LAST_SEEN_WRITE_INTERVAL_MS
  ) {
    void prisma.userSession
      .update({ where: { id: record.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);
  }

  return {
    session: toAuthSession(record),
    user: {
      id: record.user.id,
      email: record.user.email,
      fullName: record.user.fullName,
      status: record.user.status,
      mfaEnabled: record.user.mfaEnabled,
    },
  };
}

export async function revokeSession(
  sessionId: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.userSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: now, revokedReason: reason },
  });
}

export async function revokeSessionByToken(
  rawToken: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.userSession.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: now, revokedReason: reason },
  });
}

export async function revokeAllUserSessions(
  userId: string,
  reason: string,
  options: { now?: Date; exceptSessionId?: string } = {},
): Promise<number> {
  const result = await prisma.userSession.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(options.exceptSessionId
        ? { id: { not: options.exceptSessionId } }
        : {}),
    },
    data: {
      revokedAt: options.now ?? new Date(),
      revokedReason: reason,
    },
  });
  return result.count;
}

/** Persists the clinic selected for this session after membership validation. */
export async function setSessionClinic(
  sessionId: string,
  clinicId: string,
): Promise<void> {
  await prisma.userSession.update({
    where: { id: sessionId },
    data: { clinicId },
  });
}
