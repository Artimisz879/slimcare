"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import {
  IdentityRegistrationError,
  registerPatientIdentity,
} from "@/modules/intake/identity-registration";
import {
  REGISTRATION_CLAIM_COOKIE,
  REGISTRATION_CLAIM_TTL_SECONDS,
  sealRegistrationClaim,
} from "@/modules/authentication/portal-oauth";
import { isGoogleSignInConfigured } from "@/modules/authentication/google";
import { isProduction } from "@/lib/auth/config";

export interface IdentityFormState {
  status: "idle" | "error";
  message: string;
  fieldErrors: Record<string, string>;
}

export const initialIdentityFormState: IdentityFormState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};

function hashMeta(value: string | null): string | null {
  if (!value) return null;
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

export async function submitIdentityRegistrationAction(
  _prev: IdentityFormState,
  formData: FormData,
): Promise<IdentityFormState> {
  const token = String(formData.get("token") ?? "");
  const headerStore = await headers();
  const store = await cookies();

  let result;
  try {
    result = await registerPatientIdentity(
      token,
      {
        fullName: String(formData.get("fullName") ?? ""),
        icNumber: String(formData.get("icNumber") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        consentAccepted: formData.get("consent") === "on",
      },
      {
        ipHash: hashMeta(headerStore.get("x-forwarded-for")),
        userAgentHash: hashMeta(headerStore.get("user-agent")),
      },
    );
  } catch (error) {
    if (error instanceof IdentityRegistrationError) {
      return {
        status: "error",
        message: error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    return {
      status: "error",
      message: "Something went wrong saving your details. Please try again.",
      fieldErrors: {},
    };
  }

  const claim = await sealRegistrationClaim({
    clinicId: result.clinicId,
    patientId: result.patientId,
  });
  store.set(REGISTRATION_CLAIM_COOKIE, claim, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/portal",
    maxAge: REGISTRATION_CLAIM_TTL_SECONDS,
  });

  if (isGoogleSignInConfigured()) {
    redirect("/portal/auth/google/start?mode=register");
  }

  // Google sign-in not configured yet: the record exists and the clinic can see it,
  // but no portal session is possible. Say so instead of pretending.
  redirect(
    `/register/${encodeURIComponent(token)}/pending?code=${encodeURIComponent(result.patientCode)}`,
  );
}
