"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import { initialProgressFormState, type ProgressFormState } from "./form-state";
import { recordMeasurementActionSchema } from "./schemas";
import { ProgressServiceError, recordMeasurement } from "./service";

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

function failure(error: unknown): ProgressFormState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (error instanceof ProgressServiceError) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.fieldErrors,
    };
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Progress action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

export async function recordMeasurementAction(
  _previous: ProgressFormState,
  formData: FormData,
): Promise<ProgressFormState> {
  const parsed = recordMeasurementActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    measuredAt: formValue(formData, "measuredAt"),
    weight: formValue(formData, "weight"),
    weightUnit: formValue(formData, "weightUnit") || "kg",
    height: formValue(formData, "height"),
    heightUnit: formValue(formData, "heightUnit") || "cm",
    waistCm: formValue(formData, "waistCm"),
    systolic: formValue(formData, "systolic"),
    diastolic: formValue(formData, "diastolic"),
    note: formValue(formData, "note"),
  });

  if (!parsed.success) {
    return {
      ...initialProgressFormState,
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, patientId, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    const created = await recordMeasurement(ctx, patientId, input);
    revalidatePath(`/c/${ctx.clinicSlug}/patients/${patientId}`);
    revalidatePath(`/c/${ctx.clinicSlug}/progress`);
    return {
      status: "success",
      message: created.bmi
        ? `Measurement recorded. Calculated BMI: ${created.bmi.toFixed(2)} kg/m².`
        : "Measurement recorded.",
      measurementId: created.id,
    };
  } catch (error) {
    return failure(error);
  }
}
