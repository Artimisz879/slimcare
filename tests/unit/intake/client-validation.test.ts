import { describe, expect, it } from "vitest";
import { FormFieldType } from "@/generated/prisma/enums";
import {
  toSubmissionPayload,
  validateFieldWithZod,
} from "@/modules/intake/client-validation";
import type { VersionFieldDefinition } from "@/modules/intake/validation";

function field(
  overrides: Partial<VersionFieldDefinition> & Pick<VersionFieldDefinition, "id" | "fieldKey">,
): VersionFieldDefinition {
  return {
    fieldType: FormFieldType.SHORT_TEXT,
    label: overrides.fieldKey,
    required: false,
    displayOrder: 0,
    validation: null,
    options: null,
    sectionKey: "personal",
    ...overrides,
  };
}

describe("client field validation (Zod)", () => {
  it("validates required text, email and ranges inline", () => {
    const name = field({ id: "name", fieldKey: "full_name", required: true });
    expect(validateFieldWithZod(name, "")).toBe("This field is required.");
    expect(validateFieldWithZod(name, "Siti")).toBeNull();

    const email = field({
      id: "email",
      fieldKey: "email",
      validation: { format: "email" },
    });
    expect(validateFieldWithZod(email, "not-an-email")).toBe("Enter a valid email address.");
    expect(validateFieldWithZod(email, "siti@example.test")).toBeNull();

    const height = field({
      id: "height",
      fieldKey: "height_cm",
      fieldType: FormFieldType.NUMBER,
      required: true,
      validation: { min: 50, max: 250 },
    });
    expect(validateFieldWithZod(height, "170")).toBeNull();
    expect(validateFieldWithZod(height, "400")).toContain("250");
  });

  it("requires the privacy checkbox to be confirmed", () => {
    const consent = field({
      id: "consent",
      fieldKey: "privacy_consent",
      fieldType: FormFieldType.CHECKBOX,
      required: true,
      validation: { mustBeTrue: true },
    });
    expect(validateFieldWithZod(consent, false)).toBe("Please confirm this to continue.");
    expect(validateFieldWithZod(consent, true)).toBeNull();
  });

  it("converts the browser values into typed submission payload values", () => {
    const fields = [
      field({ id: "name", fieldKey: "full_name", required: true }),
      field({
        id: "height",
        fieldKey: "height_cm",
        fieldType: FormFieldType.NUMBER,
      }),
      field({
        id: "consent",
        fieldKey: "privacy_consent",
        fieldType: FormFieldType.CHECKBOX,
      }),
      field({ id: "blank", fieldKey: "notes" }),
    ];
    const payload = toSubmissionPayload(fields, {
      name: " Siti ",
      height: "170.5",
      consent: true,
    });
    expect(payload).toEqual([
      { fieldId: "name", value: "Siti" },
      { fieldId: "height", value: 170.5 },
      { fieldId: "consent", value: true },
    ]);
  });
});
