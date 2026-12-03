"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { requireTenant } from "@/lib/auth/guards";
import { builderFormPayloadSchema } from "./builder";
import {
  FormBuilderValidationError,
  createIntakeForm,
  disableIntakeForm,
  duplicateIntakeForm,
  publishFormVersion,
  saveFormDraft,
  setDefaultIntakeForm,
} from "./builder-service";
import {
  initialFormBuilderActionState,
  type FormBuilderActionState,
} from "./form-state";

function value(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw : "";
}

const formIdSchema = z.string().uuid("Invalid intake form.");

function parsePayload(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw.length > 400_000) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function failure(error: unknown): FormBuilderActionState {
  if (error instanceof UnauthenticatedError) {
    redirect("/login");
  }
  if (error instanceof FormBuilderValidationError) {
    return {
      status: "error",
      message: error.message,
      issues: error.issues,
    };
  }
  if (isAuthError(error)) {
    return { status: "error", message: error.message };
  }
  console.error("Intake form builder action failed", error);
  return {
    status: "error",
    message: "Something went wrong. Please try again.",
  };
}

function validateBuilderPayload(
  formData: FormData,
): ReturnType<typeof builderFormPayloadSchema.safeParse> {
  return builderFormPayloadSchema.safeParse(parsePayload(formData.get("payload")));
}

function firstIssueMessage(
  parsed: ReturnType<typeof builderFormPayloadSchema.safeParse>,
): string {
  return parsed.success
    ? "Check the form and try again."
    : parsed.error.issues[0]?.message ?? "Check the form and try again.";
}

export async function saveFormDraftAction(
  _previous: FormBuilderActionState,
  formData: FormData,
): Promise<FormBuilderActionState> {
  const formId = formIdSchema.safeParse(value(formData, "formId"));
  if (!formId.success) {
    return { ...initialFormBuilderActionState, status: "error", message: "Invalid intake form." };
  }
  const parsed = validateBuilderPayload(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: firstIssueMessage(parsed),
    };
  }

  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    const result = await saveFormDraft(ctx, formId.data, parsed.data);
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
    revalidatePath(`/c/${ctx.clinicSlug}/forms/${formId.data}`);
    revalidatePath(`/c/${ctx.clinicSlug}/forms/${formId.data}/preview`);
    return {
      status: "success",
      message: `Draft v${result.versionNo} saved. Published versions and existing submissions were not touched.`,
      versionNo: result.versionNo,
    };
  } catch (error) {
    return failure(error);
  }
}

export async function publishFormAction(
  _previous: FormBuilderActionState,
  formData: FormData,
): Promise<FormBuilderActionState> {
  const formId = formIdSchema.safeParse(value(formData, "formId"));
  if (!formId.success) {
    return { ...initialFormBuilderActionState, status: "error", message: "Invalid intake form." };
  }
  const parsed = validateBuilderPayload(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: firstIssueMessage(parsed),
    };
  }

  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    const result = await publishFormVersion(ctx, formId.data, parsed.data);
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
    revalidatePath(`/c/${ctx.clinicSlug}/forms/${formId.data}`);
    revalidatePath(`/c/${ctx.clinicSlug}/forms/${formId.data}/preview`);
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
    return {
      status: "success",
      message: `Version ${result.versionNo} published. It is now the latest published version; earlier versions and their submissions remain unchanged.`,
      versionNo: result.versionNo,
    };
  } catch (error) {
    return failure(error);
  }
}

const createFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Form name is required.")
    .max(120, "Form name is too long."),
});

export async function createIntakeFormAction(
  _previous: FormBuilderActionState,
  formData: FormData,
): Promise<FormBuilderActionState> {
  const parsed = createFormSchema.safeParse({
    name: value(formData, "name"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the form name.",
    };
  }

  let createdId: string | null = null;
  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    const created = await createIntakeForm(ctx, parsed.data);
    createdId = created.formId;
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
  } catch (error) {
    return failure(error);
  }

  if (createdId) {
    redirect(`/c/${value(formData, "clinicSlug")}/forms/${createdId}`);
  }
  return initialFormBuilderActionState;
}

export async function duplicateIntakeFormAction(
  formData: FormData,
): Promise<void> {
  const formId = formIdSchema.safeParse(value(formData, "formId"));
  if (!formId.success) {
    return;
  }
  let createdId: string | null = null;
  let slug = "";
  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    slug = ctx.clinicSlug;
    const created = await duplicateIntakeForm(ctx, formId.data);
    createdId = created.formId;
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
  } catch (error) {
    console.error("Duplicate intake form failed", error);
    return;
  }
  if (createdId) {
    redirect(`/c/${slug}/forms/${createdId}`);
  }
}

export async function disableIntakeFormAction(
  formData: FormData,
): Promise<void> {
  const formId = formIdSchema.safeParse(value(formData, "formId"));
  if (!formId.success) {
    return;
  }
  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    await disableIntakeForm(ctx, formId.data);
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
    revalidatePath(`/c/${ctx.clinicSlug}/forms/${formId.data}`);
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
  } catch (error) {
    console.error("Disable intake form failed", error);
  }
}

export async function setDefaultIntakeFormAction(
  formData: FormData,
): Promise<void> {
  const formId = formIdSchema.safeParse(value(formData, "formId"));
  if (!formId.success) {
    return;
  }
  try {
    const ctx = await requireTenant(value(formData, "clinicSlug"));
    await setDefaultIntakeForm(ctx, formId.data);
    revalidatePath(`/c/${ctx.clinicSlug}/forms`);
    revalidatePath(`/c/${ctx.clinicSlug}/registration`);
  } catch (error) {
    console.error("Set default intake form failed", error);
  }
}
