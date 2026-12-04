"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requirePatient } from "@/lib/auth/patient-guards";
import { getRequestFingerprint } from "@/lib/auth/request";
import { portalContextFromAuth } from "@/modules/portal/service";
import { addActivityToToday, setActivityStatus } from "./service";
import type { ActivityStatus } from "./progress";

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Only portal paths are accepted as a return target, so the hidden `back` field
 * can never turn an activity action into an open redirect.
 */
function safeBack(raw: string): string {
  if (
    raw.startsWith("/portal") &&
    !raw.includes("//") &&
    !raw.includes("\\") &&
    !raw.includes("\n")
  ) {
    return raw.split("#")[0]!;
  }
  return "/portal";
}

function withNotice(back: string, message: string): string {
  const separator = back.includes("?") ? "&" : "?";
  return `${back}${separator}notice=${encodeURIComponent(message)}`;
}

function backToLogin(): never {
  redirect("/portal/login");
}

export async function addActivityAction(formData: FormData): Promise<void> {
  const activityKey = formValue(formData, "activityKey");
  const back = safeBack(formValue(formData, "back"));
  const fingerprint = await getRequestFingerprint();

  let result: { ok: boolean; message: string };
  try {
    const auth = await requirePatient();
    result = await addActivityToToday(
      portalContextFromAuth(auth),
      activityKey,
      new Date(),
      fingerprint,
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      backToLogin();
    }
    if (isAuthError(error)) {
      result = { ok: false, message: error.message };
    } else {
      console.error("Activity add failed", error);
      result = { ok: false, message: "Something went wrong. Please try again." };
    }
  }

  revalidatePath("/portal");
  revalidatePath("/portal/plan/activities");
  redirect(withNotice(back, result.message));
}

export async function setActivityStatusAction(formData: FormData): Promise<void> {
  const activityKey = formValue(formData, "activityKey");
  const status = formValue(formData, "status") as ActivityStatus;
  const back = safeBack(formValue(formData, "back"));
  const fingerprint = await getRequestFingerprint();

  let result: { ok: boolean; message: string };
  try {
    const auth = await requirePatient();
    result = await setActivityStatus(
      portalContextFromAuth(auth),
      activityKey,
      status,
      new Date(),
      fingerprint,
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      backToLogin();
    }
    if (isAuthError(error)) {
      result = { ok: false, message: error.message };
    } else {
      console.error("Activity status change failed", error);
      result = { ok: false, message: "Something went wrong. Please try again." };
    }
  }

  revalidatePath("/portal");
  revalidatePath("/portal/plan/activities");
  redirect(withNotice(back, result.message));
}
