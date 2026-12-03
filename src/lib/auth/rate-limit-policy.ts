/**
 * Pure login-throttling policy. The counters are stored in the `login_attempts`
 * table (see login-attempts.ts) so limits survive restarts; this module only
 * decides whether a given set of counts is over the line.
 */

export interface LoginRateLimitPolicy {
  windowMinutes: number;
  maxFailuresPerEmail: number;
  maxFailuresPerIp: number;
}

export const DEFAULT_LOGIN_RATE_LIMIT: LoginRateLimitPolicy = {
  windowMinutes: 15,
  maxFailuresPerEmail: 5,
  maxFailuresPerIp: 25,
};

export interface LoginFailureCounts {
  emailFailures: number;
  ipFailures: number;
}

export type RateLimitReason = "email" | "ip";

export interface RateLimitDecision {
  limited: boolean;
  reason: RateLimitReason | null;
  retryAfterSeconds: number;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function rateLimitWindowStart(
  now: Date,
  windowMinutes: number,
): Date {
  return new Date(now.getTime() - windowMinutes * 60 * 1000);
}

export function evaluateLoginRateLimit(
  counts: LoginFailureCounts,
  policy: LoginRateLimitPolicy = DEFAULT_LOGIN_RATE_LIMIT,
): RateLimitDecision {
  if (counts.emailFailures >= policy.maxFailuresPerEmail) {
    return {
      limited: true,
      reason: "email",
      retryAfterSeconds: policy.windowMinutes * 60,
    };
  }
  if (counts.ipFailures >= policy.maxFailuresPerIp) {
    return {
      limited: true,
      reason: "ip",
      retryAfterSeconds: policy.windowMinutes * 60,
    };
  }
  return { limited: false, reason: null, retryAfterSeconds: 0 };
}
