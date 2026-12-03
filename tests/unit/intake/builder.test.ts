import { describe, expect, it } from "vitest";
import { FormFieldType } from "@/generated/prisma/enums";
import {
  BUILDER_FIELD_TYPE_LABELS,
  builderFormPayloadSchema,
  builderPayloadToDefinition,
  builderStateFromVersion,
  hasOptions,
  publishReadinessIssues,
  serializeBuilderState,
  slugifyKey,
  validateBuilderState,
  type BuilderFormState,
} from "@/modules/intake/builder";

function baseState(): BuilderFormState {
  return {
    name: "Custom intake",
    title: "Custom intake",
    description: "Synthetic builder test",
    sections: [{ key: "personal", title: "About you", description: "" }],
    consent: {
      noticeVersion: "test-v1",
      title: "Privacy notice",
      purpose: "Registration",
      text: "Synthetic consent text.",
    },
    fields: [
      {
        key: "field-1",
        fieldKey: "full_name",
        fieldType: "short_text",
        label: "Full name",
        description: "",
        placeholder: "",
        required: true,
        sectionKey: "personal",
        min: "2",
        max: "",
        minLength: "2",
        maxLength: "120",
        options: [],
        isSensitive: false,
      },
      {
        key: "field-2",
        fieldKey: "",
        fieldType: "checkbox",
        label: "I consent to treatment",
        description: "",
        placeholder: "",
        required: true,
        sectionKey: "personal",
        min: "",
        max: "",
        minLength: "",
        maxLength: "",
        options: [],
        isSensitive: false,
      },
    ],
  };
}

