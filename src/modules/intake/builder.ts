import { z } from "zod";
import { FormFieldType } from "@/generated/prisma/enums";
import type {
  ConsentNotice,
  FieldDefinition,
  FieldValidation,
  SectionDefinition,
} from "./form-types";

/**
 * Pure intake form builder model.
 *
 * The browser edits sections and fields as a flat document, then serialises it
 * into the validated payload accepted by the server actions. Field keys are
 * generated once and kept stable across saves so a draft can be published
 * without rewriting anything that a historical submission could refer to.
 */

export const BUILDER_FIELD_TYPES = [
  "short_text",
  "long_text",
  "number",
  "date",
  "dropdown",
  "radio",
  "checkbox_group",
  "yes_no",
  "checkbox",
  "file",
] as const;

export type BuilderFieldType = (typeof BUILDER_FIELD_TYPES)[number];

export const BUILDER_FIELD_TYPE_LABELS: Record<BuilderFieldType, string> = {
  short_text: "Short text",
  long_text: "Long text",
  number: "Number",
  date: "Date",
  dropdown: "Dropdown",
  radio: "Radio choices",
  checkbox_group: "Checkbox group",
  yes_no: "Yes / No",
  checkbox: "Checkbox (single consent)",
  file: "File upload (Phase 8)",
};

export const BUILDER_TO_PRISMA: Record<BuilderFieldType, FormFieldType> = {
  short_text: FormFieldType.SHORT_TEXT,
  long_text: FormFieldType.LONG_TEXT,
  number: FormFieldType.NUMBER,
  date: FormFieldType.DATE,
  dropdown: FormFieldType.DROPDOWN,
  radio: FormFieldType.SINGLE_SELECT,
  checkbox_group: FormFieldType.MULTI_SELECT,
  yes_no: FormFieldType.YES_NO,
  checkbox: FormFieldType.CHECKBOX,
  file: FormFieldType.FILE_UPLOAD,
};

const PRISMA_TO_BUILDER: Partial<Record<FormFieldType, BuilderFieldType>> = {
  [FormFieldType.SHORT_TEXT]: "short_text",
  [FormFieldType.LONG_TEXT]: "long_text",
  [FormFieldType.NUMBER]: "number",
  [FormFieldType.DATE]: "date",
  [FormFieldType.DROPDOWN]: "dropdown",
  [FormFieldType.SINGLE_SELECT]: "radio",
  [FormFieldType.MULTI_SELECT]: "checkbox_group",
  [FormFieldType.YES_NO]: "yes_no",
  [FormFieldType.CHECKBOX]: "checkbox",
  [FormFieldType.FILE_UPLOAD]: "file",
};

export function builderTypeForPrisma(
  type: FormFieldType,
): BuilderFieldType | null {
  return PRISMA_TO_BUILDER[type] ?? null;
}

export function hasOptions(type: BuilderFieldType): boolean {
  return type === "dropdown" || type === "radio" || type === "checkbox_group";
}

export interface BuilderOption {
  value: string;
  label: string;
}

export interface BuilderField {
  /** Stable client-side identifier; never persisted. */
  key: string;
  fieldKey: string;
  fieldType: BuilderFieldType;
  label: string;
  description: string;
  placeholder: string;
  required: boolean;
  sectionKey: string;
  min: string;
  max: string;
  minLength: string;
  maxLength: string;
  format?: "" | "email" | "phone";
  options: BuilderOption[];
  isSensitive: boolean;
}

export interface BuilderSection {
  key: string;
  title: string;
  description: string;
}

export interface BuilderFormState {
  name: string;
  title: string;
  description: string;
  sections: BuilderSection[];
  consent: ConsentNotice;
  fields: BuilderField[];
}

const fieldKeySchema = z
  .string()
  .trim()
  .min(1, "Field key is required.")
  .max(64, "Field key is too long.")
  .regex(
    /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single underscores.",
  );

const sectionKeySchema = z
  .string()
  .trim()
  .min(1, "Section key is required.")
  .max(64, "Section key is too long.")
  .regex(
    /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single underscores.",
  );

const optionSchema = z.object({
  value: z
    .string()
    .trim()
    .min(1, "Option value is required.")
    .max(80, "Option value is too long.")
    .regex(
      /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/,
      "Use lowercase letters, numbers, underscores or hyphens.",
    ),
  label: z
    .string()
    .trim()
    .min(1, "Option label is required.")
    .max(160, "Option label is too long."),
});

