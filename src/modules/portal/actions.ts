"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { getRequestFingerprint } from "@/lib/auth/request";
import {
  clearPatientSessionCookie,
  getPatientSessionTokenCookie,
  setPatientSessionCookie,
} from "@/lib/auth/patient-cookies";
import { requirePatient } from "@/lib/auth/patient-guards";
import {
  createPatientSession,
  revokePatientSessionByToken,
} from "@/lib/auth/patient-session";
import type { PortalFormState } from "./form-state";
import {
  patientAccountCreateSchema,
  patientDailyUpdateSchema,
  patientGoalSchema,
  patientLoginSchema,
  patientPasswordChangeSchema,
} from "./schemas";
import {
  changePatientPassword,
  createPatientAccount,
  loginPatient,
  portalContextFromAuth,
  recordPatientDailyUpdate,
  setPatientGoal,
} from "./service";

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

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

function failureMessage(error: unknown): PortalFormState {
  if (error instanceof UnauthenticatedError) {
    redirect("/portal/login");
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Patient portal action failed", error);
  return { status: "error", message: "Something went wrong. Please try again." };
}

/**
 * Public action used from the QR registration confirmation screen. The entered
 * phone must match the phone captured on the submitted registration; the server
 * never trusts a patient or clinic id from the browser.
 */
export async function createPatientAccountAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const parsed = patientAccountCreateSchema.safeParse({
    submissionId: formValue(formData, "submissionId"),
    phone: formValue(formData, "phone"),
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

  const fingerprint = await getRequestFingerprint();
  let result;
  try {
    result = await createPatientAccount({
      submissionId: parsed.data.submissionId,
      phone: parsed.data.phone,
      password: parsed.data.password,
      ipHash: fingerprint.ipHash,
      userAgentHash: fingerprint.userAgentHash,
    });
  } catch (error) {
    return failureMessage(error);
  }

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  const session = await createPatientSession({
    accountId: result.accountId,
    ipHash: fingerprint.ipHash,
    userAgentHash: fingerprint.userAgentHash,
  });
  await setPatientSessionCookie(session.token, session.expiresAt);
  redirect("/portal");
}

export async function patientLoginAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const parsed = patientLoginSchema.safeParse({
    phone: formValue(formData, "phone"),
    password: formValue(formData, "password"),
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
    result = await loginPatient({
      ...parsed.data,
      ipHash: fingerprint.ipHash,
      userAgentHash: fingerprint.userAgentHash,
    });
  } catch (error) {
    return failureMessage(error);
  }

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  await setPatientSessionCookie(result.token, result.expiresAt);
  redirect("/portal");
}

export async function patientLogoutAction(): Promise<void> {
  const token = await getPatientSessionTokenCookie();
  if (token) {
    try {
      await revokePatientSessionByToken(token, "patient_logout");
    } catch (error) {
      console.error("Patient logout failed", error);
    }
  }
  await clearPatientSessionCookie();
  redirect("/portal/login");
}

export async function submitPatientDailyUpdateAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const parsed = patientDailyUpdateSchema.safeParse({
    weight: formValue(formData, "weight"),
    waistCm: formValue(formData, "waistCm"),
    systolic: formValue(formData, "systolic"),
    diastolic: formValue(formData, "diastolic"),
    note: formValue(formData, "note"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const auth = await requirePatient();
    const ctx = portalContextFromAuth(auth);
    const fingerprint = await getRequestFingerprint();
    const saved = await recordPatientDailyUpdate(ctx, parsed.data, {
      ipHash: fingerprint.ipHash,
      userAgentHash: fingerprint.userAgentHash,
    });
    revalidatePath("/portal");
    return {
      status: "success",
      message: saved.created
        ? "Today's update has been saved."
        : "Today's update has been refreshed. Only one update is kept per day.",
    };
  } catch (error) {
    return failureMessage(error);
  }
}

export async function setPatientGoalAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const parsed = patientGoalSchema.safeParse({
    goalWeight: formValue(formData, "goalWeight"),
    intent: formValue(formData, "intent") || "set",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter a goal weight between 1 and 400 kg.",
    };
  }
  if (parsed.data.intent === "set" && parsed.data.goalWeight === undefined) {
    return {
      status: "error",
      message: "Enter a goal weight in kilograms, or use clear.",
      fieldErrors: { goalWeight: "Enter your goal weight in kg." },
    };
  }

  try {
    const auth = await requirePatient();
    const ctx = portalContextFromAuth(auth);
    const result = await setPatientGoal(
      ctx,
      parsed.data.intent === "clear" ? null : (parsed.data.goalWeight ?? null),
    );
    if (!result.ok) {
      return {
        status: "error",
        message: result.message,
        fieldErrors: { goalWeight: result.message },
      };
    }
    revalidatePath("/portal");
    return {
      status: "success",
      message:
        result.goalWeightKg === null
          ? "Goal cleared. Your journey bar will stay hidden until you set a new one."
          : "Goal saved. Your journey bar now shows how far you have come.",
    };
  } catch (error) {
    return failureMessage(error);
  }
}

export async function changePatientPasswordAction(
  _previous: PortalFormState,
  formData: FormData,
): Promise<PortalFormState> {
  const parsed = patientPasswordChangeSchema.safeParse({
    currentPassword: formValue(formData, "currentPassword"),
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
    const auth = await requirePatient();
    const ctx = portalContextFromAuth(auth);
    const result = await changePatientPassword(ctx, {
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.password,
      sessionId: auth.session.id,
    });
    if (!result.ok) {
      return { status: "error", message: result.message };
    }
    revalidatePath("/portal");
    return {
      status: "success",
      message: "Password updated. Other devices have been signed out.",
    };
  } catch (error) {
    return failureMessage(error);
  }
}
