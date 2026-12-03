import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  buildTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/auth/mfa";

// RFC 6238 SHA-1 test secret: ASCII "12345678901234567890".
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("base32", () => {
  it("round-trips binary data", () => {
    const input = Buffer.from("SlimCare TOTP secret", "utf8");
    expect(base32Decode(base32Encode(input))).toEqual(input);
  });

  it("produces RFC 6238 reference codes", () => {
    // T = 59s -> step 1 -> 94287082 (8 digits).
    expect(generateTotpCode(RFC_SECRET, 1, 8)).toBe("94287082");
    // T = 1111111109s -> step 37037036 -> 07081804.
    expect(generateTotpCode(RFC_SECRET, 37037036, 8)).toBe("07081804");
  });
});

describe("TOTP verification", () => {
  it("accepts the current 6-digit code", () => {
    const secret = generateTotpSecret();
    const now = new Date("2026-12-03T10:00:00.000Z");
    const code = generateTotpCode(secret, Math.floor(now.getTime() / 30_000));

    const result = verifyTotpCode(secret, code, { now });
    expect(result.valid).toBe(true);
    expect(result.step).not.toBeNull();
  });

  it("tolerates one step of clock drift and reports the matched step", () => {
    const secret = generateTotpSecret();
    const now = new Date("2026-12-03T10:00:00.000Z");
    const step = Math.floor(now.getTime() / 30_000);
    const previous = generateTotpCode(secret, step - 1);

    const result = verifyTotpCode(secret, previous, { now, window: 1 });
    expect(result.valid).toBe(true);
    expect(result.step).toBe(step - 1);
  });

  it("rejects stale, malformed and wrong codes", () => {
    const secret = generateTotpSecret();
    const now = new Date("2026-12-03T10:00:00.000Z");
    const step = Math.floor(now.getTime() / 30_000);

    expect(
      verifyTotpCode(secret, generateTotpCode(secret, step - 5), { now }).valid,
    ).toBe(false);
    expect(verifyTotpCode(secret, "12345", { now }).valid).toBe(false);
    expect(verifyTotpCode(secret, "abcdef", { now }).valid).toBe(false);
    expect(verifyTotpCode(secret, "000000", { now }).valid).toBe(false);
  });

  it("builds an otpauth URI with issuer and algorithm", () => {
    const uri = buildTotpUri({
      secret: "JBSWY3DPEHPK3PXP",
      accountName: "owner@clinic.com",
    });
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("issuer=SlimCare");
    expect(uri).toContain("algorithm=SHA1");
    expect(uri).toContain("period=30");
  });
});

describe("MFA secret encryption", () => {
  it("round-trips through AES-256-GCM", () => {
    const secret = generateTotpSecret();
    const payload = encryptMfaSecret(secret);

    expect(payload.startsWith("v1.")).toBe(true);
    expect(payload).not.toContain(secret);
    expect(decryptMfaSecret(payload)).toBe(secret);
  });

  it("produces a different ciphertext each time", () => {
    const secret = generateTotpSecret();
    expect(encryptMfaSecret(secret)).not.toBe(encryptMfaSecret(secret));
  });

  it("rejects tampered payloads", () => {
    const payload = encryptMfaSecret(generateTotpSecret());
    const parts = payload.split(".");
    parts[3] = `${parts[3].slice(0, -2)}AA`;
    expect(() => decryptMfaSecret(parts.join("."))).toThrow();
  });
});
