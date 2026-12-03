import prisma from "@/lib/database";
import { Prisma } from "@/generated/prisma/client";
import {
  FormFieldType,
  FormVersionStatus,
  IntakeFormStatus,
  Permission,
} from "@/generated/prisma/enums";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { requirePermission, type TenantContext } from "@/lib/auth/guards";
import {
  BUILDER_TO_PRISMA,
  builderPayloadToDefinition,
  builderStateFromVersion,
  publishReadinessIssues,
  type BuilderFormPayload,
  type BuilderFormState,
  type BuilderVersionFieldInput,
} from "./builder";
import {
  DEFAULT_CONSENT_NOTICE,
  DEFAULT_FORM_DEFINITION,
  canonicalFormChecksum,
  parseFormSettings,
  type ConsentNotice,
  type SectionDefinition,
} from "./default-form";

/**
 * Intake form builder use cases.
 *
 * Drafts are ordinary `intake_form_versions` rows with status `draft`. The
 * database trigger only freezes versions after publication, so saving a draft
 * replaces its field rows safely. Publishing flips the draft to `published`,
 * records a checksum and repoints the form; the previous published version is
 * never touched again.
 */

export class FormBuilderValidationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(issues[0] ?? "The form is not ready to publish.");
    this.name = "FormBuilderValidationError";
    this.issues = issues;
  }
}

export interface BuilderVersionSummary {
  id: string;
  versionNo: number;
  updatedAt: Date;
  fieldCount: number;
}

export interface FormBuilderData {
  form: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    isDefault: boolean;
    updatedAt: Date;
    submissionCount: number;
  };
  draftVersion: BuilderVersionSummary | null;
  publishedVersion: BuilderVersionSummary | null;
  nextVersionNo: number;
  editingVersionNo: number;
  editingSource: "draft" | "published";
  state: BuilderFormState;
}

export interface FormPreviewData {
  formId: string;
  formName: string;
  formVersionId: string;
  versionNo: number;
  fromDraft: boolean;
  title: string;
  description: string | null;
  sections: SectionDefinition[];
  consent: ConsentNotice;
  fields: Array<{
    id: string;
    fieldKey: string;
    fieldType: FormFieldType;
    label: string;
    description: string | null;
    placeholder: string | null;
    required: boolean;
    displayOrder: number;
    validation: unknown;
    options: unknown;
    sectionKey: string | null;
  }>;
}

const versionInclude = {
  include: {
    fields: { orderBy: { displayOrder: "asc" as const } },
  },
} as const;

function settingsFrom(
  raw: unknown,
): { sections: SectionDefinition[]; consent: ConsentNotice } {
  const parsed = parseFormSettings(raw);
  return {
    sections: parsed.sections,
    consent: parsed.consent ?? DEFAULT_CONSENT_NOTICE,
  };
}

function toBuilderInputs(
  fields: ReadonlyArray<{
    fieldKey: string;
    fieldType: FormFieldType;
    label: string;
    description: string | null;
    placeholder: string | null;
    required: boolean;
    validation: unknown;
    options: unknown;
    sectionKey: string | null;
    isSensitive: boolean;
  }>,
): BuilderVersionFieldInput[] {
  return fields.map((field) => ({
    fieldKey: field.fieldKey,
    fieldType: field.fieldType,
    label: field.label,
    description: field.description,
    placeholder: field.placeholder,
    required: field.required,
    validation: field.validation,
    options: field.options,
    sectionKey: field.sectionKey,
    isSensitive: field.isSensitive,
  }));
}

function validationJson(payload: BuilderFormPayload["fields"][number]) {
  return Object.keys(payload.validation).length > 0
    ? (payload.validation as Prisma.InputJsonValue)
    : undefined;
}

function optionsJson(payload: BuilderFormPayload["fields"][number]) {
  return payload.options.length > 0
    ? (payload.options as unknown as Prisma.InputJsonValue)
    : undefined;
}

function fieldRows(
  clinicId: string,
  versionId: string,
  payload: BuilderFormPayload,
) {
  return payload.fields.map((field, index) => ({
    clinicId,
    versionId,
    fieldKey: field.fieldKey,
    fieldType: BUILDER_TO_PRISMA[field.fieldType],
    label: field.label,
    description: field.description || null,
    placeholder: field.placeholder || null,
    required: field.required,
    displayOrder: (index + 1) * 10,
    validation: validationJson(field),
    options: optionsJson(field),
    sectionKey: field.sectionKey,
    isSensitive: field.isSensitive,
  }));
}

