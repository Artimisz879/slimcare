import prisma from "@/lib/database";
import { getSessionTtlHours } from "./config";
import { getSessionInvalidReason, sessionExpiryFrom } from "./session-policy";
import { generateToken, hashToken } from "./token";

/**
 * Server-side, revocable sessions for `platform_users`. Kept separate from
 * clinic `user_sessions` because a super admin must never have an implicit
 * clinic membership (ARCHITECTURE §3.4).
 */

export interface PlatformAuthUser {
  id: string;
  email: string;
  fullName: string;
  status: string;
}

export interface PlatformAuthContext {
  session: {
    id: string;
    platformUserId: string;
    expiresAt: Date;
    lastSeenAt: Date | null;
    createdAt: Date;
  };
  platformUser: PlatformAuthUser;
}

const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

export async function createPlatformSession(input: {
  platformUserId: string;
  ipHash?: string | null;
  userAgentHash?: string | null;
  ttlHours?: number;
  now?: Date;
}): Promise<{ token: string; expiresAt: Date }> {
  const now = input.now ?? new Date();
  const ttlHours = input.ttlHours ?? getSessionTtlHours();
  const expiresAt = sessionExpiryFrom(now, ttlHours);
  const token = generateToken();

  await prisma.platformSession.create({
    data: {
      platformUserId: input.platformUserId,
      tokenHash: hashToken(token),
      ipHash: input.ipHash ?? null,
      userAgentHash: input.userAgentHash ?? null,
      expiresAt,
      createdAt: now,
    },
  });

  return { token, expiresAt };
}

export async function findValidPlatformSession(
  rawToken: string | null | undefined,
  now: Date = new Date(),
): Promise<PlatformAuthContext | null> {
  if (!rawToken) {
    return null;
  }

  const record = await prisma.platformSession.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      platformUser: {
        select: {
          id: true,
          email: true,
          fullName: true,
          status: true,
          deletedAt: true,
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
      userStatus: record.platformUser.status,
      userDeletedAt: record.platformUser.deletedAt,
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
    void prisma.platformSession
      .update({ where: { id: record.id }, data: { lastSeenAt: now } })
      .catch(() => undefined);
  }

  return {
    session: {
      id: record.id,
      platformUserId: record.platformUserId,
      expiresAt: record.expiresAt,
      lastSeenAt: record.lastSeenAt,
      createdAt: record.createdAt,
    },
    platformUser: {
      id: record.platformUser.id,
      email: record.platformUser.email,
      fullName: record.platformUser.fullName,
      status: record.platformUser.status,
    },
  };
}

export async function revokePlatformSessionByToken(
  rawToken: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.platformSession.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: now, revokedReason: reason },
  });
}
