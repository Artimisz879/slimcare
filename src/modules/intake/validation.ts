import { FormFieldType } from "@/generated/prisma/enums";

/**
 * Server-side answer validation against the frozen form-version definition.
 *
 * The browser sends only `{ fieldId, value }` and never supplies labels, types,
 * option sets or field keys. Unknown field ids, wrong types, out-of-range values
 * and missing required answers are rejected here, so a tampered payload cannot
 * create partial or mis-typed records (ARCHITECTURE §7.4).
 */

export interface VersionFieldDefinition {
  id: string;
  fieldKey: string;
  fieldType: FormFieldType;
  label: string;
  required: boolean;
  displayOrder: number;
  validation: unknown;
  options: unknown;
  sectionKey: string | null;
}

export interface SubmissionAnswerInput {
  fieldId: string;
  value: unknown;
}

export type AnswerValue = string | number | boolean | string[];

export interface ValidatedAnswer {
  field: VersionFieldDefinition;
  value: AnswerValue;
}

export type AnswerValidationResult =
  | { ok: true; answers: ValidatedAnswer[] }
  | { ok: false; fieldErrors: Record<string, string>; formError: string };

interface ValidationRules {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  format?: string;
  minDate?: string;
  maxDate?: string;
  minItems?: number;
  maxItems?: number;
  mustBeTrue?: boolean;
}

