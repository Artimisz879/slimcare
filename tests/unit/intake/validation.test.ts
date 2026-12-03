import { describe, expect, it } from "vitest";
import { FormFieldType } from "@/generated/prisma/enums";
import {
  DEFAULT_FORM_DEFINITION,
  DEFAULT_FORM_FIELDS,
} from "@/modules/intake/default-form";
import {
  validateAnswersAgainstVersion,
  type VersionFieldDefinition,
} from "@/modules/intake/validation";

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

const fullName = field({
  id: "f-name",
  fieldKey: "full_name",
  label: "Full name",
  required: true,
  validation: { minLength: 2, maxLength: 120 },
});
const height = field({
  id: "f-height",
  fieldKey: "height_cm",
  label: "Height",
  fieldType: FormFieldType.NUMBER,
  required: true,
  validation: { min: 50, max: 250 },
});
const email = field({
  id: "f-email",
  fieldKey: "email",
  label: "Email",
  validation: { format: "email", maxLength: 254 },
});
const gender = field({
  id: "f-gender",
  fieldKey: "gender",
  label: "Gender",
  fieldType: FormFieldType.SINGLE_SELECT,
  required: true,
  options: [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
  ],
});
const dob = field({
  id: "f-dob",
  fieldKey: "date_of_birth",
  label: "Date of birth",
  fieldType: FormFieldType.DATE,
  required: true,
  validation: { maxDate: "today", minDate: "1900-01-01" },
});
const consent = field({
  id: "f-consent",
  fieldKey: "privacy_consent",
  label: "Consent",
  fieldType: FormFieldType.CHECKBOX,
  required: true,
  validation: { mustBeTrue: true },
  sectionKey: "consent",
});
const notes = field({
  id: "f-notes",
  fieldKey: "notes",
  label: "Notes",
  fieldType: FormFieldType.LONG_TEXT,
  validation: { maxLength: 100 },
});
const interests = field({
  id: "f-interests",
  fieldKey: "interests",
  label: "Interests",
  fieldType: FormFieldType.MULTI_SELECT,
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
});

const fields = [fullName, height, email, gender, dob, consent, notes, interests];

function validAnswers() {
  return [
    { fieldId: fullName.id, value: "  Siti Aminah  " },
    { fieldId: height.id, value: 165.5 },
    { fieldId: gender.id, value: "female" },
    { fieldId: dob.id, value: "1990-01-01" },
    { fieldId: consent.id, value: true },
  ];
}

describe("validateAnswersAgainstVersion", () => {
  it("returns normalised values for a valid payload", () => {
    const result = validateAnswersAgainstVersion(fields, validAnswers());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.answers.find((answer) => answer.field.fieldKey === "full_name")?.value).toBe(
        "Siti Aminah",
      );
      expect(result.answers.find((answer) => answer.field.fieldKey === "height_cm")?.value).toBe(
        165.5,
      );
    }
  });

  it("rejects an unknown field id rather than trusting the client", () => {
    const result = validateAnswersAgainstVersion(fields, [
      ...validAnswers(),
      { fieldId: "not-a-version-field", value: "x" },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.formError).toContain("not part of the current form");
    }
  });

  it("rejects a wrong type for a number field", () => {
    const answers = validAnswers().map((answer) =>
      answer.fieldId === height.id ? { fieldId: height.id, value: "175" } : answer,
    );
    const result = validateAnswersAgainstVersion(fields, answers);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors[height.id]).toBe("Enter a valid number.");
    }
  });

  it("rejects a missing required answer", () => {
    const result = validateAnswersAgainstVersion(
      fields,
      validAnswers().filter((answer) => answer.fieldId !== fullName.id),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors[fullName.id]).toBe("This field is required.");
    }
  });

  it("rejects an unconfirmed required checkbox", () => {
    const answers = validAnswers().map((answer) =>
      answer.fieldId === consent.id ? { fieldId: consent.id, value: false } : answer,
    );
    const result = validateAnswersAgainstVersion(fields, answers);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors[consent.id]).toBe("Please confirm this to continue.");
    }
  });

  it("rejects out-of-range numbers, invalid options and invalid dates", () => {
    const outOfRange = validateAnswersAgainstVersion(
      fields,
      validAnswers().map((answer) =>
        answer.fieldId === height.id ? { fieldId: height.id, value: 400 } : answer,
      ),
    );
    expect(outOfRange.ok).toBe(false);

    const invalidOption = validateAnswersAgainstVersion(
      fields,
      validAnswers().map((answer) =>
        answer.fieldId === gender.id ? { fieldId: gender.id, value: "unknown" } : answer,
      ),
    );
    expect(invalidOption.ok).toBe(false);

    const invalidDate = validateAnswersAgainstVersion(
      fields,
      validAnswers().map((answer) =>
        answer.fieldId === dob.id ? { fieldId: dob.id, value: "1990-02-31" } : answer,
      ),
    );
    expect(invalidDate.ok).toBe(false);
  });

  it("rejects a future date against the pinned max date", () => {
    const result = validateAnswersAgainstVersion(
      fields,
      validAnswers().map((answer) =>
        answer.fieldId === dob.id ? { fieldId: dob.id, value: "2999-01-01" } : answer,
      ),
      new Date("2026-12-03T00:00:00.000Z"),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors[dob.id]).toContain("future");
    }
  });

  it("rejects duplicate answers and invalid multi-select values", () => {
    const duplicate = validateAnswersAgainstVersion(fields, [
      ...validAnswers(),
      { fieldId: fullName.id, value: "Another name" },
    ]);
    expect(duplicate.ok).toBe(false);

    const badMulti = validateAnswersAgainstVersion(fields, [
      ...validAnswers(),
      { fieldId: interests.id, value: ["a", "z"] },
    ]);
    expect(badMulti.ok).toBe(false);
  });

  it("omits blank optional fields instead of storing empty strings", () => {
    const result = validateAnswersAgainstVersion(fields, [
      ...validAnswers(),
      { fieldId: notes.id, value: "   " },
      { fieldId: email.id, value: "" },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.answers.some((answer) => answer.field.fieldKey === "notes")).toBe(false);
      expect(result.answers.some((answer) => answer.field.fieldKey === "email")).toBe(false);
    }
  });

  it("keeps the default form definition complete and consent-bearing", () => {
    expect(DEFAULT_FORM_DEFINITION.sections.map((section) => section.key)).toEqual([
      "personal",
      "measurements",
      "medical",
      "additional",
      "consent",
    ]);
    const keys = DEFAULT_FORM_FIELDS.map((entry) => entry.fieldKey);
    expect(keys).toContain("id_type");
    expect(keys).toContain("id_number");
    expect(keys).toContain("pregnancy_status");
    expect(keys).toContain("privacy_consent");
    expect(new Set(keys).size).toBe(keys.length);

    const consentField = DEFAULT_FORM_FIELDS.find(
      (entry) => entry.fieldKey === "privacy_consent",
    );
    expect(consentField?.fieldType).toBe(FormFieldType.CHECKBOX);
    expect(consentField?.validation).toEqual({ mustBeTrue: true });
    expect(DEFAULT_FORM_DEFINITION.consent.noticeVersion).toBeTruthy();
    expect(DEFAULT_FORM_DEFINITION.consent.text.length).toBeGreaterThan(80);

    // Versioning guarantee: every field belongs to a declared section.
    const sectionKeys = new Set(DEFAULT_FORM_DEFINITION.sections.map((section) => section.key));
    for (const entry of DEFAULT_FORM_FIELDS) {
      expect(sectionKeys.has(entry.sectionKey)).toBe(true);
    }
  });
});
