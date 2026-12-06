"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guards";
import {
  clearSessionCookie,
  getSessionTokenCookie,
  setSessionCookie,
} from "@/lib/auth/cookies";
import { getRequestFingerprint } from "@/lib/auth/request";
import type { ZodError } from "zod";
import {
  forgotPasswordSchema,
  loginSchema,
  mfaEnrollConfirmSchema,
  resetPasswordSchema,
} from "./schemas";
import {
  beginMfaEnrollment,
  confirmMfaEnrollment,
  confirmPasswordReset,
  login,
  logout,
  requestPasswordReset,
} from "./service";
import type { AuthFormState, ChangePasswordFormState, MfaEnrollFormState } from "./form-state";
import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import prisma from "@/lib/database";

/**
 * Server actions are untrusted entry points: every input is parsed with Zod and
 * every authorization decision is repeated server-side.
 */

function fieldErrorsFrom(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function loginAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
    totp: formValue(formData, "totp"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const fingerprint = await getRequestFingerprint();

  let result;
  try {
    result = await login({
      email: parsed.data.email,
      password: parsed.data.password,
      totp: parsed.data.totp || undefined,
      ipHash: fingerprint.ipHash,
      userAgentHash: fingerprint.userAgentHash,
    });
  } catch (error) {
    console.error("Login action failed", error);
    return {
      status: "error",
      message: "Something went wrong. Please try again.",
    };
  }

  if (!result.ok) {
    return {
      status: "error",
      message: result.message,
      requiresMfa: result.code === "mfa_required" || result.code === "mfa_invalid",
    };
  }

  await setSessionCookie(result.token, result.expiresAt);
  redirect(result.redirectTo);
}

export async function logoutAction(): Promise<void> {
  const token = await getSessionTokenCookie();

  if (token) {
    try {
      await logout({ rawToken: token });
    } catch (error) {
      console.error("Logout action failed", error);
    }
  }

  await clearSessionCookie();
  redirect("/login");
}

export async function forgotPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formValue(formData, "email"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter a valid email address.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const fingerprint = await getRequestFingerprint();

  try {
    await requestPasswordReset({
      email: parsed.data.email,
      ipHash: fingerprint.ipHash,
    });
  } catch (error) {
    console.error("Password reset request failed", error);
  }

  // Same response whether or not the address exists.
  return {
    status: "success",
    message:
      process.env.EMAIL_DRIVER === "smtp" || process.env.EMAIL_DRIVER === "resend"
        ? "If that email belongs to an active account, a reset link has been sent."
        : "If that email belongs to an active account, a reset link has been created — but email delivery is not switched on in this installation yet, so nothing was sent. Ask your clinic owner to reset it for you.",
  };
}

export async function resetPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formValue(formData, "token"),
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const result = await confirmPasswordReset({
      token: parsed.data.token,
      password: parsed.data.password,
    });

    if (!result.ok) {
      return { status: "error", message: result.message };
    }
  } catch (error) {
    console.error("Password reset confirmation failed", error);
    return {
      status: "error",
      message: "Something went wrong. Please try again.",
    };
  }

  return {
    status: "success",
    message:
      "Password updated. You can now sign in with your new password.",
  };
}

export async function beginMfaEnrollmentAction(): Promise<MfaEnrollFormState> {
  try {
    const auth = await requireAuth();
    const result = await beginMfaEnrollment(auth.user.id);

    if (!result.ok) {
      return { status: "error", message: result.message };
    }

    return {
      status: "success",
      message:
        "Scan the key in your authenticator app, then confirm with a 6-digit code.",
      secret: result.secret,
      otpauthUri: result.otpauthUri,
    };
  } catch (error) {
    console.error("MFA enrolment start failed", error);
    return { status: "error", message: "Could not start enrolment." };
  }
}

export async function confirmMfaEnrollmentAction(
  _previous: MfaEnrollFormState,
  formData: FormData,
): Promise<MfaEnrollFormState> {
  const parsed = mfaEnrollConfirmSchema.safeParse({
    code: formValue(formData, "code"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter the 6-digit code.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const auth = await requireAuth();
    const result = await confirmMfaEnrollment({
      userId: auth.user.id,
      code: parsed.data.code,
    });

    if (result.ok) {
      revalidatePath("/account/security");
    }

    return {
      status: result.ok ? "success" : "error",
      message: result.message,
    };
  } catch (error) {
    console.error("MFA enrolment confirmation failed", error);
    return { status: "error", message: "Could not confirm enrolment." };
  }
}

/**
 * Change password for a signed-in staff member. Until this existed there was no
 * way to rotate a staff password at all: the reset flow depends on email, and the
 * only configured driver is `console`.
 */
export async function changePasswordAction(
  _prev: ChangePasswordFormState,
  formData: FormData,
): Promise<ChangePasswordFormState> {
  const auth = await requireAuth();
  const current = formValue(formData, "currentPassword");
  const next = formValue(formData, "newPassword");
  const confirm = formValue(formData, "confirmPassword");

  const fieldErrors: Record<string, string> = {};
  if (!current) fieldErrors.currentPassword = "Enter your current password.";
  if (next.length < 10) fieldErrors.newPassword = "Use at least 10 characters.";
  if (next && next !== confirm) fieldErrors.confirmPassword = "Passwords do not match.";
  if (current && next && current === next) {
    fieldErrors.newPassword = "Choose a password you have not used here before.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: "Please check the highlighted fields.", fieldErrors };
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    return { status: "error", message: "This account is no longer available." };
  }

  const valid = await verifyPassword(current, user.passwordHash);
  if (!valid) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fieldErrors: { currentPassword: "That password is not correct." },
    };
  }

  const token = await getSessionTokenCookie();
  const tokenHash = token ? createHash("sha256").update(token).digest("hex") : null;
  const now = new Date();
  const passwordHash = await hashPassword(next);

  await prisma.$transaction([
    prisma.user.update({ where: { id: auth.user.id }, data: { passwordHash } }),
    prisma.userSession.updateMany({
      where: {
        userId: auth.user.id,
        revokedAt: null,
        ...(tokenHash ? { tokenHash: { not: tokenHash } } : {}),
      },
      data: { revokedAt: now, revokedReason: "password_changed" },
    }),
    prisma.auditLog.create({
      data: {
        clinicId: auth.session.clinicId,
        actorUserId: auth.user.id,
        action: "user.password_changed",
        entityType: "user",
        entityId: auth.user.id,
        summary: "Password changed from the security page",
      },
    }),
  ]);

  revalidatePath("/account/security");
  return {
    status: "success",
    message: "Password updated. Other devices have been signed out.",
  };
}
