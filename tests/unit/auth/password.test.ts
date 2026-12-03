import { describe, expect, it } from "vitest";
import {
  checkPasswordPolicy,
  hashPassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  verifyPassword,
} from "@/lib/auth/password";

// Low cost keeps the unit suite fast while exercising the same code path.
const TEST_ROUNDS = 4;

describe("password hashing", () => {
  it("never stores the plaintext and verifies the original only", async () => {
    const password = "correct horse battery staple";
    const hash = await hashPassword(password, TEST_ROUNDS);

    expect(hash).not.toBe(password);
    expect(hash.startsWith("$2")).toBe(true);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", hash)).resolves.toBe(false);
  });

  it("uses a unique salt for every hash", async () => {
    const password = "same-password";
    const [first, second] = await Promise.all([
      hashPassword(password, TEST_ROUNDS),
      hashPassword(password, TEST_ROUNDS),
    ]);

    expect(first).not.toBe(second);
    await expect(verifyPassword(password, first)).resolves.toBe(true);
    await expect(verifyPassword(password, second)).resolves.toBe(true);
  });

  it("returns false instead of throwing for malformed hashes", async () => {
    await expect(verifyPassword("anything", "not-a-bcrypt-hash")).resolves.toBe(
      false,
    );
  });
});

describe("password policy", () => {
  it("rejects short, overlong and whitespace-only passwords", () => {
    expect(checkPasswordPolicy("short").ok).toBe(false);
    expect(checkPasswordPolicy(" ".repeat(MIN_PASSWORD_LENGTH + 1)).ok).toBe(
      false,
    );
    expect(checkPasswordPolicy("a".repeat(MAX_PASSWORD_LENGTH + 1)).ok).toBe(
      false,
    );
  });

  it("accepts a modest passphrase", () => {
    expect(checkPasswordPolicy("ten-chars!").ok).toBe(true);
    expect(checkPasswordPolicy("a".repeat(MIN_PASSWORD_LENGTH)).ok).toBe(true);
  });
});
