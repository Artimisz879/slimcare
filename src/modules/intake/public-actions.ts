"use server";

import { revalidatePath } from "next/cache";
import { getRequestFingerprint } from "@/lib/auth/request";
import {
  initialPublicSubmissionState,
  type PublicSubmissionState,
} from "./form-state";
import { publicSubmissionPayloadSchema } from "./schemas";
import { IntakeSubmissionError, submitRegistration } from "./service";

function parsePayload(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw.length > 200_000) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const TOKEN_MESSAGES: Record<string, string> = {
  invalid_token: "This registration link is not valid.",
  expired_token: "This registration link has expired. Ask the clinic for a new link.",
  revoked_token: "This registration link was revoked. Ask the clinic for a new link.",
  exhausted_token: "This registration link is no longer available. Ask the clinic for a new link.",
  clinic_unavailable: "This clinic is not accepting registrations right now.",
  form_unavailable: "This clinic's registration form is not available right now.",
};

export async function submitRegistrationAction(
  _previous: PublicSubmissionState,
  formData: FormData,
): Promise<PublicSubmissionState> {
  const token = formData.get("token");
  if (typeof token !== "string" || !token.trim()) {
    return {
      ...initialPublicSubmissionState,
      status: "error",
      message: "This registration link is not valid.",
    };
  }

  const parsed = publicSubmissionPayloadSchema.safeParse(parsePayload(formData.get("payload")));
  if (!parsed.success) {
    return {
      status: "error",
      message: "The form could not be read. Refresh the page and try again.",
    };
  }

  try {
    const fingerprint = await getRequestFingerprint();
    const result = await submitRegistration(token, parsed.data.answers, fingerprint);
    revalidatePath(`/c/${result.clinicSlug}/registration`);
    revalidatePath(`/c/${result.clinicSlug}/registration/${result.submissionId}`);
    return {
      status: "success",
      message: result.duplicateReviewRequired
        ? "Your information was submitted. The clinic will review it before your visit."
        : "Your information was submitted to the clinic.",
      submissionId: result.submissionId,
      patientCode: result.patientCode,
      duplicateReviewRequired: result.duplicateReviewRequired,
      clinicName: result.clinicName,
    };
  } catch (error) {
    if (error instanceof IntakeSubmissionError) {
      return {
        status: "error",
        message: TOKEN_MESSAGES[error.code] ?? error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    console.error("Public intake submission failed", error);
    return {
      status: "error",
      message: "Something went wrong while submitting the form. Please try again.",
    };
  }
}
