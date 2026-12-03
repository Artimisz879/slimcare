"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getRequestFingerprint } from "@/lib/auth/request";
import { getOptionalPlatformAuth } from "@/lib/auth/platform-guards";
import {
  clearPlatformSessionCookie,
  getPlatformSessionTokenCookie,
  setPlatformSessionCookie,
} from "@/lib/auth/platform-cookies";
import { createClinic } from "@/modules/clinics/service";
import { createClinicSchema } from "@/modules/clinics/schemas";
import {
  platformLoginSchema,
  setClinicStatusSchema,
} from "./schemas";
import type { PlatformActionState } from "./form-state";
import {
  loginPlatformAdmin,
  logoutPlatformAdmin,
  reactivateClinic,
  suspendClinic,
} from "./service";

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

export async function platformLoginAction(
  _previous: PlatformActionState,
  formData: FormData,
): Promise<PlatformActionState> {
  const parsed = platformLoginSchema.safeParse({
    email: formValue(formData, "email"),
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
    result = await loginPlatformAdmin({
      email: parsed.data.email,
      password: parsed.data.password,
      ipHash: fingerprint.ipHash,
      userAgentHash: fingerprint.userAgentHash,
    });
  } catch (error) {
    console.error("Platform login failed", error);
    return {
      status: "error",
      message: "Something went wrong. Please try again.",
    };
  }

  if (!result.ok) {
    return { status: "error", message: result.message };
  }

  await setPlatformSessionCookie(result.token, result.expiresAt);
  redirect(result.redirectTo);
}

export async function platformLogoutAction(): Promise<void> {
  const token = await getPlatformSessionTokenCookie();
  await logoutPlatformAdmin(token);
  await clearPlatformSessionCookie();
  redirect("/platform/login");
}

export async function createClinicAction(
  _previous: PlatformActionState,
  formData: FormData,
): Promise<PlatformActionState> {
  const auth = await getOptionalPlatformAuth();
  if (!auth) {
    redirect("/platform/login");
  }

  const parsed = createClinicSchema.safeParse({
    name: formValue(formData, "name"),
    slug: formValue(formData, "slug"),
    timezone: formValue(formData, "timezone"),
    ownerFullName: formValue(formData, "ownerFullName"),
    ownerEmail: formValue(formData, "ownerEmail"),
    ownerPassword: formValue(formData, "ownerPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const result = await createClinic(parsed.data, {
      platformUserId: auth.platformUser.id,
    });

    if (!result.ok) {
      return {
        status: "error",
        message: result.message,
        fieldErrors:
          result.code === "slug_taken"
            ? { slug: result.message }
            : result.code === "email_taken"
              ? { ownerEmail: result.message }
              : { ownerPassword: result.message },
      };
    }

    revalidatePath("/platform/clinics");
    return {
      status: "success",
      message: `Clinic ${result.clinic.name} created with owner ${result.owner.email}.`,
      link: {
        registrationUrl: result.registrationLink.registrationUrl,
        qrDataUrl: result.registrationLink.qrDataUrl,
        expiresAtLabel: result.registrationLink.expiresAtLabel,
        clinicName: result.clinic.name,
      },
    };
  } catch (error) {
    console.error("Platform clinic creation failed", error);
    return {
      status: "error",
      message: "The clinic could not be created. Please try again.",
    };
  }
}

export async function setClinicStatusAction(
  _previous: PlatformActionState,
  formData: FormData,
): Promise<PlatformActionState> {
  const auth = await getOptionalPlatformAuth();
  if (!auth) {
    redirect("/platform/login");
  }

  const parsed = setClinicStatusSchema.safeParse({
    clinicId: formValue(formData, "clinicId"),
    intent: formValue(formData, "intent"),
    reason: formValue(formData, "reason"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid clinic change request." };
  }

  try {
    if (parsed.data.intent === "SUSPEND") {
      await suspendClinic({
        platformUserId: auth.platformUser.id,
        clinicId: parsed.data.clinicId,
        reason: parsed.data.reason,
      });
    } else {
      await reactivateClinic({
        platformUserId: auth.platformUser.id,
        clinicId: parsed.data.clinicId,
      });
    }

    revalidatePath("/platform/clinics");
    return {
      status: "success",
      message:
        parsed.data.intent === "SUSPEND"
          ? "Clinic suspended."
          : "Clinic reactivated.",
    };
  } catch (error) {
    console.error("Platform clinic status change failed", error);
    return {
      status: "error",
      message: "The clinic status could not be changed.",
    };
  }
}
