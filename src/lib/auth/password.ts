import { compare, hash } from "bcryptjs";

/**
 * Password hashing (bcrypt, per ARCHITECTURE §1). bcryptjs is pure JS so it runs
 * in the Node runtime on Windows without native build tooling.
 *
 * Cost 12 is the production default; tests may pass a lower cost to stay fast.
 */
export const BCRYPT_ROUNDS = 12;
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

export async function hashPassword(
  password: string,
  rounds: number = BCRYPT_ROUNDS,
): Promise<string> {
  return hash(password, rounds);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  try {
    return await compare(password, passwordHash);
  } catch {
    return false;
  }
}

export interface PasswordPolicyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Deliberately modest: length is the strongest practical control for staff
 * passwords and avoids arbitrary character-class rules that push users toward
 * predictable substitutions.
 */
export function checkPasswordPolicy(password: string): PasswordPolicyResult {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      reason: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      reason: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
    };
  }
  if (!/\S/.test(password)) {
    return { ok: false, reason: "Password cannot be only whitespace." };
  }
  return { ok: true };
}
