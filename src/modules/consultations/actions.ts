"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import {
  amendConsultationActionSchema,
  createConsultationActionSchema,
} from "./schemas";
import {
  initialConsultationFormState,
  type ConsultationFormState,
} from "./form-state";
import { amendConsultation, createConsultation } from "./service";

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function formValues(formData: FormData, key: string): string[] {
  return formData.getAll(key).map((value) => (typeof value === "string" ? value : ""));
}

function observationInputs(formData: FormData) {
  const types = formValues(formData, "observationType");
  const descriptions = formValues(formData, "observationDescription");
  const severities = formValues(formData, "observationSeverity");

  return descriptions
    .map((description, index) => ({
      observationType: types[index] || "OTHER",
      description,
      severity: severities[index] || "",
    }))
    .filter((observation) => observation.description.trim() !== "");
}

function fieldErrorsFrom(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

function failure(error: unknown): ConsultationFormState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Consultation action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

function revalidateConsultation(
  clinicSlug: string,
  patientId?: string,
  consultationId?: string,
): void {
  revalidatePath(`/c/${clinicSlug}/consultations`);
  if (patientId) {
    revalidatePath(`/c/${clinicSlug}/patients/${patientId}`);
  }
  if (consultationId) {
    revalidatePath(`/c/${clinicSlug}/consultations`);
  }
}

export async function createConsultationAction(
  _previous: ConsultationFormState,
  formData: FormData,
): Promise<ConsultationFormState> {
  const parsed = createConsultationActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    consultationDate: formValue(formData, "consultationDate"),
    clinicalNotes: formValue(formData, "clinicalNotes"),
    observations: observationInputs(formData),
    assessment: formValue(formData, "assessment"),
    plan: formValue(formData, "plan"),
    followUpRecommendation: formValue(formData, "followUpRecommendation"),
    followUpAt: formValue(formData, "followUpAt"),
  });

  if (!parsed.success) {
    return {
      ...initialConsultationFormState,
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    const created = await createConsultation(ctx, input);
    revalidateConsultation(ctx.clinicSlug, created.patientId, created.id);
    return {
      status: "success",
      message: `Consultation saved as version ${created.version}. The base record is now immutable.`,
      consultationId: created.id,
      patientId: created.patientId,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function amendConsultationAction(
  _previous: ConsultationFormState,
  formData: FormData,
): Promise<ConsultationFormState> {
  const parsed = amendConsultationActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    consultationId: formValue(formData, "consultationId"),
    amendmentReason: formValue(formData, "amendmentReason"),
    clinicalNotes: formValue(formData, "clinicalNotes"),
    observations: observationInputs(formData),
    assessment: formValue(formData, "assessment"),
    plan: formValue(formData, "plan"),
    followUpRecommendation: formValue(formData, "followUpRecommendation"),
    followUpAt: formValue(formData, "followUpAt"),
  });

  if (!parsed.success) {
    return {
      ...initialConsultationFormState,
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    const amended = await amendConsultation(ctx, input);
    revalidateConsultation(ctx.clinicSlug, amended.patientId, amended.id);
    return {
      status: "success",
      message: `Amendment saved as version ${amended.version}. Earlier revisions were left unchanged.`,
      consultationId: amended.id,
      patientId: amended.patientId,
    };
  } catch (error) {
    return failure(error);
  }
}
