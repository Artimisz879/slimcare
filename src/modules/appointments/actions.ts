"use server";

import { revalidatePath } from "next/cache";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import type { AppointmentFormState } from "./form-state";
import { initialAppointmentFormState } from "./form-state";
import { appointmentCreateSchema, appointmentCancelSchema } from "./schemas";
import {
  AppointmentServiceError,
  cancelAppointment,
  createAppointment,
  rescheduleAppointment,
} from "./service";

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function failure(error: unknown): AppointmentFormState {
  if (error instanceof UnauthenticatedError) {
    return { status: "error", message: "Your session expired. Sign in again." };
  }
  if (error instanceof AppointmentServiceError) {
    return { status: "error", message: error.message };
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Appointment action failed", error);
  return { status: "error", message: "Something went wrong. Please try again." };
}

function revalidateAll(clinicSlug: string): void {
  revalidatePath(`/c/${clinicSlug}/appointments`);
  revalidatePath(`/c/${clinicSlug}/patients`);
  revalidatePath("/portal");
  revalidatePath("/portal/plan");
  revalidatePath("/portal/notifications");
}

export async function createAppointmentAction(
  _previous: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const parsed = appointmentCreateSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    patientId: formValue(formData, "patientId"),
    date: formValue(formData, "date"),
    time: formValue(formData, "time"),
    durationMinutes: formValue(formData, "durationMinutes") || "30",
    appointmentType: formValue(formData, "appointmentType") || "CONSULTATION",
    reason: formValue(formData, "reason"),
    location: formValue(formData, "location"),
  });

  if (!parsed.success) {
    return {
      ...initialAppointmentFormState,
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the appointment details.",
    };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    const { zonedWallTimeToUtc } = await import("./time");
    const start = zonedWallTimeToUtc(parsed.data.date, parsed.data.time, ctx.clinicTimezone);
    const end = new Date(start.getTime() + parsed.data.durationMinutes * 60 * 1000);
    await createAppointment(ctx, {
      patientId: parsed.data.patientId,
      scheduledStart: start,
      scheduledEnd: end,
      appointmentType: parsed.data.appointmentType,
      reason: parsed.data.reason || null,
      location: parsed.data.location || null,
    });
    revalidateAll(ctx.clinicSlug);
    return {
      status: "success",
      message: `Appointment booked for ${parsed.data.date} ${parsed.data.time}. The patient now sees it in My Plan.`,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function rescheduleAppointmentAction(
  _previous: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const parsed = appointmentCreateSchema
    .pick({ clinicSlug: true, date: true, time: true, durationMinutes: true })
    .safeParse({
      clinicSlug: formValue(formData, "clinicSlug"),
      date: formValue(formData, "date"),
      time: formValue(formData, "time"),
      durationMinutes: formValue(formData, "durationMinutes") || "30",
    });
  const appointmentId = formValue(formData, "appointmentId");
  if (!parsed.success || !appointmentId) {
    return {
      ...initialAppointmentFormState,
      status: "error",
      message: parsed.success ? "Missing appointment." : parsed.error.issues[0]?.message ?? "Check the details.",
    };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    const { zonedWallTimeToUtc } = await import("./time");
    const start = zonedWallTimeToUtc(parsed.data.date, parsed.data.time, ctx.clinicTimezone);
    const end = new Date(start.getTime() + parsed.data.durationMinutes * 60 * 1000);
    await rescheduleAppointment(ctx, appointmentId, start, end);
    revalidateAll(ctx.clinicSlug);
    return { status: "success", message: "Appointment moved. The patient has been notified in-app." };
  } catch (error) {
    return failure(error);
  }
}

export async function cancelAppointmentAction(
  _previous: AppointmentFormState,
  formData: FormData,
): Promise<AppointmentFormState> {
  const parsed = appointmentCancelSchema.safeParse({
    clinicSlug: formValue(formData, "clinicSlug"),
    appointmentId: formValue(formData, "appointmentId"),
    reason: formValue(formData, "reason"),
  });
  if (!parsed.success) {
    return {
      ...initialAppointmentFormState,
      status: "error",
      message: "Missing appointment.",
    };
  }

  try {
    const ctx = await requireTenant(parsed.data.clinicSlug);
    await cancelAppointment(ctx, parsed.data.appointmentId, parsed.data.reason || null);
    revalidateAll(ctx.clinicSlug);
    return { status: "success", message: "Appointment cancelled and the patient notified in-app." };
  } catch (error) {
    return failure(error);
  }
}