const validationSchema = z.object({
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  minLength: z.number().int().min(0).max(10_000).optional(),
  maxLength: z.number().int().min(0).max(10_000).optional(),
  format: z.enum(["email", "phone"]).optional(),
  minDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date.")
    .optional(),
  maxDate: z
    .union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date."),
      z.literal("today"),
    ])
    .optional(),
});

const fieldPayloadSchema = z.object({
  fieldKey: fieldKeySchema,
  fieldType: z.enum(BUILDER_FIELD_TYPES),
  label: z
    .string()
    .trim()
    .min(1, "Field label is required.")
    .max(300, "Field label is too long."),
  description: z.string().trim().max(600).optional().default(""),
  placeholder: z.string().trim().max(160).optional().default(""),
  required: z.boolean(),
  sectionKey: sectionKeySchema,
  validation: validationSchema.optional().default({}),
  options: z.array(optionSchema).max(60).optional().default([]),
  isSensitive: z.boolean().optional().default(false),
});

const sectionPayloadSchema = z.object({
  key: sectionKeySchema,
  title: z
    .string()
    .trim()
    .min(1, "Section title is required.")
    .max(120, "Section title is too long."),
  description: z.string().trim().max(600).optional().default(""),
});

const consentPayloadSchema = z.object({
  noticeVersion: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  purpose: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(4_000),
});

export const builderFormPayloadSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Form name is required.")
      .max(120, "Form name is too long."),
    title: z
      .string()
      .trim()
      .min(1, "Form heading is required.")
      .max(160, "Form heading is too long."),
    description: z.string().trim().max(1_000).optional().default(""),
    sections: z
      .array(sectionPayloadSchema)
      .min(1, "Add at least one section.")
      .max(30, "Use at most 30 sections."),
    consent: consentPayloadSchema,
    fields: z
      .array(fieldPayloadSchema)
      .min(1, "Add at least one field.")
      .max(120, "Use at most 120 fields."),
  })
  .superRefine((value, ctx) => {
    const sectionKeys = new Set<string>();
    for (const [index, section] of value.sections.entries()) {
      if (sectionKeys.has(section.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["sections", index, "key"],
          message: "Section keys must be unique.",
        });
      }
      sectionKeys.add(section.key);
    }

    const fieldKeys = new Set<string>();
    for (const [index, field] of value.fields.entries()) {
      if (fieldKeys.has(field.fieldKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "fieldKey"],
          message: "Field keys must be unique.",
        });
      }
      fieldKeys.add(field.fieldKey);

      if (!sectionKeys.has(field.sectionKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "sectionKey"],
          message: "Choose a section that exists.",
        });
      }

      if (hasOptions(field.fieldType)) {
        if (field.options.length < 1) {
          ctx.addIssue({
            code: "custom",
            path: ["fields", index, "options"],
            message: "Add at least one option.",
          });
        }
        const values = new Set<string>();
        for (const [optionIndex, option] of field.options.entries()) {
          if (values.has(option.value)) {
            ctx.addIssue({
              code: "custom",
              path: ["fields", index, "options", optionIndex, "value"],
              message: "Option values must be unique.",
            });
          }
          values.add(option.value);
        }
      }

      if (
        field.validation.min !== undefined &&
        field.validation.max !== undefined &&
        field.validation.min > field.validation.max
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "validation", "min"],
          message: "Minimum cannot be greater than maximum.",
        });
      }
      if (
        field.validation.minLength !== undefined &&
        field.validation.maxLength !== undefined &&
        field.validation.minLength > field.validation.maxLength
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "validation", "minLength"],
          message: "Minimum length cannot be greater than maximum length.",
        });
      }
    }
  });

export type BuilderFormPayload = z.infer<typeof builderFormPayloadSchema>;

export function slugifyKey(value: string, fallback = "field"): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .slice(0, 60);

  const candidate = slug || fallback;
  return /^[a-z]/.test(candidate) ? candidate : `field_${candidate}`;
}

function uniqueKey(candidate: string, used: Set<string>): string {
  let key = candidate;
  let suffix = 2;
  while (used.has(key)) {
    key = `${candidate}_${suffix}`;
    suffix += 1;
  }
  used.add(key);
  return key;
}

