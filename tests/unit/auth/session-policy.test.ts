import { describe, expect, it } from "vitest";
import {
  getSessionInvalidReason,
  isSessionUsable,
  sessionExpiryFrom,
} from "@/lib/auth/session-policy";

const now = new Date("2026-12-03T10:00:00.000Z");

function valid(overrides: Partial<Parameters<typeof getSessionInvalidReason>[0]> = {}) {
  return {
    expiresAt: new Date("2026-12-03T12:00:00.000Z"),
    revokedAt: null,
    userStatus: "ACTIVE",
    userDeletedAt: null,
    ...overrides,
  };
}

describe("session expiry", () => {
  it("accepts a live session", () => {
    expect(getSessionInvalidReason(valid(), now)).toBeNull();
    expect(isSessionUsable(valid(), now)).toBe(true);
  });

  it("treats the exact expiry instant as expired", () => {
    const input = valid({ expiresAt: now });
    expect(getSessionInvalidReason(input, now)).toBe("expired");
  });

  it("rejects an expired session", () => {
    expect(
      getSessionInvalidReason(
        valid({ expiresAt: new Date("2026-12-03T09:59:59.000Z") }),
        now,
      ),
    ).toBe("expired");
  });

  it("rejects revoked sessions even before expiry", () => {
    expect(
      getSessionInvalidReason(valid({ revokedAt: new Date("2026-12-03T09:00:00Z") }), now),
    ).toBe("revoked");
  });

  it("rejects suspended or deleted users", () => {
    expect(getSessionInvalidReason(valid({ userStatus: "SUSPENDED" }), now)).toBe(
      "user_inactive",
    );
    expect(getSessionInvalidReason(valid({ userStatus: "INVITED" }), now)).toBe(
      "user_inactive",
    );
    expect(
      getSessionInvalidReason(
        valid({ userDeletedAt: new Date("2026-12-01T00:00:00Z") }),
        now,
      ),
    ).toBe("user_deleted");
  });

  it("calculates expiry from the configured TTL", () => {
    expect(sessionExpiryFrom(now, 12).toISOString()).toBe(
      "2026-12-03T22:00:00.000Z",
    );
    expect(sessionExpiryFrom(now, 0.5).toISOString()).toBe(
      "2026-12-03T10:30:00.000Z",
    );
  });
});
