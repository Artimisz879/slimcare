import prisma from "@/lib/database";
import {
  DEFAULT_LOGIN_RATE_LIMIT,
  evaluateLoginRateLimit,
  normalizeEmail,
  rateLimitWindowStart,
  type LoginFailureCounts,
  type LoginRateLimitPolicy,
  type RateLimitDecision,
} from "./rate-limit-policy";

/**
 * DB-backed login attempt ledger. Counting failures in PostgreSQL (rather than
 * an in-process map) means throttling still works after a restart and across
 * multiple instances, without adding a Redis dependency.
 */

export interface RecordLoginAttemptInput {
  email: string;
  ipHash?: string | null;
  succeeded: boolean;
  now?: Date;
}

export async function recordLoginAttempt(
  input: RecordLoginAttemptInput,
): Promise<void> {
  await prisma.loginAttempt.create({
    data: {
      emailNormalized: normalizeEmail(input.email),
      ipHash: input.ipHash ?? null,
      succeeded: input.succeeded,
      createdAt: input.now ?? new Date(),
    },
  });
}

export async function getRecentFailureCounts(
  email: string,
  ipHash: string | null | undefined,
  now: Date = new Date(),
  policy: LoginRateLimitPolicy = DEFAULT_LOGIN_RATE_LIMIT,
): Promise<LoginFailureCounts> {
  const since = rateLimitWindowStart(now, policy.windowMinutes);
  const normalizedEmail = normalizeEmail(email);

  const [emailFailures, ipFailures] = await Promise.all([
    prisma.loginAttempt.count({
      where: {
        emailNormalized: normalizedEmail,
        succeeded: false,
        createdAt: { gte: since },
      },
    }),
    ipHash
      ? prisma.loginAttempt.count({
          where: {
            ipHash,
            succeeded: false,
            createdAt: { gte: since },
          },
        })
      : Promise.resolve(0),
  ]);

  return { emailFailures, ipFailures };
}

export async function checkLoginRateLimit(
  email: string,
  ipHash: string | null | undefined,
  now: Date = new Date(),
  policy: LoginRateLimitPolicy = DEFAULT_LOGIN_RATE_LIMIT,
): Promise<RateLimitDecision> {
  const counts = await getRecentFailureCounts(email, ipHash, now, policy);
  return evaluateLoginRateLimit(counts, policy);
}

/**
 * Keeps the attempt ledger bounded. Intended to run opportunistically after a
 * login; failures are never allowed to break the sign-in flow.
 */
export async function pruneLoginAttempts(
  now: Date = new Date(),
  keepDays = 7,
): Promise<number> {
  const cutoff = new Date(now.getTime() - keepDays * 24 * 60 * 60 * 1000);
  const result = await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return result.count;
}