function numberFromInput(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeOptions(options: readonly BuilderOption[]): BuilderOption[] {
  const used = new Set<string>();
  const result: BuilderOption[] = [];
  for (const option of options) {
    const label = option.label.trim();
    if (!label) {
      continue;
    }
    const value = uniqueKey(
      option.value.trim() || slugifyKey(label, "option"),
      used,
    );
    result.push({ value, label });
  }
  return result;
}

/**
 * Serialises the editor state into the wire payload. Blank or duplicate field
 * keys are rewritten deterministically so the result always satisfies
 * `builderFormPayloadSchema`.
 */
export function serializeBuilderState(
  state: BuilderFormState,
): BuilderFormPayload {
  const usedFieldKeys = new Set<string>();
  const fields = state.fields.map((field) => {
    const proposed = field.fieldKey.trim() || slugifyKey(field.label, "field");
    const fieldKey = uniqueKey(proposed, usedFieldKeys);
    const validation: Record<string, number | string> = {};
    if (field.fieldType === "number") {
      const min = numberFromInput(field.min);
      const max = numberFromInput(field.max);
      if (min !== undefined) validation.min = min;
      if (max !== undefined) validation.max = max;
    } else if (field.fieldType === "short_text" || field.fieldType === "long_text") {
      const minLength = numberFromInput(field.minLength);
      const maxLength = numberFromInput(field.maxLength);
      if (minLength !== undefined) validation.minLength = minLength;
      if (maxLength !== undefined) validation.maxLength = maxLength;
      if (field.format) validation.format = field.format;
    } else if (field.fieldType === "date") {
      if (field.min.trim()) validation.minDate = field.min.trim();
      if (field.max.trim()) validation.maxDate = field.max.trim();
    }

    return {
      fieldKey,
      fieldType: field.fieldType,
      label: field.label.trim(),
      description: field.description.trim(),
      placeholder: field.placeholder.trim(),
      required: field.required,
      sectionKey: field.sectionKey,
      validation,
      options: hasOptions(field.fieldType)
        ? normalizeOptions(field.options)
        : [],
      isSensitive: field.isSensitive,
    };
  });

  return {
    name: state.name.trim(),
    title: state.title.trim(),
    description: state.description.trim(),
    sections: state.sections.map((section) => ({
      key: section.key,
      title: section.title.trim(),
      description: section.description.trim(),
    })),
    consent: {
      noticeVersion: state.consent.noticeVersion.trim(),
      title: state.consent.title.trim(),
      purpose: state.consent.purpose.trim(),
      text: state.consent.text.trim(),
    },
    fields,
  };
}

export function validateBuilderState(state: BuilderFormState): {
  ok: boolean;
  payload?: BuilderFormPayload;
  message?: string;
  fieldErrors: Record<string, string>;
} {
  const payload = serializeBuilderState(state);
  const parsed = builderFormPayloadSchema.safeParse(payload);
  if (parsed.success) {
    return { ok: true, payload: parsed.data, fieldErrors: {} };
  }
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.map(String).join(".");
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return {
    ok: false,
    fieldErrors,
    message: parsed.error.issues[0]?.message ?? "Check the form and try again.",
  };
}

/**
 * Additional rules that only apply when publishing. Drafts may be incomplete
 * so staff can save work in progress.
 */
export function publishReadinessIssues(
  payload: BuilderFormPayload,
): string[] {
  const issues: string[] = [];

  const nameField = payload.fields.find(
    (field) =>
      field.fieldKey === "full_name" && field.fieldType === "short_text",
  );
  if (!nameField) {
    issues.push(
      "Add a short text field with the key \"full_name\" so registration can create a patient record.",
    );
  }

  const requiredFile = payload.fields.find(
    (field) => field.fieldType === "file" && field.required,
  );
  if (requiredFile) {
    issues.push(
      "File upload fields must be optional until Phase 8 storage is enabled.",
    );
  }

  const consentFields = payload.fields.filter(
    (field) => field.fieldType === "checkbox" && field.required,
  );
  if (consentFields.length === 0) {
    issues.push(
      "Add at least one required checkbox for the patient privacy consent.",
    );
  }

  return issues;
}

export interface BuilderVersionFieldInput {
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
}

function parseValidation(raw: unknown): FieldValidation {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const record = raw as Record<string, unknown>;
  const result: FieldValidation = {};
  if (typeof record.min === "number") result.min = record.min;
  if (typeof record.max === "number") result.max = record.max;
  if (typeof record.minLength === "number") result.minLength = record.minLength;
  if (typeof record.maxLength === "number") result.maxLength = record.maxLength;
  if (record.format === "email" || record.format === "phone") {
    result.format = record.format;
  }
  if (typeof record.minDate === "string") result.minDate = record.minDate;
  if (typeof record.maxDate === "string") result.maxDate = record.maxDate;
  if (record.mustBeTrue === true) result.mustBeTrue = true;
  return result;
}

function parseOptionList(raw: unknown): BuilderOption[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return [];
    }
    const record = item as Record<string, unknown>;
    return typeof record.value === "string" && typeof record.label === "string"
      ? [{ value: record.value, label: record.label }]
      : [];
  });
}