describe("intake form builder serialization", () => {
  it("does not pull Node-only modules into the client-safe builder", () => {
    expect(BUILDER_FIELD_TYPE_LABELS.radio).toBe("Radio choices");
    expect(hasOptions("dropdown")).toBe(true);
    expect(hasOptions("short_text")).toBe(false);
  });

  it("slugifies labels and keeps generated field keys unique", () => {
    expect(slugifyKey("  Full Name / NRIC  ")).toBe("full_name_nric");
    expect(slugifyKey("123 start")).toBe("field_123_start");

    const state = baseState();
    state.fields.push(
      {
        ...state.fields[0]!,
        key: "field-3",
        fieldKey: "",
        label: "Full name",
      },
      {
        ...state.fields[0]!,
        key: "field-4",
        fieldKey: "",
        label: "Full name",
      },
    );

    const payload = serializeBuilderState(state);
    const keys = payload.fields.map((field) => field.fieldKey);
    expect(keys).toEqual([
      "full_name",
      "i_consent_to_treatment",
      "full_name_2",
      "full_name_3",
    ]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("converts numeric min/max and text length rules into validation JSON", () => {
    const state = baseState();
    state.fields = [
      {
        key: "number",
        fieldKey: "height_cm",
        fieldType: "number",
        label: "Height (cm)",
        description: "",
        placeholder: "",
        required: true,
        sectionKey: "personal",
        min: "50",
        max: "250",
        minLength: "",
        maxLength: "",
        options: [],
        isSensitive: false,
      },
      {
        key: "text",
        fieldKey: "notes",
        fieldType: "long_text",
        label: "Notes",
        description: "",
        placeholder: "",
        required: false,
        sectionKey: "personal",
        min: "",
        max: "",
        minLength: "1",
        maxLength: "2000",
        options: [],
        isSensitive: true,
      },
    ];

    const payload = serializeBuilderState(state);
    expect(payload.fields[0]?.validation).toEqual({ min: 50, max: 250 });
    expect(payload.fields[1]?.validation).toEqual({
      minLength: 1,
      maxLength: 2000,
    });
    expect(payload.fields[1]?.isSensitive).toBe(true);
  });

  it("normalises option labels into stable values and rejects duplicate values", () => {
    const state = baseState();
    state.fields.push({
      key: "options",
      fieldKey: "gender",
      fieldType: "radio",
      label: "Gender",
      description: "",
      placeholder: "",
      required: false,
      sectionKey: "personal",
      min: "",
      max: "",
      minLength: "",
      maxLength: "",
      options: [
        { value: "", label: "Male" },
        { value: "", label: "Female" },
      ],
      isSensitive: false,
    });

    const result = validateBuilderState(state);
    expect(result.ok).toBe(true);
    const field = result.payload?.fields.find(
      (candidate) => candidate.fieldKey === "gender",
    );
    expect(field?.options).toEqual([
      { value: "male", label: "Male" },
      { value: "female", label: "Female" },
    ]);

    const raw = serializeBuilderState(state);
    raw.fields.find((field) => field.fieldKey === "gender")!.options = [
      { value: "same", label: "First" },
      { value: "same", label: "Second" },
    ];
    const parsed = builderFormPayloadSchema.safeParse(raw);
    expect(parsed.success).toBe(false);
  });

  it("rejects a dropdown without options and inverted numeric bounds", () => {
    const state = baseState();
    state.fields = [
      {
        key: "dropdown",
        fieldKey: "choice",
        fieldType: "dropdown",
        label: "Choice",
        description: "",
        placeholder: "",
        required: false,
        sectionKey: "personal",
        min: "",
        max: "",
        minLength: "",
        maxLength: "",
        options: [],
        isSensitive: false,
      },
      {
        key: "number",
        fieldKey: "age",
        fieldType: "number",
        label: "Age",
        description: "",
        placeholder: "",
        required: false,
        sectionKey: "personal",
        min: "10",
        max: "5",
        minLength: "",
        maxLength: "",
        options: [],
        isSensitive: false,
      },
    ];

    const result = validateBuilderState(state);
    expect(result.ok).toBe(false);
    expect(Object.values(result.fieldErrors).join(" ")).toMatch(/option/i);
    expect(Object.values(result.fieldErrors).join(" ")).toMatch(/minimum/i);
  });

  it("normalises the version state and round-trips it to a checksum definition", () => {
    const state = builderStateFromVersion({
      name: "Patient intake",
      title: "Patient intake",
      description: null,
      sections: [{ key: "personal", title: "About you" }],
      consent: {
        noticeVersion: "test-v1",
        title: "Privacy",
        purpose: "Registration",
        text: "Consent text",
      },
      fields: [
        {
          fieldKey: "full_name",
          fieldType: FormFieldType.SHORT_TEXT,
          label: "Full name",
          description: null,
          placeholder: null,
          required: true,
          validation: { minLength: 2, maxLength: 120 },
          options: null,
          sectionKey: "personal",
          isSensitive: false,
        },
        {
          fieldKey: "gender",
          fieldType: FormFieldType.SINGLE_SELECT,
          label: "Gender",
          description: null,
          placeholder: null,
          required: false,
          validation: null,
          options: [{ value: "female", label: "Female" }],
          sectionKey: "personal",
          isSensitive: false,
        },
      ],
    });

    expect(state.fields[0]?.minLength).toBe("2");
    expect(state.fields[1]?.fieldType).toBe("radio");
    expect(state.fields[1]?.options).toEqual([
      { value: "female", label: "Female" },
    ]);

    const result = validateBuilderState(state);
    expect(result.ok).toBe(true);
    const definition = builderPayloadToDefinition("Patient intake", result.payload!);
    expect(definition.name).toBe("Patient intake");
    expect(definition.fields[1]?.fieldType).toBe(FormFieldType.SINGLE_SELECT);
    expect(definition.fields.map((field) => field.displayOrder)).toEqual([10, 20]);
  });

  it("flags publish-only requirements without blocking draft saves", () => {
    const state = baseState();
    state.fields = [
      {
        key: "file",
        fieldKey: "report",
        fieldType: "file",
        label: "Upload report",
        description: "",
        placeholder: "",
        required: true,
        sectionKey: "personal",
        min: "",
        max: "",
        minLength: "",
        maxLength: "",
        options: [],
        isSensitive: false,
      },
    ];
    // Structural validation allows this draft.
    expect(validateBuilderState(state).ok).toBe(true);
    const payload = validateBuilderState(state).payload!;
    const issues = publishReadinessIssues(payload);
    expect(issues.join(" ")).toMatch(/full_name/);
    expect(issues.join(" ")).toMatch(/File upload fields must be optional/);
    expect(issues.join(" ")).toMatch(/required checkbox/);
  });
});
