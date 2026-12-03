import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Opaque token helpers.
 *
 * Raw tokens are only ever returned to the caller that creates them; the
 * database stores the SHA-256 hash (see ARCHITECTURE §3.2/§4). SHA-256 is
 * appropriate here because the token itself has 256 bits of entropy, so a
 * slow password hash is not needed and would only add latency.
 */

export const DEFAULT_TOKEN_BYTES = 32;

export function generateToken(bytes: number = DEFAULT_TOKEN_BYTES): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Short non-sensitive prefix for support/debugging without exposing the token. */
export function tokenPrefix(token: string, length = 8): string {
  return token.slice(0, length);
}

export function timingSafeEqualHex(left: string, right: string): boolean {
  if (left.length === 0 || right.length === 0) {
    return false;
  }
  if (left.length !== right.length || left.length % 2 !== 0) {
    return false;
  }

  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}