export function builderStateFromVersion(input: {
  name: string;
  title: string;
  description: string | null;
  sections: SectionDefinition[];
  consent: ConsentNotice;
  fields: BuilderVersionFieldInput[];
}): BuilderFormState {
  const mappedFields: BuilderField[] = [];
  for (const field of input.fields) {
    const fieldType = builderTypeForPrisma(field.fieldType);
    if (!fieldType) {
      continue;
    }
    const validation = parseValidation(field.validation);
    mappedFields.push({
      key: field.fieldKey,
      fieldKey: field.fieldKey,
      fieldType,
      label: field.label,
      description: field.description ?? "",
      placeholder: field.placeholder ?? "",
      required: field.required,
      sectionKey: field.sectionKey ?? input.sections[0]?.key ?? "general",
      min:
        validation.min !== undefined
          ? String(validation.min)
          : validation.minDate ?? "",
      max:
        validation.max !== undefined
          ? String(validation.max)
          : validation.maxDate ?? "",
      minLength:
        validation.minLength !== undefined ? String(validation.minLength) : "",
      maxLength:
        validation.maxLength !== undefined ? String(validation.maxLength) : "",
      format: validation.format ?? "",
      options: parseOptionList(field.options),
      isSensitive: field.isSensitive,
    });
  }

  const sections: BuilderSection[] =
    input.sections.length > 0
      ? input.sections.map((section) => ({
          key: section.key,
          title: section.title,
          description: section.description ?? "",
        }))
      : deriveSections(mappedFields);

  return {
    name: input.name,
    title: input.title,
    description: input.description ?? "",
    sections,
    consent: { ...input.consent },
    fields: mappedFields,
  };
}

function deriveSections(fields: readonly BuilderField[]): BuilderSection[] {
  const seen = new Set<string>();
  const sections: BuilderSection[] = [];
  for (const field of fields) {
    if (!seen.has(field.sectionKey)) {
      seen.add(field.sectionKey);
      sections.push({
        key: field.sectionKey,
        title: field.sectionKey
          .split(/[_-]/g)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" "),
        description: "",
      });
    }
  }
  return sections.length > 0
    ? sections
    : [{ key: "general", title: "General", description: "" }];
}

/** Converts a validated payload back into the definition used for checksums. */
export function builderPayloadToDefinition(
  formName: string,
  payload: BuilderFormPayload,
): {
  name: string;
  title: string;
  description: string;
  sections: SectionDefinition[];
  consent: ConsentNotice;
  fields: FieldDefinition[];
} {
  return {
    name: formName,
    title: payload.title,
    description: payload.description,
    sections: payload.sections.map((section) => ({
      key: section.key,
      title: section.title,
      description: section.description || undefined,
    })),
    consent: payload.consent,
    fields: payload.fields.map((field, index) => ({
      fieldKey: field.fieldKey,
      fieldType: BUILDER_TO_PRISMA[field.fieldType],
      label: field.label,
      description: field.description || undefined,
      placeholder: field.placeholder || undefined,
      required: field.required,
      displayOrder: (index + 1) * 10,
      validation:
        Object.keys(field.validation).length > 0
          ? (field.validation as FieldValidation)
          : undefined,
      options: hasOptions(field.fieldType) ? field.options : undefined,
      sectionKey: field.sectionKey,
      isSensitive: field.isSensitive,
    })),
  };
}
