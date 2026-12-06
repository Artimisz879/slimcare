"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant, type TenantContext } from "@/lib/auth/guards";
import {
  createRegistrationToken,
  createStaff,
  revokeRegistrationToken,
  resetStaffPassword,
  setStaffStatus,
  updateClinicProfile,
} from "./service";
import {
  clinicProfileSchema,
  createStaffSchema,
  generateRegistrationTokenSchema,
  revokeRegistrationTokenSchema,
  updateStaffStatusSchema,
} from "./schemas";
import type {
  ClinicFormState,
  StaffPasswordResetState,
  RegistrationLinkState,
} from "./form-state";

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

async function tenantFromForm(formData: FormData): Promise<TenantContext> {
  return requireTenant(formValue(formData, "clinicSlug"));
}

function actionError(error: unknown): ClinicFormState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Clinic action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

export async function updateClinicProfileAction(
  _previous: ClinicFormState,
  formData: FormData,
): Promise<ClinicFormState> {
  const parsed = clinicProfileSchema.safeParse({
    name: formValue(formData, "name"),
    legalName: formValue(formData, "legalName"),
    registrationNo: formValue(formData, "registrationNo"),
    email: formValue(formData, "email"),
    phone: formValue(formData, "phone"),
    website: formValue(formData, "website"),
    addressLine1: formValue(formData, "addressLine1"),
    addressLine2: formValue(formData, "addressLine2"),
    city: formValue(formData, "city"),
    state: formValue(formData, "state"),
    postcode: formValue(formData, "postcode"),
    timezone: formValue(formData, "timezone"),
    brandColor: formValue(formData, "brandColor"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const ctx = await tenantFromForm(formData);
    await updateClinicProfile(ctx, ctx.clinicId, parsed.data);
    revalidatePath(`/c/${ctx.clinicSlug}/settings`);
    revalidatePath(`/c/${ctx.clinicSlug}`);
    return { status: "success", message: "Clinic profile updated." };
  } catch (error) {
    return actionError(error);
  }
}

export async function addStaffAction(
  _previous: ClinicFormState,
  formData: FormData,
): Promise<ClinicFormState> {
  const parsed = createStaffSchema.safeParse({
    fullName: formValue(formData, "fullName"),
    email: formValue(formData, "email"),
    password: formValue(formData, "password"),
    jobTitle: formValue(formData, "jobTitle"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const ctx = await tenantFromForm(formData);
    const result = await createStaff(ctx, parsed.data);
    if (!result.ok) {
      return { status: "error", message: result.message };
    }
    revalidatePath(`/c/${ctx.clinicSlug}/staff`);
    return {
      status: "success",
      message: `${result.staff.fullName} was added as ${result.staff.jobTitle ?? "a staff member"}.`,
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function setStaffStatusAction(
  _previous: ClinicFormState,
  formData: FormData,
): Promise<ClinicFormState> {
  const parsed = updateStaffStatusSchema.safeParse({
    membershipId: formValue(formData, "membershipId"),
    status: formValue(formData, "status"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid staff change request.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const ctx = await tenantFromForm(formData);
    await setStaffStatus(ctx, parsed.data);
    revalidatePath(`/c/${ctx.clinicSlug}/staff`);
    return {
      status: "success",
      message:
        parsed.data.status === "ACTIVE"
          ? "Staff access restored."
          : "Staff access suspended.",
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function createRegistrationTokenAction(
  _previous: RegistrationLinkState,
  formData: FormData,
): Promise<RegistrationLinkState> {
  const parsed = generateRegistrationTokenSchema.safeParse({
    label: formValue(formData, "label"),
    expiresInDays: formValue(formData, "expiresInDays"),
    maxUses: formValue(formData, "maxUses"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields and try again.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  try {
    const ctx = await tenantFromForm(formData);
    const link = await createRegistrationToken(ctx, parsed.data);
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
    return {
      status: "success",
      message: "Registration link created. Copy it now — the token is shown once.",
      link: {
        registrationUrl: link.registrationUrl,
        qrDataUrl: link.qrDataUrl,
        expiresAtLabel: link.expiresAtLabel,
      },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function revokeRegistrationTokenAction(
  _previous: ClinicFormState,
  formData: FormData,
): Promise<ClinicFormState> {
  const parsed = revokeRegistrationTokenSchema.safeParse({
    tokenId: formValue(formData, "tokenId"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid registration link." };
  }

  try {
    const ctx = await tenantFromForm(formData);
    await revokeRegistrationToken(ctx, parsed.data.tokenId);
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
    return { status: "success", message: "Registration link revoked." };
  } catch (error) {
    return actionError(error);
  }
}

export async function resetStaffPasswordAction(
  _previous: StaffPasswordResetState,
  formData: FormData,
): Promise<StaffPasswordResetState> {
  try {
    const ctx = await tenantFromForm(formData);
    const membershipId = formValue(formData, "membershipId");
    if (!membershipId) {
      return { status: "error", message: "Pick a staff member first." };
    }
    const result = await resetStaffPassword(ctx, { membershipId });
    revalidatePath(`/c/${ctx.clinicSlug}/staff`);
    return {
      status: "success",
      message: "Temporary password created. Share it directly and ask them to change it.",
      temporaryPassword: result.temporaryPassword,
    };
  } catch (error) {
    return actionError(error) as StaffPasswordResetState;
  }
}
