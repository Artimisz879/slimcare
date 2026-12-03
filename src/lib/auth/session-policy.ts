/**
 * Pure session validity rules, kept separate from Prisma so they can be unit
 * tested without a database connection.
 */

export interface SessionValidityInput {
  expiresAt: Date;
  revokedAt: Date | null;
  userStatus: string;
  userDeletedAt: Date | null;
}

export type SessionInvalidReason =
  | "expired"
  | "revoked"
  | "user_inactive"
  | "user_deleted";

export function getSessionInvalidReason(
  input: SessionValidityInput,
  now: Date = new Date(),
): SessionInvalidReason | null {
  if (input.revokedAt !== null) {
    return "revoked";
  }
  if (input.expiresAt.getTime() <= now.getTime()) {
    return "expired";
  }
  if (input.userDeletedAt !== null) {
    return "user_deleted";
  }
  if (input.userStatus !== "ACTIVE") {
    return "user_inactive";
  }
  return null;
}

export function isSessionUsable(
  input: SessionValidityInput,
  now: Date = new Date(),
): boolean {
  return getSessionInvalidReason(input, now) === null;
}

export function sessionExpiryFrom(now: Date, ttlHours: number): Date {
  return new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
}
