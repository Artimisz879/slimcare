/**
 * Typed authorization errors. Route layers translate these into HTTP statuses:
 * 401 -> redirect to login, 403 -> access denied, 404 -> not found (used when a
 * clinic/membership is absent so we do not leak cross-tenant existence).
 */

export type AuthErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "clinic_unavailable"
  | "membership_inactive"
  | "rate_limited";

export type AuthErrorStatus = 401 | 403 | 404 | 429;

export class AuthError extends Error {
  readonly status: AuthErrorStatus;
  readonly code: AuthErrorCode;

  constructor(status: AuthErrorStatus, code: AuthErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

export class UnauthenticatedError extends AuthError {
  constructor(message = "Authentication required.") {
    super(401, "unauthenticated", message);
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends AuthError {
  constructor(message = "You do not have permission to do that.") {
    super(403, "forbidden", message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AuthError {
  constructor(message = "Not found.") {
    super(404, "not_found", message);
    this.name = "NotFoundError";
  }
}

export class RateLimitedError extends AuthError {
  constructor(message = "Too many attempts. Try again later.") {
    super(429, "rate_limited", message);
    this.name = "RateLimitedError";
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}
