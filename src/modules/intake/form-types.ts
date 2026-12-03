import type { FormFieldType } from "@/generated/prisma/enums";

/**
 * Shared form definition types. Kept free of Node-only imports so the builder
 * client component can import them safely.
 */

export interface SectionDefinition {
  key: string;
  title: string;
  description?: string;
}

export interface ConsentNotice {
  noticeVersion: string;
  title: string;
  purpose: string;
  text: string;
}

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  format?: "email" | "phone";
  minDate?: string;
  maxDate?: "today" | string;
  minItems?: number;
  maxItems?: number;
  mustBeTrue?: boolean;
}

export interface FieldDefinition {
  fieldKey: string;
  fieldType: FormFieldType;
  label: string;
  description?: string;
  placeholder?: string;
  required: boolean;
  displayOrder: number;
  validation?: FieldValidation;
  options?: FieldOption[];
  sectionKey: string;
  isSensitive?: boolean;
}

export interface DefaultFormDefinition {
  name: string;
  title: string;
  description: string;
  sections: SectionDefinition[];
  consent: ConsentNotice;
  fields: FieldDefinition[];
}
