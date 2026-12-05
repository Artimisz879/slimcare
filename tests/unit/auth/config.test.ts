import { describe, expect, it } from "vitest";
import {
  buildSessionCookieOptions,
  getPublicOrigin,
  parseSessionTtlHours,
} from "@/lib/auth/config";

describe("session TTL configuration", () => {
  it("defaults to 12 hours when unset or blank", () => {
    expect(parseSessionTtlHours(undefined)).toBe(12);
    expect(parseSessionTtlHours("")).toBe(12);
    expect(parseSessionTtlHours("   ")).toBe(12);
  });

  it("parses a configured value", () => {
    expect(parseSessionTtlHours("8")).toBe(8);
    expect(parseSessionTtlHours("24")).toBe(24);
  });

  it("clamps unsafe values into a sane range", () => {
    expect(parseSessionTtlHours("0")).toBe(1);
    expect(parseSessionTtlHours("-5")).toBe(1);
    expect(parseSessionTtlHours("99999")).toBe(24 * 30);
  });

  it("falls back to the default for non-numeric input", () => {
    expect(parseSessionTtlHours("abc")).toBe(12);
  });
});

describe("session cookie options", () => {
  const expiresAt = new Date("2026-12-03T22:00:00.000Z");

  it("is HttpOnly, SameSite=Lax and Secure in production", () => {
    const options = buildSessionCookieOptions(expiresAt, true);
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.secure).toBe(true);
    expect(options.path).toBe("/");
    expect(options.expires).toBe(expiresAt);
  });

  it("stays non-secure for local HTTP development", () => {
    const options = buildSessionCookieOptions(expiresAt, false);
    expect(options.secure).toBe(false);
    expect(options.httpOnly).toBe(true);
  });
});

describe("public origin for absolute redirects", () => {
  it("prefers APP_BASE_URL and strips trailing slashes", () => {
    expect(getPublicOrigin({ APP_BASE_URL: "https://slimcare.my/" })).toBe("https://slimcare.my");
  });

  it("falls back to APP_URL when APP_BASE_URL is absent", () => {
    expect(getPublicOrigin({ APP_URL: "https://slimcare.my" })).toBe("https://slimcare.my");
  });

  it("returns an empty string when nothing is configured", () => {
    expect(getPublicOrigin({})).toBe("");
  });
});
