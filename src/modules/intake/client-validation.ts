"use client";

import { z } from "zod";
import { FormFieldType } from "@/generated/prisma/enums";
import {
  parseDateOnly,
  parseOptions,
  parseValidationRules,
  todayDateOnly,
  type VersionFieldDefinition,
} from "./validation";

/**
 * Browser-side field validation. This is a usability layer only: the same
 * values are re-validated on the server against the pinned form version.
 */

function blank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function firstIssue(result: z.ZodSafeParseResult<unknown>): string | null {
  if (result.success) {
    return null;
  }
  return result.error.issues[0]?.message ?? "Enter a valid value.";
}

export function validateFieldWithZod(
  field: VersionFieldDefinition,
  raw: unknown,
  now: Date = new Date(),
): string | null {
  const rules = parseValidationRules(field.validation);
  const options = parseOptions(field.options);

  if (blank(raw)) {
    return field.required ? (field.fieldType === FormFieldType.CHECKBOX ? "Please confirm this to continue." : "This field is required.") : null;
  }

  switch (field.fieldType) {
    case FormFieldType.SHORT_TEXT:
    case FormFieldType.LONG_TEXT: {
      let schema = z.string().trim();
      if (rules.minLength !== undefined) {
        schema = schema.min(rules.minLength, `Enter at least ${rules.minLength} characters.`);
      }
      if (rules.maxLength !== undefined) {
        schema = schema.max(rules.maxLength, `Use at most ${rules.maxLength} characters.`);
      }
      if (rules.format === "email") {
        schema = schema.refine(
          (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
          "Enter a valid email address.",
        );
      }
      if (rules.format === "phone") {
        schema = schema.refine(
          (value) => /^[0-9+()\-\s]{6,40}$/.test(value),
          "Enter a valid phone number.",
        );
      }
      return firstIssue(schema.safeParse(raw));
    }

    case FormFieldType.NUMBER: {
      if (typeof raw === "number") {
        let schema = z.number().finite("Enter a valid number.");
        if (rules.min !== undefined) {
          schema = schema.min(rules.min, `Enter a value of at least ${rules.min}.`);
        }
        if (rules.max !== undefined) {
          schema = schema.max(rules.max, `Enter a value of ${rules.max} or less.`);
        }
        return firstIssue(schema.safeParse(raw));
      }
      const numeric = z
        .string()
        .trim()
        .refine((value) => value !== "" && Number.isFinite(Number(value)), "Enter a valid number.")
        .transform(Number)
        .refine(
          (value) => rules.min === undefined || value >= rules.min,
          `Enter a value of at least ${rules.min}.`,
        )
        .refine(
          (value) => rules.max === undefined || value <= rules.max,
          `Enter a value of ${rules.max} or less.`,
        );
      return firstIssue(numeric.safeParse(raw));
    }

    case FormFieldType.DATE: {
      const schema = z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
        .refine((value) => parseDateOnly(value) !== null, "Choose a valid date.")
        .refine(
          (value) => !rules.minDate || value >= rules.minDate,
          `Choose a date on or after ${rules.minDate}.`,
        )
        .refine((value) => {
          const maxDate = rules.maxDate === "today" ? todayDateOnly(now) : rules.maxDate;
          return !maxDate || value <= maxDate;
        }, rules.maxDate === "today" ? "Date of birth cannot be in the future." : "Choose an earlier date.");
      return firstIssue(schema.safeParse(raw));
    }

    case FormFieldType.DROPDOWN:
    case FormFieldType.SINGLE_SELECT: {
      const schema = z
        .string()
        .refine((value) => options.some((option) => option.value === value), "Choose one of the listed options.");
      return firstIssue(schema.safeParse(raw));
    }

    case FormFieldType.MULTI_SELECT: {
      const schema = z
        .array(z.string())
        .refine(
          (values) => values.every((value) => options.some((option) => option.value === value)),
          "Choose from the listed options.",
        )
        .refine(
          (values) => rules.minItems === undefined || values.length >= rules.minItems,
          `Choose at least ${rules.minItems} options.`,
        )
        .refine(
          (values) => rules.maxItems === undefined || values.length <= rules.maxItems,
          `Choose at most ${rules.maxItems} options.`,
        );
      return firstIssue(schema.safeParse(raw));
    }

    case FormFieldType.YES_NO:
      return firstIssue(z.boolean({ message: "Choose yes or no." }).safeParse(raw));

    case FormFieldType.CHECKBOX: {
      const schema = z
        .boolean({ message: "Please confirm this to continue." })
        .refine(
          (value) => (!field.required && !rules.mustBeTrue) || value === true,
          "Please confirm this to continue.",
        );
      return firstIssue(schema.safeParse(raw));
    }

    default:
      return "This question cannot be answered.";
  }
}

export function validateAllFields(
  fields: readonly VersionFieldDefinition[],
  answers: Record<string, unknown>,
  now: Date = new Date(),
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const error = validateFieldWithZod(field, answers[field.id], now);
    if (error) {
      errors[field.id] = error;
    }
  }
  return errors;
}

export function toSubmissionPayload(
  fields: readonly VersionFieldDefinition[],
  answers: Record<string, unknown>,
): Array<{ fieldId: string; value: unknown }> {
  return fields.flatMap((field) => {
    const raw = answers[field.id];
    if (blank(raw)) {
      return [];
    }
    if (field.fieldType === FormFieldType.NUMBER) {
      return [{ fieldId: field.id, value: typeof raw === "number" ? raw : Number(raw) }];
    }
    if (field.fieldType === FormFieldType.CHECKBOX || field.fieldType === FormFieldType.YES_NO) {
      return [{ fieldId: field.id, value: raw === true || raw === "true" }];
    }
    if (field.fieldType === FormFieldType.MULTI_SELECT) {
      return [{ fieldId: field.id, value: Array.isArray(raw) ? raw : [] }];
    }
    return [{ fieldId: field.id, value: typeof raw === "string" ? raw.trim() : raw }];
  });
}
