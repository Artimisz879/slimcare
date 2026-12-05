import prisma from "@/lib/database";
import {
  buildTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/auth/mfa";
import {
  checkPasswordPolicy,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import {
  checkLoginRateLimit,
  pruneLoginAttempts,
  recordLoginAttempt,
} from "@/lib/auth/rate-limit";
import { DEFAULT_LOGIN_RATE_LIMIT, normalizeEmail } from "@/lib/auth/rate-limit-policy";
import { recordSecurityEvent } from "@/lib/auth/security-log";
import {
  createSession,
  findValidSession,
  revokeSessionByToken,
} from "@/lib/auth/session";
import { generateToken, hashToken } from "@/lib/auth/token";
import { sendEmail } from "@/lib/email";

/**
 * Authentication use cases. Routes and server actions stay thin; all security
 * decisions (password check, throttling, MFA, membership lookup, auditing) live
 * here or in `src/lib/auth`.
 */

const PASSWORD_RESET_TTL_MINUTES = 60;
const BCRYPT_DUMMY_HASH =
  "$2b$12$QsBbioTPYyTGE/ol7.SHuOjdpvzXIb3VWkNVlJ919P7/cjpfmT6IW";

export type LoginFailureCode =
  | "invalid_credentials"
  | "rate_limited"
  | "account_inactive"
  | "membership_suspended"
  | "mfa_required"
  | "mfa_invalid"
  | "no_membership";

export interface LoginSuccess {
  ok: true;
  token: string;
  expiresAt: Date;
  redirectTo: string;
  userId: string;
  clinicId: string;
  clinicSlug: string;
}

export interface LoginFailure {
  ok: false;
  code: LoginFailureCode;
  message: string;
}

export type LoginResult = LoginSuccess | LoginFailure;

export interface LoginInput {
  email: string;
  password: string;
  totp?: string;
  clinicSlug?: string;
  ipHash?: string | null;
  userAgentHash?: string | null;
  now?: Date;
}

const GENERIC_CREDENTIALS_MESSAGE = "Incorrect email or password.";
const RATE_LIMIT_MESSAGE =
  "Too many sign-in attempts. Please wait a few minutes and try again.";

async function recordFailure(
  userId: string | null,
  email: string,
  ipHash: string | null | undefined,
  now: Date,
  code: LoginFailureCode,
  description: string,
): Promise<void> {
  await recordLoginAttempt({ email, ipHash, succeeded: false, now });

  if (userId) {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });

    if (updated.failedLoginCount >= DEFAULT_LOGIN_RATE_LIMIT.maxFailuresPerEmail) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          lockedUntil: new Date(
            now.getTime() +
              DEFAULT_LOGIN_RATE_LIMIT.windowMinutes * 60 * 1000,
          ),
        },
      });
    }
  }

  await recordSecurityEvent({
    eventType: code === "mfa_invalid" ? "MFA_FAILED" : "LOGIN_FAILED",
    severity: code === "rate_limited" ? "HIGH" : "MEDIUM",
    description,
    userId,
    ipHash,
    metadata: { code },
  });
}

