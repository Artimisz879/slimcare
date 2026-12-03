"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import {
  allergyActionSchema,
  archiveMedicalRecordSchema,
  archivePatientActionSchema,
  createPatientActionSchema,
  medicalHistoryActionSchema,
  medicationActionSchema,
  updatePersonalInfoActionSchema,
} from "./schemas";
import { initialPatientFormState, type PatientFormState } from "./form-state";
import {
  addAllergy,
  addMedicalHistory,
  addMedication,
  archiveAllergy,
  archiveMedicalHistory,
  archiveMedication,
  archivePatient,
  createPatient,
  PatientServiceError,
  updatePatientPersonalInfo,
} from "./service";

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function checkboxValue(formData: FormData, key: string, fallback: boolean): boolean {
  const value = formData.get(key);
  if (value === null) {
    return fallback;
  }
  return value === "on" || value === "true";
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

const CREATE_FIELD_KEYS: Record<string, string> = {
  fullName: "full_name",
  idType: "id_type",
  idNumber: "id_number",
  dateOfBirth: "date_of_birth",
  gender: "gender",
  phone: "phone",
  email: "email",
  addressLine1: "address_line1",
  addressLine2: "address_line2",
  city: "city",
  state: "state",
  postcode: "postcode",
  preferredLanguage: "preferredLanguage",
};

function createFieldErrorsFrom(error: ZodError): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [key, message] of Object.entries(fieldErrorsFrom(error))) {
    mapped[CREATE_FIELD_KEYS[key] ?? key] = message;
  }
  return mapped;
}

function failure(error: unknown): PatientFormState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (error instanceof PatientServiceError) {
    return {
      status: "error",
      message: error.message,
      fieldErrors: error.fieldErrors,
    };
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Patient action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

function revalidatePatient(
  clinicSlug: string,
  patientId?: string,
): void {
  revalidatePath(`/c/${clinicSlug}/patients`);
  if (patientId) {
    revalidatePath(`/c/${clinicSlug}/patients/${patientId}`);
  }
}

export async function createPatientAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = createPatientActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    fullName: formValue(formData, "fullName"),
    idType: formValue(formData, "idType"),
    idNumber: formValue(formData, "idNumber"),
    dateOfBirth: formValue(formData, "dateOfBirth"),
    gender: formValue(formData, "gender"),
    phone: formValue(formData, "phone"),
    email: formValue(formData, "email"),
    addressLine1: formValue(formData, "addressLine1"),
    addressLine2: formValue(formData, "addressLine2"),
    city: formValue(formData, "city"),
    state: formValue(formData, "state"),
    postcode: formValue(formData, "postcode"),
    preferredLanguage: formValue(formData, "preferredLanguage"),
  });

  if (!parsed.success) {
    return {
      ...initialPatientFormState,
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: createFieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    const created = await createPatient(ctx, input);
    revalidatePatient(ctx.clinicSlug, created.id);
    return {
      status: "success",
      message: `Patient ${created.patientCode} created.`,
      patientId: created.id,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function updatePersonalInfoAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = updatePersonalInfoActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    fullName: formValue(formData, "fullName"),
    idType: formValue(formData, "idType"),
    idNumber: formValue(formData, "idNumber"),
    dateOfBirth: formValue(formData, "dateOfBirth"),
    gender: formValue(formData, "gender"),
    phone: formValue(formData, "phone"),
    email: formValue(formData, "email"),
    addressLine1: formValue(formData, "addressLine1"),
    addressLine2: formValue(formData, "addressLine2"),
    city: formValue(formData, "city"),
    state: formValue(formData, "state"),
    postcode: formValue(formData, "postcode"),
    preferredLanguage: formValue(formData, "preferredLanguage"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, patientId, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    await updatePatientPersonalInfo(ctx, patientId, input);
    revalidatePatient(ctx.clinicSlug, patientId);
    return { status: "success", message: "Personal information updated." };
  } catch (error) {
    return failure(error);
  }
}

export async function archivePatientAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = archivePatientActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    reason: formValue(formData, "reason"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the reason and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await archivePatient(ctx, parsed.data.patientId, parsed.data.reason);
    revalidatePatient(ctx.clinicSlug, parsed.data.patientId);
    return {
      status: "success",
      message: "Patient archived. The record is hidden from the default directory.",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function addMedicalHistoryAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = medicalHistoryActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    category: formValue(formData, "category"),
    title: formValue(formData, "title"),
    details: formValue(formData, "details"),
    onsetDate: formValue(formData, "onsetDate"),
    isCurrent: checkboxValue(formData, "isCurrent", true),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, patientId, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    await addMedicalHistory(ctx, patientId, input);
    revalidatePatient(ctx.clinicSlug, patientId);
    return { status: "success", message: "Medical history item added." };
  } catch (error) {
    return failure(error);
  }
}

export async function archiveMedicalHistoryAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = archiveMedicalRecordSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    recordId: formValue(formData, "recordId"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid medical history item." };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await archiveMedicalHistory(ctx, parsed.data.patientId, parsed.data.recordId);
    revalidatePatient(ctx.clinicSlug, parsed.data.patientId);
    return { status: "success", message: "Medical history item removed." };
  } catch (error) {
    return failure(error);
  }
}

export async function addAllergyAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = allergyActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    allergen: formValue(formData, "allergen"),
    reaction: formValue(formData, "reaction"),
    severity: formValue(formData, "severity"),
    notedAt: formValue(formData, "notedAt"),
    notes: formValue(formData, "notes"),
    isActive: checkboxValue(formData, "isActive", true),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, patientId, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    await addAllergy(ctx, patientId, input);
    revalidatePatient(ctx.clinicSlug, patientId);
    return { status: "success", message: "Allergy added." };
  } catch (error) {
    return failure(error);
  }
}

export async function archiveAllergyAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = archiveMedicalRecordSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    recordId: formValue(formData, "recordId"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid allergy record." };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await archiveAllergy(ctx, parsed.data.patientId, parsed.data.recordId);
    revalidatePatient(ctx.clinicSlug, parsed.data.patientId);
    return { status: "success", message: "Allergy removed." };
  } catch (error) {
    return failure(error);
  }
}

export async function addMedicationAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = medicationActionSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    name: formValue(formData, "name"),
    dosage: formValue(formData, "dosage"),
    frequency: formValue(formData, "frequency"),
    route: formValue(formData, "route"),
    startedAt: formValue(formData, "startedAt"),
    endedAt: formValue(formData, "endedAt"),
    isCurrent: checkboxValue(formData, "isCurrent", true),
    notes: formValue(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const { clinicSlug, patientId, ...input } = parsed.data;
    const ctx = await requireTenant(clinicSlug);
    await addMedication(ctx, patientId, input);
    revalidatePatient(ctx.clinicSlug, patientId);
    return { status: "success", message: "Medication added." };
  } catch (error) {
    return failure(error);
  }
}

export async function archiveMedicationAction(
  _previous: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const parsed = archiveMedicalRecordSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    recordId: formValue(formData, "recordId"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid medication record." };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await archiveMedication(ctx, parsed.data.patientId, parsed.data.recordId);
    revalidatePatient(ctx.clinicSlug, parsed.data.patientId);
    return { status: "success", message: "Medication removed." };
  } catch (error) {
    return failure(error);
  }
}