function settingsJson(payload: BuilderFormPayload): Prisma.InputJsonValue {
  return {
    seededDefault: false,
    sections: payload.sections,
    consent: payload.consent,
  } as unknown as Prisma.InputJsonValue;
}

async function lockForm(
  tx: Prisma.TransactionClient,
  clinicId: string,
  formId: string,
): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM intake_forms
    WHERE id = ${formId}::uuid
      AND clinic_id = ${clinicId}::uuid
      AND deleted_at IS NULL
    FOR UPDATE
  `;
  if (!rows[0]) {
    throw new NotFoundError("Intake form not found.");
  }
}

async function uniqueFormName(
  tx: Prisma.TransactionClient,
  clinicId: string,
  desired: string,
): Promise<string> {
  const base = desired.trim().slice(0, 110) || "Intake form";
  let candidate = base;
  let suffix = 2;
  for (;;) {
    const existing = await tx.intakeForm.findFirst({
      where: { clinicId, name: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    candidate = `${base} (${suffix})`;
    suffix += 1;
  }
}

async function seedDefaultFields(
  tx: Prisma.TransactionClient,
  clinicId: string,
  versionId: string,
): Promise<void> {
  await tx.intakeFormField.createMany({
    data: DEFAULT_FORM_DEFINITION.fields.map((field) => ({
      clinicId,
      versionId,
      fieldKey: field.fieldKey,
      fieldType: field.fieldType,
      label: field.label,
      description: field.description ?? null,
      placeholder: field.placeholder ?? null,
      required: field.required,
      displayOrder: field.displayOrder,
      validation: field.validation
        ? (field.validation as Prisma.InputJsonValue)
        : undefined,
      options: field.options
        ? (field.options as unknown as Prisma.InputJsonValue)
        : undefined,
      sectionKey: field.sectionKey,
      isSensitive: field.isSensitive ?? false,
    })),
  });
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

export async function getFormBuilderData(
  ctx: TenantContext,
  formId: string,
): Promise<FormBuilderData> {
  requirePermission(ctx, Permission.INTAKE_READ);

  const [clinic, form, latestVersion] = await Promise.all([
    prisma.clinic.findUnique({
      where: { id: ctx.clinicId },
      select: { defaultIntakeFormId: true },
    }),
    prisma.intakeForm.findFirst({
      where: { id: formId, clinicId: ctx.clinicId, deletedAt: null },
      include: {
        draftVersion: versionInclude,
        publishedVersion: versionInclude,
        _count: { select: { submissions: true } },
      },
    }),
    prisma.intakeFormVersion.findFirst({
      where: { formId, clinicId: ctx.clinicId },
      orderBy: { versionNo: "desc" },
      select: { versionNo: true },
    }),
  ]);

  if (!form) {
    throw new NotFoundError("Intake form not found.");
  }

  const source = form.draftVersion ?? form.publishedVersion;
  if (!source) {
    throw new NotFoundError("This form has no editable version.");
  }

  const settings = settingsFrom(source.settings);
  const editingSource = form.draftVersion ? "draft" : "published";
  const state = builderStateFromVersion({
    name: form.name,
    title: source.title,
    description: source.description,
    sections: settings.sections,
    consent: settings.consent,
    fields: toBuilderInputs(source.fields),
  });

  return {
    form: {
      id: form.id,
      name: form.name,
      description: form.description,
      status: form.status,
      isDefault: clinic?.defaultIntakeFormId === form.id,
      updatedAt: form.updatedAt,
      submissionCount: form._count.submissions,
    },
    draftVersion: form.draftVersion
      ? {
          id: form.draftVersion.id,
          versionNo: form.draftVersion.versionNo,
          updatedAt: form.draftVersion.updatedAt,
          fieldCount: form.draftVersion.fields.length,
        }
      : null,
    publishedVersion: form.publishedVersion
      ? {
          id: form.publishedVersion.id,
          versionNo: form.publishedVersion.versionNo,
          updatedAt: form.publishedVersion.updatedAt,
          fieldCount: form.publishedVersion.fields.length,
        }
      : null,
    nextVersionNo: (latestVersion?.versionNo ?? 0) + 1,
    editingVersionNo: source.versionNo,
    editingSource,
    state,
  };
}

export async function getFormPreviewData(
  ctx: TenantContext,
  formId: string,
): Promise<FormPreviewData> {
  requirePermission(ctx, Permission.INTAKE_READ);

  const form = await prisma.intakeForm.findFirst({
    where: { id: formId, clinicId: ctx.clinicId, deletedAt: null },
    include: {
      draftVersion: versionInclude,
      publishedVersion: versionInclude,
    },
  });
  if (!form) {
    throw new NotFoundError("Intake form not found.");
  }

  const source = form.draftVersion ?? form.publishedVersion;
  if (!source) {
    throw new NotFoundError("This form has no version to preview.");
  }
  const settings = settingsFrom(source.settings);

  return {
    formId: form.id,
    formName: form.name,
    formVersionId: source.id,
    versionNo: source.versionNo,
    fromDraft: Boolean(form.draftVersion),
    title: source.title,
    description: source.description,
    sections: settings.sections,
    consent: settings.consent,
    fields: source.fields.map((field) => ({
      id: field.id,
      fieldKey: field.fieldKey,
      fieldType: field.fieldType,
      label: field.label,
      description: field.description,
      placeholder: field.placeholder,
      required: field.required,
      displayOrder: field.displayOrder,
      validation: field.validation,
      options: field.options,
      sectionKey: field.sectionKey,
    })),
  };
}

// ---------------------------------------------------------------------------
// Draft save / publish
// ---------------------------------------------------------------------------

interface DraftPersistResult {
  versionId: string;
  versionNo: number;
}

async function persistDraft(
  tx: Prisma.TransactionClient,
  ctx: TenantContext,
  formId: string,
  payload: BuilderFormPayload,
): Promise<DraftPersistResult> {
  await lockForm(tx, ctx.clinicId, formId);

  const form = await tx.intakeForm.findUnique({
    where: { id: formId },
    include: { draftVersion: true, publishedVersion: true },
  });
  if (!form) {
    throw new NotFoundError("Intake form not found.");
  }

  const nameTaken = await tx.intakeForm.findFirst({
    where: {
      clinicId: ctx.clinicId,
      name: payload.name,
      id: { not: formId },
    },
    select: { id: true },
  });
  if (nameTaken) {
    throw new FormBuilderValidationError([
      "Another intake form already uses that name.",
    ]);
  }

  const latest = await tx.intakeFormVersion.findFirst({
    where: { formId },
    orderBy: { versionNo: "desc" },
    select: { versionNo: true },
  });

  let draft = form.draftVersion;
  if (!draft || draft.status !== FormVersionStatus.DRAFT) {
    draft = await tx.intakeFormVersion.create({
      data: {
        clinicId: ctx.clinicId,
        formId,
        versionNo: (latest?.versionNo ?? 0) + 1,
        status: FormVersionStatus.DRAFT,
        title: payload.title,
        description: payload.description || null,
        settings: settingsJson(payload),
        checksum: null,
        createdById: ctx.userId,
      },
    });
  }

  await tx.intakeFormVersion.update({
    where: { id: draft.id },
    data: {
      title: payload.title,
      description: payload.description || null,
      settings: settingsJson(payload),
      checksum: null,
    },
  });

  // Draft fields are mutable by design (the immutable-history trigger only
  // protects published versions). Replacing them keeps ordering and removal
  // semantics simple and deterministic.
  await tx.intakeFormField.deleteMany({ where: { versionId: draft.id } });
  await tx.intakeFormField.createMany({
    data: fieldRows(ctx.clinicId, draft.id, payload),
  });

  await tx.intakeForm.update({
    where: { id: formId },
    data: {
      name: payload.name,
      description: payload.description || null,
      draftVersionId: draft.id,
      status: form.publishedVersion
        ? form.status
        : IntakeFormStatus.DRAFT,
      updatedAt: new Date(),
    },
  });

  return { versionId: draft.id, versionNo: draft.versionNo };
}

export async function saveFormDraft(
  ctx: TenantContext,
  formId: string,
  payload: BuilderFormPayload,
): Promise<{ versionNo: number }> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  return prisma.$transaction(
    async (tx) => {
      const result = await persistDraft(tx, ctx, formId, payload);
      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorUserId: ctx.userId,
          action: "intake.form.draft_saved",
          entityType: "intake_form",
          entityId: formId,
          summary: `Intake form draft v${result.versionNo} saved`,
          changes: {
            versionNo: result.versionNo,
            fieldCount: payload.fields.length,
            sectionCount: payload.sections.length,
          },
          requestId: ctx.requestId,
        },
      });
      return { versionNo: result.versionNo };
    },
    { timeout: 20_000 },
  );
}

export async function publishFormVersion(
  ctx: TenantContext,
  formId: string,
  payload: BuilderFormPayload,
): Promise<{ versionNo: number; checksum: string }> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  const issues = publishReadinessIssues(payload);
  if (issues.length > 0) {
    throw new FormBuilderValidationError(issues);
  }

  return prisma.$transaction(
    async (tx) => {
      const persisted = await persistDraft(tx, ctx, formId, payload);
      const definition = builderPayloadToDefinition(payload.name, payload);
      const checksum = canonicalFormChecksum(definition);
      const now = new Date();

      await tx.intakeFormVersion.update({
        where: { id: persisted.versionId },
        data: {
          status: FormVersionStatus.PUBLISHED,
          checksum,
          publishedAt: now,
          publishedById: ctx.userId,
          updatedAt: now,
        },
      });

      const updated = await tx.intakeForm.update({
        where: { id: formId },
        data: {
          status: IntakeFormStatus.PUBLISHED,
          publishedVersionId: persisted.versionId,
          draftVersionId: null,
          updatedAt: now,
        },
        select: { publishedVersionId: true },
      });

      // A clinic with no default form adopts the first form it publishes.
      const clinic = await tx.clinic.findUnique({
        where: { id: ctx.clinicId },
        select: { defaultIntakeFormId: true },
      });
      if (!clinic?.defaultIntakeFormId) {
        await tx.clinic.update({
          where: { id: ctx.clinicId },
          data: { defaultIntakeFormId: formId },
        });
      }

      await tx.auditLog.create({
        data: {
          clinicId: ctx.clinicId,
          actorUserId: ctx.userId,
          action: "intake.form.version_published",
          entityType: "intake_form",
          entityId: formId,
          summary: `Intake form v${persisted.versionNo} published`,
          changes: {
            versionNo: persisted.versionNo,
            versionId: persisted.versionId,
            publishedVersionId: updated.publishedVersionId,
            fieldCount: payload.fields.length,
            checksum,
          },
          requestId: ctx.requestId,
        },
      });

      return { versionNo: persisted.versionNo, checksum };
    },
    { timeout: 20_000 },
  );
}

// ---------------------------------------------------------------------------
// Create / duplicate / disable / default
// ---------------------------------------------------------------------------

export async function createIntakeForm(
  ctx: TenantContext,
  input: { name: string },
): Promise<{ formId: string }> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  return prisma.$transaction(async (tx) => {
    const name = await uniqueFormName(tx, ctx.clinicId, input.name);
    const form = await tx.intakeForm.create({
      data: {
        clinicId: ctx.clinicId,
        name,
        description: DEFAULT_FORM_DEFINITION.description,
        status: IntakeFormStatus.DRAFT,
        isTemplate: false,
        createdById: ctx.userId,
      },
    });

    const settings = {
      seededDefault: false,
      sections: DEFAULT_FORM_DEFINITION.sections,
      consent: DEFAULT_FORM_DEFINITION.consent,
    } as unknown as Prisma.InputJsonValue;

    const version = await tx.intakeFormVersion.create({
      data: {
        clinicId: ctx.clinicId,
        formId: form.id,
        versionNo: 1,
        status: FormVersionStatus.DRAFT,
        title: name,
        description: DEFAULT_FORM_DEFINITION.description,
        settings,
        createdById: ctx.userId,
      },
    });

    await seedDefaultFields(tx, ctx.clinicId, version.id);
    await tx.intakeForm.update({
      where: { id: form.id },
      data: { draftVersionId: version.id },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.form.created",
        entityType: "intake_form",
        entityId: form.id,
        summary: `Intake form "${name}" created as a draft`,
        changes: { versionNo: 1 },
        requestId: ctx.requestId,
      },
    });

    return { formId: form.id };
  });
}

export async function duplicateIntakeForm(
  ctx: TenantContext,
  sourceFormId: string,
): Promise<{ formId: string }> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  return prisma.$transaction(async (tx) => {
    const source = await tx.intakeForm.findFirst({
      where: {
        id: sourceFormId,
        clinicId: ctx.clinicId,
        deletedAt: null,
      },
      include: {
        draftVersion: versionInclude,
        publishedVersion: versionInclude,
      },
    });
    if (!source) {
      throw new NotFoundError("Intake form not found.");
    }
    const sourceVersion = source.draftVersion ?? source.publishedVersion;
    if (!sourceVersion) {
      throw new NotFoundError("This form has no version to copy.");
    }

    const name = await uniqueFormName(
      tx,
      ctx.clinicId,
      `${source.name} (copy)`,
    );
    const form = await tx.intakeForm.create({
      data: {
        clinicId: ctx.clinicId,
        name,
        description: source.description,
        status: IntakeFormStatus.DRAFT,
        isTemplate: false,
        createdById: ctx.userId,
      },
    });

    const version = await tx.intakeFormVersion.create({
      data: {
        clinicId: ctx.clinicId,
        formId: form.id,
        versionNo: 1,
        status: FormVersionStatus.DRAFT,
        title: sourceVersion.title,
        description: sourceVersion.description,
        settings: sourceVersion.settings ?? undefined,
        checksum: null,
        createdById: ctx.userId,
      },
    });

    await tx.intakeFormField.createMany({
      data: sourceVersion.fields.map((field) => ({
        clinicId: ctx.clinicId,
        versionId: version.id,
        fieldKey: field.fieldKey,
        fieldType: field.fieldType,
        label: field.label,
        description: field.description,
        placeholder: field.placeholder,
        required: field.required,
        displayOrder: field.displayOrder,
        validation: field.validation ?? undefined,
        options: field.options ?? undefined,
        visibility: field.visibility ?? undefined,
        sectionKey: field.sectionKey,
        isSensitive: field.isSensitive,
      })),
    });

    await tx.intakeForm.update({
      where: { id: form.id },
      data: { draftVersionId: version.id },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.form.duplicated",
        entityType: "intake_form",
        entityId: form.id,
        summary: `Intake form duplicated from "${source.name}"`,
        changes: { sourceFormId, sourceVersionNo: sourceVersion.versionNo },
        requestId: ctx.requestId,
      },
    });

    return { formId: form.id };
  });
}

export async function disableIntakeForm(
  ctx: TenantContext,
  formId: string,
): Promise<void> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  const form = await prisma.intakeForm.findFirst({
    where: { id: formId, clinicId: ctx.clinicId, deletedAt: null },
    select: { id: true, name: true, status: true },
  });
  if (!form) {
    throw new NotFoundError("Intake form not found.");
  }
  if (form.status === IntakeFormStatus.RETIRED) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.intakeForm.update({
      where: { id: form.id },
      data: { status: IntakeFormStatus.RETIRED, updatedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.form.disabled",
        entityType: "intake_form",
        entityId: form.id,
        summary: `Intake form "${form.name}" disabled`,
        changes: { previousStatus: form.status },
        requestId: ctx.requestId,
      },
    });
  });
}

export async function setDefaultIntakeForm(
  ctx: TenantContext,
  formId: string,
): Promise<void> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  const form = await prisma.intakeForm.findFirst({
    where: { id: formId, clinicId: ctx.clinicId, deletedAt: null },
    select: {
      id: true,
      name: true,
      status: true,
      publishedVersionId: true,
    },
  });
  if (!form) {
    throw new NotFoundError("Intake form not found.");
  }
  if (
    form.status !== IntakeFormStatus.PUBLISHED ||
    !form.publishedVersionId
  ) {
    throw new ForbiddenError(
      "Publish this form before making it the registration form.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.clinic.update({
      where: { id: ctx.clinicId },
      data: { defaultIntakeFormId: form.id },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "intake.form.set_default",
        entityType: "intake_form",
        entityId: form.id,
        summary: `Intake form "${form.name}" selected for registration`,
        changes: { formId: form.id },
        requestId: ctx.requestId,
      },
    });
  });
}
