/**
 * Auth configuration helpers.
 *
 * Values are read lazily rather than at module load so that importing this file
 * during `next build` (or in a unit test that never touches the database) does
 * not fail when an environment variable is absent.
 */

const DEFAULT_SESSION_TTL_HOURS = 12;
const MIN_SESSION_TTL_HOURS = 1;
const MAX_SESSION_TTL_HOURS = 24 * 30;

export const SESSION_COOKIE_NAME = "slimcare_session";

/**
 * Patient portal sessions use a completely separate cookie and table. A patient
 * token is never accepted by the staff session loader, so the portal cannot
 * escalate into `/c/**` even if both cookies are present in the browser.
 */
export const PATIENT_SESSION_COOKIE_NAME = "slimcare_patient_session";

const DEFAULT_PATIENT_SESSION_TTL_HOURS = 24 * 14;
const MAX_PATIENT_SESSION_TTL_HOURS = 24 * 90;

export function parseSessionTtlHours(value: string | undefined | null): number {
  if (value === undefined || value === null || value.trim() === "") {
    return DEFAULT_SESSION_TTL_HOURS;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SESSION_TTL_HOURS;
  }

  return Math.min(MAX_SESSION_TTL_HOURS, Math.max(MIN_SESSION_TTL_HOURS, parsed));
}

export function getSessionTtlHours(): number {
  return parseSessionTtlHours(process.env.SESSION_TTL_HOURS);
}

export function parsePatientSessionTtlHours(
  value: string | undefined | null,
): number {
  if (value === undefined || value === null || value.trim() === "") {
    return DEFAULT_PATIENT_SESSION_TTL_HOURS;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_PATIENT_SESSION_TTL_HOURS;
  }
  return Math.min(
    MAX_PATIENT_SESSION_TTL_HOURS,
    Math.max(1, parsed),
  );
}

export function getPatientSessionTtlHours(): number {
  return parsePatientSessionTtlHours(process.env.PATIENT_SESSION_TTL_HOURS);
}

export function getSessionTtlMs(): number {
  return getSessionTtlHours() * 60 * 60 * 1000;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * `AUTH_SECRET` signs session/reset/MFA material. It is required outside tests
 * so a deployment cannot silently run with a predictable default.
 */
export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error(
      "AUTH_SECRET must be set to a random string of at least 32 characters.",
    );
  }
  return secret;
}

export interface SessionCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires: Date;
}

/**
 * Session cookies are always HttpOnly + SameSite=Lax and only marked Secure in
 * production (local development runs over plain HTTP).
 */
export function buildSessionCookieOptions(
  expiresAt: Date,
  production: boolean = isProduction(),
): SessionCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: production,
    path: "/",
    expires: expiresAt,
  };
}

/**
 * Public origin for absolute redirects (OAuth callbacks, error returns).
 *
 * `new URL(request.url).origin` is unusable behind the nginx → `next start`
 * hop: the server sees its own bind address, so patients were redirected to
 * `https://localhost:8050/...` and got ERR_CONNECTION_REFUSED. Always build
 * absolute URLs from configured origins, never from the inbound request.
 */
export function getPublicOrigin(env: Record<string, string | undefined> = process.env): string {
  const origin = env.APP_BASE_URL?.trim() || env.APP_URL?.trim() || "";
  return origin.replace(/\/+$/, "");
}
