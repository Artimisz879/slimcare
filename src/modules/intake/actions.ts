"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import { duplicateDecisionSchema, setSubmissionStatusSchema } from "./schemas";
import { initialIntakeReviewState, type IntakeReviewState } from "./form-state";
import { resolveDuplicate, setSubmissionReviewStatus } from "./service";

function value(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw : "";
}

function failure(error: unknown): IntakeReviewState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Intake review action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

export async function setSubmissionStatusAction(
  _previous: IntakeReviewState,
  formData: FormData,
): Promise<IntakeReviewState> {
  const parsed = setSubmissionStatusSchema.safeParse({
    clinicSlug: value(formData, "clinicSlug"),
    submissionId: value(formData, "submissionId"),
    status: value(formData, "status"),
  });
  if (!parsed.success) {
    return { ...initialIntakeReviewState, status: "error", message: "Invalid review action." };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await setSubmissionReviewStatus(ctx, {
      submissionId: parsed.data.submissionId,
      status: parsed.data.status,
    });
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
    revalidatePath(`/c/${ctx.clinicSlug}/registration/${parsed.data.submissionId}`);
    return { status: "success", message: "Submission status updated." };
  } catch (error) {
    return failure(error);
  }
}

export async function resolveDuplicateAction(
  _previous: IntakeReviewState,
  formData: FormData,
): Promise<IntakeReviewState> {
  const parsed = duplicateDecisionSchema.safeParse({
    clinicSlug: value(formData, "clinicSlug"),
    submissionId: value(formData, "submissionId"),
    decision: value(formData, "decision"),
  });
  if (!parsed.success) {
    return { ...initialIntakeReviewState, status: "error", message: "Invalid duplicate decision." };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await resolveDuplicate(ctx, {
      submissionId: parsed.data.submissionId,
      decision: parsed.data.decision,
    });
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
    revalidatePath(`/c/${ctx.clinicSlug}/registration/${parsed.data.submissionId}`);
    return {
      status: "success",
      message:
        parsed.data.decision === "link_existing"
          ? "Submission linked to the existing patient."
          : "A new patient record was created from this submission.",
    };
  } catch (error) {
    return failure(error);
  }
}
