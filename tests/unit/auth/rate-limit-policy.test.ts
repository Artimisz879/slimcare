import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOGIN_RATE_LIMIT,
  evaluateLoginRateLimit,
  normalizeEmail,
  rateLimitWindowStart,
} from "@/lib/auth/rate-limit-policy";

const policy = {
  windowMinutes: 15,
  maxFailuresPerEmail: 5,
  maxFailuresPerIp: 25,
};

describe("login rate-limit policy", () => {
  it("allows attempts below both thresholds", () => {
    expect(evaluateLoginRateLimit({ emailFailures: 4, ipFailures: 24 }, policy))
      .toEqual({ limited: false, reason: null, retryAfterSeconds: 0 });
  });

  it("blocks when the per-email threshold is reached", () => {
    const decision = evaluateLoginRateLimit(
      { emailFailures: 5, ipFailures: 0 },
      policy,
    );
    expect(decision.limited).toBe(true);
    expect(decision.reason).toBe("email");
    expect(decision.retryAfterSeconds).toBe(15 * 60);
  });

  it("blocks when the per-IP threshold is reached", () => {
    const decision = evaluateLoginRateLimit(
      { emailFailures: 0, ipFailures: 25 },
      policy,
    );
    expect(decision.limited).toBe(true);
    expect(decision.reason).toBe("ip");
  });

  it("prefers the email reason when both are over the line", () => {
    expect(
      evaluateLoginRateLimit({ emailFailures: 6, ipFailures: 30 }, policy).reason,
    ).toBe("email");
  });

  it("ships conservative defaults", () => {
    expect(DEFAULT_LOGIN_RATE_LIMIT.maxFailuresPerEmail).toBe(5);
    expect(DEFAULT_LOGIN_RATE_LIMIT.windowMinutes).toBe(15);
  });

  it("normalises email before counting", () => {
    expect(normalizeEmail("  Owner@Clinic.COM ")).toBe("owner@clinic.com");
  });

  it("computes the counting window start", () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    expect(rateLimitWindowStart(now, 15).toISOString()).toBe(
      "2026-12-03T09:45:00.000Z",
    );
  });
});