export async function login(input: LoginInput): Promise<LoginResult> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);

  const rate = await checkLoginRateLimit(email, input.ipHash, now);
  if (rate.limited) {
    await recordLoginAttempt({ email, ipHash: input.ipHash, succeeded: false, now });
    await recordSecurityEvent({
      eventType: "RATE_LIMITED",
      severity: "HIGH",
      description: "Sign-in blocked by rate limit",
      ipHash: input.ipHash,
      metadata: { reason: rate.reason },
    });
    return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
  }

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      deletedAt: null,
    },
  });

  if (user?.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
  }

  // Always run a bcrypt comparison so an unknown email is not detectably faster.
  const passwordValid = await verifyPassword(
    input.password,
    user?.passwordHash ?? BCRYPT_DUMMY_HASH,
  );

  if (!user || !passwordValid) {
    await recordFailure(
      user?.id ?? null,
      email,
      input.ipHash,
      now,
      "invalid_credentials",
      "Failed sign-in",
    );
    return {
      ok: false,
      code: "invalid_credentials",
      message: GENERIC_CREDENTIALS_MESSAGE,
    };
  }

  if (user.status !== "ACTIVE") {
    // Only reached after a correct password, so this does not leak account
    // existence. A suspended membership gets a distinct, actionable message.
    const suspendedMembership = await prisma.clinicMembership.findFirst({
      where: {
        userId: user.id,
        status: "SUSPENDED",
        deletedAt: null,
        clinic: {
          status: "ACTIVE",
          deletedAt: null,
          ...(input.clinicSlug ? { slug: input.clinicSlug } : {}),
        },
      },
      select: { id: true },
    });

    await recordLoginAttempt({ email, ipHash: input.ipHash, succeeded: true, now });
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Sign-in attempted by inactive user",
      userId: user.id,
      ipHash: input.ipHash,
    });

    if (suspendedMembership) {
      return {
        ok: false,
        code: "membership_suspended",
        message:
          "Your access to this clinic has been suspended by the owner. Ask the owner to restore it.",
      };
    }

    return {
      ok: false,
      code: "account_inactive",
      message: "This account is not active. Contact your clinic administrator.",
    };
  }

  let mfaStep: number | null = null;

  if (user.mfaEnabled) {
    if (!input.totp) {
      return {
        ok: false,
        code: "mfa_required",
        message: "Enter the 6-digit code from your authenticator app.",
      };
    }

    if (!user.mfaSecretEncrypted) {
      await recordFailure(
        user.id,
        email,
        input.ipHash,
        now,
        "mfa_invalid",
        "MFA enabled without an enrolled secret",
      );
      return {
        ok: false,
        code: "mfa_invalid",
        message: "Invalid authenticator code.",
      };
    }

    let secret: string;
    try {
      secret = decryptMfaSecret(user.mfaSecretEncrypted);
    } catch {
      await recordFailure(
        user.id,
        email,
        input.ipHash,
        now,
        "mfa_invalid",
        "MFA secret could not be decrypted",
      );
      return {
        ok: false,
        code: "mfa_invalid",
        message: "Invalid authenticator code.",
      };
    }

    const verification = verifyTotpCode(secret, input.totp, { now, window: 1 });
    const replayed =
      verification.step !== null &&
      user.mfaLastUsedStep !== null &&
      verification.step <= user.mfaLastUsedStep;

    if (!verification.valid || verification.step === null || replayed) {
      await recordFailure(
        user.id,
        email,
        input.ipHash,
        now,
        "mfa_invalid",
        "Invalid or replayed MFA code",
      );
      return {
        ok: false,
        code: "mfa_invalid",
        message: "Invalid authenticator code.",
      };
    }

    mfaStep = verification.step;
  }

  const membership = await prisma.clinicMembership.findFirst({
    where: {
      userId: user.id,
      status: "ACTIVE",
      deletedAt: null,
      clinic: {
        status: "ACTIVE",
        deletedAt: null,
        ...(input.clinicSlug ? { slug: input.clinicSlug } : {}),
      },
    },
    include: { clinic: { select: { id: true, slug: true } } },
    orderBy: { createdAt: "asc" },
  });

  if (!membership) {
    await recordLoginAttempt({ email, ipHash: input.ipHash, succeeded: true, now });
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Sign-in succeeded but no active clinic membership exists",
      userId: user.id,
      ipHash: input.ipHash,
    });
    return {
      ok: false,
      code: "no_membership",
      message:
        "Your account has no active clinic membership. Contact your clinic owner.",
    };
  }

  const session = await createSession({
    userId: user.id,
    clinicId: membership.clinicId,
    ipHash: input.ipHash,
    userAgentHash: input.userAgentHash,
    mfaVerifiedAt: user.mfaEnabled ? now : null,
    now,
  });

  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: now,
      failedLoginCount: 0,
      lockedUntil: null,
      ...(mfaStep !== null ? { mfaLastUsedStep: mfaStep } : {}),
    },
  });

  await recordLoginAttempt({ email, ipHash: input.ipHash, succeeded: true, now });
  await recordSecurityEvent({
    eventType: "LOGIN_SUCCESS",
    severity: "LOW",
    description: "Successful sign-in",
    userId: user.id,
    clinicId: membership.clinicId,
    ipHash: input.ipHash,
  });

  void pruneLoginAttempts(now).catch(() => undefined);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    redirectTo: `/c/${membership.clinic.slug}`,
    userId: user.id,
    clinicId: membership.clinicId,
    clinicSlug: membership.clinic.slug,
  };
}

export async function logout(input: {
  rawToken?: string | null;
  now?: Date;
}): Promise<void> {
  if (!input.rawToken) {
    return;
  }

  const now = input.now ?? new Date();
  const auth = await findValidSession(input.rawToken, now);
  await revokeSessionByToken(input.rawToken, "logout", now);

  if (auth) {
    await recordSecurityEvent({
      eventType: "LOGOUT",
      severity: "LOW",
      description: "User signed out",
      userId: auth.user.id,
      clinicId: auth.session.clinicId,
    });
  }
}

