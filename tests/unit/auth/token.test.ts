import { describe, expect, it } from "vitest";
import {
  generateToken,
  hashToken,
  timingSafeEqualHex,
  tokenPrefix,
} from "@/lib/auth/token";

describe("token hashing", () => {
  it("generates URL-safe tokens with high entropy", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(40);

    const other = generateToken();
    expect(other).not.toBe(token);
  });

  it("hashes deterministically to a 64-character SHA-256 hex digest", () => {
    const token = generateToken();
    const hash = hashToken(token);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(token)).toBe(hash);
    expect(hash).not.toBe(token);
  });

  it("produces a different hash for each token", () => {
    expect(hashToken(generateToken())).not.toBe(hashToken(generateToken()));
  });

  it("compares digests in constant time and rejects malformed input", () => {
    const hash = hashToken("sample-token");
    expect(timingSafeEqualHex(hash, hash)).toBe(true);
    expect(timingSafeEqualHex(hash, hashToken("another-token"))).toBe(false);
    expect(timingSafeEqualHex("abc", "abc")).toBe(false);
    expect(timingSafeEqualHex("", "")).toBe(false);
  });

  it("exposes only a short non-sensitive prefix", () => {
    const token = generateToken();
    expect(tokenPrefix(token)).toHaveLength(8);
    expect(token.startsWith(tokenPrefix(token))).toBe(true);
  });
});