interface OptionDefinition {
  value: string;
  label: string;
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function parseValidationRules(raw: unknown): ValidationRules {
  const record = asRecord(raw);
  if (!record) {
    return {};
  }
  return {
    minLength: numberOrUndefined(record.minLength),
    maxLength: numberOrUndefined(record.maxLength),
    min: numberOrUndefined(record.min),
    max: numberOrUndefined(record.max),
    format: typeof record.format === "string" ? record.format : undefined,
    minDate: typeof record.minDate === "string" ? record.minDate : undefined,
    maxDate: typeof record.maxDate === "string" ? record.maxDate : undefined,
    minItems: numberOrUndefined(record.minItems),
    maxItems: numberOrUndefined(record.maxItems),
    mustBeTrue: record.mustBeTrue === true,
  };
}

export function parseOptions(raw: unknown): OptionDefinition[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((item) => {
    const record = asRecord(item);
    if (!record) {
      return [];
    }
    const value = typeof record.value === "string" ? record.value : null;
    const label = typeof record.label === "string" ? record.label : null;
    return value && label ? [{ value, label }] : [];
  });
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function parseDateOnly(value: string): Date | null {
  if (!DATE_ONLY.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function todayDateOnly(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function requiredMessage(field: VersionFieldDefinition): string {
  if (field.fieldType === FormFieldType.CHECKBOX) {
    return "Please confirm this to continue.";
  }
  return "This field is required.";
}

/**
 * Validates known fields and returns normalised values. Only fields that were
 * actually answered are returned; optional blanks are omitted rather than
 * stored as empty strings.
 */
export function validateAnswersAgainstVersion(
  fields: readonly VersionFieldDefinition[],
  answers: readonly SubmissionAnswerInput[],
  now: Date = new Date(),
): AnswerValidationResult {
  const fieldById = new Map(fields.map((field) => [field.id, field]));
  const fieldErrors: Record<string, string> = {};
  const valuesByFieldId = new Map<string, unknown>();

  for (const answer of answers) {
    const fieldId = typeof answer?.fieldId === "string" ? answer.fieldId : "";
    if (!fieldId || !fieldById.has(fieldId)) {
      return {
        ok: false,
        fieldErrors,
        formError:
          "This form could not be submitted because it contains a question that is not part of the current form. Refresh the page and try again.",
      };
    }
    if (valuesByFieldId.has(fieldId)) {
      return {
        ok: false,
        fieldErrors,
        formError: "This form contains the same answer twice. Refresh the page and try again.",
      };
    }
    valuesByFieldId.set(fieldId, answer.value);
  }

  const validated: ValidatedAnswer[] = [];

  for (const field of fields) {
    const raw = valuesByFieldId.get(field.id);
    const rules = parseValidationRules(field.validation);
    const options = parseOptions(field.options);

    if (field.fieldType === FormFieldType.SECTION_HEADING || field.fieldType === FormFieldType.DESCRIPTION) {
      if (!isBlank(raw)) {
        return {
          ok: false,
          fieldErrors,
          formError: "This form could not be submitted because of an invalid answer. Refresh the page and try again.",
        };
      }
      continue;
    }

    if (isBlank(raw)) {
      if (field.required) {
        fieldErrors[field.id] = requiredMessage(field);
      }
      continue;
    }

    switch (field.fieldType) {
      case FormFieldType.SHORT_TEXT:
      case FormFieldType.LONG_TEXT: {
        if (typeof raw !== "string") {
          fieldErrors[field.id] = "Enter a valid text value.";
          break;
        }
        const value = raw.trim();
        if (rules.minLength !== undefined && value.length < rules.minLength) {
          fieldErrors[field.id] = `Enter at least ${rules.minLength} characters.`;
          break;
        }
        if (rules.maxLength !== undefined && value.length > rules.maxLength) {
          fieldErrors[field.id] = `Use at most ${rules.maxLength} characters.`;
          break;
        }
        if (rules.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          fieldErrors[field.id] = "Enter a valid email address.";
          break;
        }
        if (rules.format === "phone" && !/^[0-9+()\-\s]{6,40}$/.test(value)) {
          fieldErrors[field.id] = "Enter a valid phone number.";
          break;
        }
        validated.push({ field, value });
        break;
      }

      case FormFieldType.NUMBER: {
        if (typeof raw !== "number" || !Number.isFinite(raw)) {
          fieldErrors[field.id] = "Enter a valid number.";
          break;
        }
        if (rules.min !== undefined && raw < rules.min) {
          fieldErrors[field.id] = `Enter a value of at least ${rules.min}.`;
          break;
        }
        if (rules.max !== undefined && raw > rules.max) {
          fieldErrors[field.id] = `Enter a value of ${rules.max} or less.`;
          break;
        }
        validated.push({ field, value: raw });
        break;
      }

      case FormFieldType.DATE: {
        if (typeof raw !== "string") {
          fieldErrors[field.id] = "Choose a valid date.";
          break;
        }
        const parsed = parseDateOnly(raw);
        if (!parsed) {
          fieldErrors[field.id] = "Choose a valid date.";
          break;
        }
        if (rules.minDate && raw < rules.minDate) {
          fieldErrors[field.id] = `Choose a date on or after ${rules.minDate}.`;
          break;
        }
        const maxDate = rules.maxDate === "today" ? todayDateOnly(now) : rules.maxDate;
        if (maxDate && raw > maxDate) {
          fieldErrors[field.id] =
            rules.maxDate === "today"
              ? "Date of birth cannot be in the future."
              : `Choose a date on or before ${maxDate}.`;
          break;
        }
        validated.push({ field, value: raw });
        break;
      }

      case FormFieldType.DROPDOWN:
      case FormFieldType.SINGLE_SELECT: {
        if (typeof raw !== "string" || !options.some((option) => option.value === raw)) {
          fieldErrors[field.id] = "Choose one of the listed options.";
          break;
        }
        validated.push({ field, value: raw });
        break;
      }

      case FormFieldType.MULTI_SELECT: {
        if (!Array.isArray(raw) || raw.some((item) => typeof item !== "string")) {
          fieldErrors[field.id] = "Choose from the listed options.";
          break;
        }
        const values = [...new Set(raw as string[])];
        if (values.some((item) => !options.some((option) => option.value === item))) {
          fieldErrors[field.id] = "Choose from the listed options.";
          break;
        }
        if (rules.minItems !== undefined && values.length < rules.minItems) {
          fieldErrors[field.id] = `Choose at least ${rules.minItems} options.`;
          break;
        }
        if (rules.maxItems !== undefined && values.length > rules.maxItems) {
          fieldErrors[field.id] = `Choose at most ${rules.maxItems} options.`;
          break;
        }
        validated.push({ field, value: values });
        break;
      }

      case FormFieldType.YES_NO: {
        if (typeof raw !== "boolean") {
          fieldErrors[field.id] = "Choose yes or no.";
          break;
        }
        validated.push({ field, value: raw });
        break;
      }

      case FormFieldType.CHECKBOX: {
        if (typeof raw !== "boolean") {
          fieldErrors[field.id] = "Please confirm this to continue.";
          break;
        }
        if (rules.mustBeTrue && raw !== true) {
          fieldErrors[field.id] = "Please confirm this to continue.";
          break;
        }
        if (field.required && raw !== true) {
          fieldErrors[field.id] = requiredMessage(field);
          break;
        }
        validated.push({ field, value: raw });
        break;
      }

      case FormFieldType.FILE_UPLOAD: {
        fieldErrors[field.id] = "File upload is not available on this form.";
        break;
      }

      default: {
        fieldErrors[field.id] = "This question cannot be answered.";
        break;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      formError: "Check the highlighted answers and try again.",
    };
  }

  return { ok: true, answers: validated };
}