/**
 * Always resolves without revealing whether the email exists. Only active users
 * receive a token; previous unused tokens are invalidated so at most one reset
 * link works at a time.
 */
export async function requestPasswordReset(input: {
  email: string;
  ipHash?: string | null;
  now?: Date;
}): Promise<void> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      status: "ACTIVE",
      deletedAt: null,
    },
    select: { id: true, email: true },
  });

  if (!user) {
    return;
  }

  const token = generateToken();
  const expiresAt = new Date(
    now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
  );

  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt,
        requestedIpHash: input.ipHash ?? null,
        createdAt: now,
      },
    }),
  ]);

  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
    /\/$/,
    "",
  );

  try {
    await sendEmail({
      to: user.email,
      template: "password_reset",
      // Not logged by the console driver; a future SMTP driver renders the link.
      data: { resetUrl: `${appUrl}/reset-password/${token}` },
    });
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      console.error("Password reset email could not be sent", error);
    }
  }

  await recordSecurityEvent({
    eventType: "OTHER",
    severity: "LOW",
    description: "Password reset requested",
    userId: user.id,
    ipHash: input.ipHash,
  });
}

export interface PasswordResetFailure {
  ok: false;
  code: "invalid_token" | "weak_password";
  message: string;
}

export type PasswordResetResult = { ok: true } | PasswordResetFailure;

export async function confirmPasswordReset(input: {
  token: string;
  password: string;
  now?: Date;
}): Promise<PasswordResetResult> {
  const now = input.now ?? new Date();
  const policy = checkPasswordPolicy(input.password);
  if (!policy.ok) {
    return {
      ok: false,
      code: "weak_password",
      message: policy.reason ?? "Password does not meet the requirements.",
    };
  }

  const tokenHash = hashToken(input.token);
  const passwordHash = await hashPassword(input.password);

  const result = await prisma.$transaction(async (tx) => {
    const record = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (
      !record ||
      record.usedAt !== null ||
      record.expiresAt.getTime() <= now.getTime()
    ) {
      return { ok: false as const, userId: null };
    }

    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });

    if (consumed.count !== 1) {
      return { ok: false as const, userId: null };
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });

    await tx.userSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now, revokedReason: "password_reset" },
    });

    return { ok: true as const, userId: record.userId };
  });

  if (!result.ok) {
    return {
      ok: false,
      code: "invalid_token",
      message: "This reset link is invalid or has expired.",
    };
  }

  await recordSecurityEvent({
    eventType: "OTHER",
    severity: "MEDIUM",
    description: "Password reset completed; all sessions revoked",
    userId: result.userId,
  });

  return { ok: true };
}

export interface MfaEnrollmentStart {
  ok: true;
  secret: string;
  otpauthUri: string;
}

export type MfaEnrollmentStartResult =
  | MfaEnrollmentStart
  | { ok: false; code: "already_enabled" | "not_found"; message: string };

export async function beginMfaEnrollment(
  userId: string,
): Promise<MfaEnrollmentStartResult> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, email: true, mfaEnabled: true },
  });

  if (!user) {
    return { ok: false, code: "not_found", message: "Account not found." };
  }
  if (user.mfaEnabled) {
    return {
      ok: false,
      code: "already_enabled",
      message: "Two-factor authentication is already enabled.",
    };
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { mfaSecretEncrypted: encryptMfaSecret(secret) },
  });

  return {
    ok: true,
    secret,
    otpauthUri: buildTotpUri({ secret, accountName: user.email }),
  };
}

export async function confirmMfaEnrollment(input: {
  userId: string;
  code: string;
  now?: Date;
}): Promise<{ ok: boolean; message: string }> {
  const now = input.now ?? new Date();
  const user = await prisma.user.findFirst({
    where: { id: input.userId, deletedAt: null },
    select: {
      id: true,
      mfaEnabled: true,
      mfaSecretEncrypted: true,
      mfaLastUsedStep: true,
    },
  });

  if (!user?.mfaSecretEncrypted) {
    return {
      ok: false,
      message: "Start enrolment before confirming a code.",
    };
  }

  let secret: string;
  try {
    secret = decryptMfaSecret(user.mfaSecretEncrypted);
  } catch {
    return { ok: false, message: "Enrolment could not be verified. Start again." };
  }

  const verification = verifyTotpCode(secret, input.code, { now, window: 1 });
  if (!verification.valid || verification.step === null) {
    return { ok: false, message: "Invalid authenticator code." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      mfaEnabled: true,
      mfaLastUsedStep: verification.step,
    },
  });

  return { ok: true, message: "Two-factor authentication is now enabled." };
}
