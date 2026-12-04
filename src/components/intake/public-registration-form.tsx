"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import { FormFieldType } from "@/generated/prisma/enums";
import { BrandMark } from "@/components/brand/brand-mark";
import { PatientAccountForm } from "@/components/portal/patient-account-form";
import { initialPublicSubmissionState } from "@/modules/intake/form-state";
import {
  toSubmissionPayload,
  validateAllFields,
  validateFieldWithZod,
} from "@/modules/intake/client-validation";
import { submitRegistrationAction } from "@/modules/intake/public-actions";
import { parseOptions, parseValidationRules } from "@/modules/intake/validation";

interface FieldOption {
  value: string;
  label: string;
}

interface ClientField {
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
}

interface ClientSection {
  key: string;
  title: string;
  description?: string;
}

export interface PublicRegistrationFormProps {
  token: string;
  clinicName: string;
  clinicTimezone: string;
  formVersionId: string;
  formTitle: string;
  formDescription: string | null;
  sections: ClientSection[];
  consent: {
    noticeVersion: string;
    title: string;
    purpose: string;
    text: string;
  };
  fields: ClientField[];
  /** Staff preview: identical rendering, but nothing is persisted or submitted. */
  preview?: boolean;
}

function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function formatAnswer(field: ClientField, value: unknown): string {
  const options = parseOptions(field.options);
  if (value === undefined || value === null) {
    return "Not answered";
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "Not answered";
    }
    return value
      .map((item) => options.find((option) => option.value === item)?.label ?? String(item))
      .join(", ");
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (field.fieldType === FormFieldType.SINGLE_SELECT || field.fieldType === FormFieldType.DROPDOWN) {
    return options.find((option) => option.value === value)?.label ?? String(value);
  }
  if (field.fieldType === FormFieldType.DATE && typeof value === "string") {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en-MY", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(date);
    }
  }
  return String(value);
}

function FieldControl({
  field,
  value,
  onChange,
  onBlur,
  error,
}: {
  field: ClientField;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  error?: string;
}) {
  const options: FieldOption[] = parseOptions(field.options);
  const rules = parseValidationRules(field.validation);
  const inputId = `field-${field.id}`;
  const describedBy = [
    field.description && field.fieldType !== FormFieldType.CHECKBOX
      ? `${inputId}-description`
      : null,
    error ? `${inputId}-error` : null,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  const shared = {
    id: inputId,
    onBlur,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy,
  };

  switch (field.fieldType) {
    case FormFieldType.SHORT_TEXT:
      return (
        <input
          {...shared}
          type="text"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder ?? undefined}
          className="field-input"
        />
      );

    case FormFieldType.LONG_TEXT:
      return (
        <textarea
          {...shared}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          placeholder={field.placeholder ?? undefined}
          className="field-input"
        />
      );

    case FormFieldType.NUMBER:
      return (
        <input
          {...shared}
          type="number"
          inputMode="decimal"
          step="any"
          min={rules.min}
          max={rules.max}
          value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder ?? undefined}
          className="field-input"
        />
      );

    case FormFieldType.DATE:
      return (
        <input
          {...shared}
          type="date"
          min={rules.minDate}
          max={rules.maxDate === "today" ? new Date().toISOString().slice(0, 10) : rules.maxDate}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          className="field-input"
        />
      );

    case FormFieldType.DROPDOWN:
      return (
        <select
          {...shared}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
          className="field-input"
        >
          <option value="">Select an option</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );

    case FormFieldType.SINGLE_SELECT:
      return (
        <div className="mt-2 space-y-2" role="radiogroup" aria-invalid={Boolean(error)}>
          {options.map((option, index) => {
            const checked = value === option.value;
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-sm transition ${
                  error
                    ? "border-rose-300 bg-rose-50/40"
                    : checked
                      ? "border-brand-300 bg-brand-50/50"
                      : "border-slate-200 hover:border-brand-300 hover:bg-brand-50/30"
                }`}
              >
                <input
                  type="radio"
                  id={index === 0 ? inputId : `${inputId}-${index}`}
                  name={`radio-${field.id}`}
                  checked={checked}
                  onChange={() => onChange(option.value)}
                  onBlur={onBlur}
                  aria-describedby={describedBy}
                  className="mt-0.5 h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="leading-6 text-slate-700">{option.label}</span>
              </label>
            );
          })}
        </div>
      );

    case FormFieldType.MULTI_SELECT: {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="mt-2 space-y-2">
          {options.map((option) => {
            const checked = selected.includes(option.value);
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm text-slate-700 transition hover:border-brand-300 hover:bg-brand-50/30"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChange(
                      checked
                        ? selected.filter((item) => item !== option.value)
                        : [...selected, option.value],
                    )
                  }
                  onBlur={onBlur}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      );
    }

    case FormFieldType.YES_NO:
      return (
        <select
          {...shared}
          value={value === true ? "true" : value === false ? "false" : ""}
          onChange={(event) =>
            onChange(event.target.value === "" ? undefined : event.target.value === "true")
          }
          className="field-input"
        >
          <option value="">Select an option</option>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      );

    case FormFieldType.CHECKBOX:
      return (
        <label
          htmlFor={inputId}
          className={`mt-1 flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 text-sm transition ${
            error
              ? "border-rose-300 bg-rose-50/40"
              : "border-slate-200 bg-slate-50/50 hover:border-brand-300"
          }`}
        >
          <input
            {...shared}
            type="checkbox"
            checked={value === true}
            onChange={(event) => onChange(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="leading-6 text-slate-700">{field.label}</span>
        </label>
      );

    case FormFieldType.FILE_UPLOAD:
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-500">
          File upload is not available yet. Bring the document to the clinic and
          staff can attach it to your record.
        </div>
      );

    default:
      return (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
          This question type is not available on this form.
        </div>
      );
  }
}

export function PublicRegistrationForm({
  token,
  clinicName,
  clinicTimezone,
  formVersionId,
  formTitle,
  formDescription,
  sections,
  consent,
  fields,
  preview = false,
}: PublicRegistrationFormProps) {
  const [state, formAction, pending] = useActionState(
    submitRegistrationAction,
    initialPublicSubmissionState,
  );
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dismissedServerErrors, setDismissedServerErrors] = useState<
    Record<string, true>
  >({});
  const [step, setStep] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const draftKey = `slimcare-intake-draft:${formVersionId}`;
  const fieldById = useMemo(
    () => new Map(fields.map((field) => [field.id, field])),
    [fields],
  );

  const consentFields = useMemo(
    () => fields.filter((field) => field.sectionKey === "consent"),
    [fields],
  );

  const sectionSteps = useMemo(() => {
    const known = new Set(sections.map((section) => section.key));
    const steps = sections
      .filter((section) => section.key !== "consent")
      .map((section) => ({
        ...section,
        fields: fields.filter((field) => field.sectionKey === section.key),
      }))
      .filter((section) => section.fields.length > 0);

    // Any field whose section is not declared is still reachable; a consent
    // section is always folded into the final review step.
    const otherFields = fields.filter(
      (field) =>
        field.sectionKey !== "consent" &&
        (!field.sectionKey || !known.has(field.sectionKey)),
    );
    if (otherFields.length > 0) {
      steps.push({ key: "other", title: "Other information", description: undefined, fields: otherFields });
    }
    return steps;
  }, [fields, sections]);

  const reviewStepIndex = sectionSteps.length;
  const totalSteps = sectionSteps.length + 1;
  const isReview = step === reviewStepIndex;
  const serverFieldErrors =
    state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const serverErrorEntries = Object.entries(serverFieldErrors).filter(
    ([fieldId]) => !dismissedServerErrors[fieldId] && fieldById.has(fieldId),
  );

  function fieldError(fieldId: string): string | undefined {
    return (
      errors[fieldId] ??
      (dismissedServerErrors[fieldId] ? undefined : serverFieldErrors[fieldId])
    );
  }

  /* eslint-disable react-hooks/set-state-in-effect -- reading the saved draft
     is an external-store hydration and is intentionally applied after mount. */
  useEffect(() => {
    if (preview) {
      setHydrated(true);
      return;
    }
    try {
      const saved = window.sessionStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          answers?: Record<string, unknown>;
          step?: number;
        };
        if (parsed.answers && typeof parsed.answers === "object") {
          setAnswers(parsed.answers);
        }
        if (
          typeof parsed.step === "number" &&
          parsed.step >= 0 &&
          parsed.step < totalSteps
        ) {
          setStep(parsed.step);
        }
      }
    } catch {
      // A blocked or full session storage must not stop registration.
    } finally {
      setHydrated(true);
    }
  }, [draftKey, preview, totalSteps]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (preview || !hydrated || state.status === "success") {
      return;
    }
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({ answers, step, updatedAt: Date.now() }),
      );
    } catch {
      // Ignore quota/private-mode errors; the form still works in memory.
    }
  }, [answers, draftKey, hydrated, preview, state.status, step]);

  useEffect(() => {
    if (state.status === "success") {
      try {
        window.sessionStorage.removeItem(draftKey);
      } catch {
        // Nothing to clean up.
      }
    }
  }, [draftKey, state.status]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const currentSection = isReview ? null : sectionSteps[step];

  function setAnswer(field: ClientField, value: unknown) {
    setAnswers((previous) => ({ ...previous, [field.id]: value }));
    setDismissedServerErrors((previous) =>
      previous[field.id] ? previous : { ...previous, [field.id]: true },
    );
    if (errors[field.id]) {
      const nextError = validateFieldWithZod(field, value);
      setErrors((previous) => {
        const next = { ...previous };
        if (nextError) {
          next[field.id] = nextError;
        } else {
          delete next[field.id];
        }
        return next;
      });
    }
  }

  function validateFields(targets: readonly ClientField[]): boolean {
    const found = validateAllFields(targets, answers);
    setErrors((previous) => {
      const next = { ...previous };
      for (const field of targets) {
        if (found[field.id]) {
          next[field.id] = found[field.id]!;
        } else {
          delete next[field.id];
        }
      }
      return next;
    });
    return Object.keys(found).length === 0;
  }

  function goNext() {
    if (!currentSection) {
      return;
    }
    if (!validateFields(currentSection.fields)) {
      return;
    }
    setStep((value) => Math.min(value + 1, reviewStepIndex));
  }

  function goBack() {
    setStep((value) => Math.max(value - 1, 0));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (preview) {
      event.preventDefault();
      return;
    }
    const found = validateAllFields(fields, answers);
    if (Object.keys(found).length === 0) {
      return;
    }
    event.preventDefault();
    setErrors((previous) => ({ ...previous, ...found }));
    const firstId = Object.keys(found)[0];
    const firstInvalidStep = sectionSteps.findIndex((section) =>
      section.fields.some((field) => field.id === firstId),
    );
    setStep(firstInvalidStep >= 0 ? firstInvalidStep : reviewStepIndex);
  }

  const payload = useMemo(
    () => JSON.stringify({ answers: toSubmissionPayload(fields, answers) }),
    [answers, fields],
  );

  if (state.status === "success") {
    return (
      <main className="flex min-h-screen items-start justify-center bg-canvas px-4 py-10 sm:items-center">
        <div className="w-full max-w-lg">
          <div className="mb-6 flex justify-center">
            <BrandMark />
          </div>
          <section className="card overflow-hidden">
            <div className="bg-brand-700 px-6 py-5 text-white">
              <p className="text-xs font-semibold tracking-wide uppercase opacity-80">
                Registration complete
              </p>
              <h1 className="mt-1 text-xl font-semibold">{clinicName}</h1>
            </div>
            <div className="p-6">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                    <path
                      d="m5 13 4 4L19 7"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-emerald-900">
                    Your information was submitted
                  </p>
                  <p className="mt-1 text-sm leading-6 text-emerald-800">
                    {state.message}
                  </p>
                </div>
              </div>

              {state.patientCode ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Clinic reference
                  </p>
                  <p className="mt-1 font-mono text-lg font-semibold text-slate-900">
                    {state.patientCode}
                  </p>
                </div>
              ) : null}

              {state.duplicateReviewRequired ? (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                  The clinic will review this submission before adding it to a
                  patient record. You do not need to submit the form again.
                </div>
              ) : null}

              {state.submissionId ? (
                <PatientAccountForm submissionId={state.submissionId} />
              ) : null}

              <p className="mt-6 text-sm leading-6 text-slate-600">
                Keep this page or note your clinic reference. The clinic will
                contact you using the details you provided. If you need to change
                anything, contact the clinic directly.
              </p>
              <p className="mt-4 text-xs leading-5 text-slate-500">
                This form records the information you provided. It does not
                provide a diagnosis or medical advice.
              </p>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-7 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-5 flex items-center justify-between gap-4">
          <BrandMark />
          <p className="text-right text-xs text-slate-500">{clinicName}</p>
        </div>

        <section className="card overflow-hidden">
          <div className="bg-brand-700 px-5 py-5 text-white sm:px-6">
            <p className="text-xs font-semibold tracking-wide uppercase opacity-80">
              Patient registration
            </p>
            <h1 className="mt-1 text-xl font-semibold sm:text-2xl">{formTitle}</h1>
            {formDescription ? (
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-brand-50">
                {formDescription}
              </p>
            ) : null}
          </div>

          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between gap-3 text-xs font-medium text-slate-500">
              <span>
                Step {step + 1} of {totalSteps}
              </span>
              <span>{isReview ? "Review, consent and submit" : currentSection?.title}</span>
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={totalSteps}
              aria-valuenow={step + 1}
              aria-label="Registration progress"
            >
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
              />
            </div>
          </div>

          <form action={formAction} onSubmit={handleSubmit} noValidate className="px-5 py-6 sm:px-6">
            {!preview ? <input type="hidden" name="token" value={token} /> : null}
            <input type="hidden" name="payload" value={payload} />

            {preview ? (
              <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                <p className="font-semibold">Preview mode</p>
                <p className="mt-1 text-xs leading-5">
                  This is exactly how patients see the current saved draft.
                  Submitting is disabled and no patient data is created.
                </p>
              </div>
            ) : null}

            {state.status === "error" && state.message ? (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
              >
                {state.message}
              </div>
            ) : null}

            {serverErrorEntries.length > 0 ? (
              <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50/70 px-3.5 py-3">
                <p className="text-xs font-semibold text-rose-800">
                  Some answers need attention
                </p>
                <ul className="mt-2 space-y-1.5">
                  {serverErrorEntries.map(([fieldId, message]) => {
                    const field = fieldById.get(fieldId);
                    const stepIndex = sectionSteps.findIndex((section) =>
                      section.fields.some((item) => item.id === fieldId),
                    );
                    return (
                      <li key={fieldId}>
                        <button
                          type="button"
                          onClick={() =>
                            setStep(stepIndex >= 0 ? stepIndex : reviewStepIndex)
                          }
                          className="text-left text-xs text-rose-700 underline decoration-rose-300 underline-offset-2 hover:text-rose-900"
                        >
                          {field?.label ?? "Answer"}: {message}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {currentSection ? (
              <div>
                <div className="mb-5">
                  <h2 className="text-lg font-semibold text-slate-900">
                    {currentSection.title}
                  </h2>
                  {currentSection.description ? (
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {currentSection.description}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-5">
                  {currentSection.fields.map((field) => {
                    // Decorative fields render as text, never as inputs.
                    if (field.fieldType === FormFieldType.SECTION_HEADING) {
                      return (
                        <h3
                          key={field.id}
                          className="pt-2 text-sm font-semibold uppercase tracking-wide text-slate-500"
                        >
                          {field.label}
                        </h3>
                      );
                    }
                    if (field.fieldType === FormFieldType.DESCRIPTION) {
                      return (
                        <p
                          key={field.id}
                          className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600"
                        >
                          {field.description || field.label}
                        </p>
                      );
                    }
                    const error = fieldError(field.id);
                    const inputId = `field-${field.id}`;
                    return (
                      <div key={field.id}>
                        {field.fieldType !== FormFieldType.CHECKBOX ? (
                          <label htmlFor={inputId} className="field-label">
                            {field.label}
                            {field.required ? (
                              <span className="ml-1 text-rose-600" aria-hidden="true">
                                *
                              </span>
                            ) : (
                              <span className="ml-1 text-xs font-normal text-slate-400">
                                optional
                              </span>
                            )}
                          </label>
                        ) : null}
                        {field.description && field.fieldType !== FormFieldType.CHECKBOX ? (
                          <p
                            id={`${inputId}-description`}
                            className="mt-1 text-xs leading-5 text-slate-500"
                          >
                            {field.description}
                          </p>
                        ) : null}
                        <div className={field.fieldType === FormFieldType.CHECKBOX ? "" : "mt-1.5"}>
                          <FieldControl
                            field={field}
                            value={answers[field.id]}
                            onChange={(value) => setAnswer(field, value)}
                            onBlur={() => {
                              const error = validateFieldWithZod(field, answers[field.id]);
                              setErrors((previous) => {
                                const next = { ...previous };
                                if (error) {
                                  next[field.id] = error;
                                } else {
                                  delete next[field.id];
                                }
                                return next;
                              });
                            }}
                            error={error}
                          />
                        </div>
                        {error ? (
                          <p id={`${inputId}-error`} className="field-error">
                            {error}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-5">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Review your answers
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Check the information below before submitting. You can go back
                    to change any answer.
                  </p>
                </div>

                <div className="space-y-5">
                  {sectionSteps.map((section) => (
                    <div key={section.key} className="rounded-xl border border-slate-200">
                      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                        <p className="text-sm font-semibold text-slate-900">
                          {section.title}
                        </p>
                      </div>
                      <dl className="divide-y divide-slate-100">
                        {section.fields.map((field) => {
                          const value = answers[field.id];
                          if (isBlank(value)) {
                            return null;
                          }
                          return (
                            <div
                              key={field.id}
                              className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4"
                            >
                              <dt className="text-xs font-medium text-slate-500">
                                {field.label}
                              </dt>
                              <dd className="text-sm leading-6 break-words text-slate-900">
                                {formatAnswer(field, value)}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {consent.title}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    {consent.text}
                  </p>
                  <p className="mt-3 text-xs text-slate-500">
                    Notice version {consent.noticeVersion} · Purpose: {consent.purpose}
                  </p>
                </div>

                <div className="mt-5 space-y-4">
                  {consentFields.map((field) => {
                    const error = fieldError(field.id);
                    const inputId = `field-${field.id}`;
                    return (
                      <div key={field.id}>
                        {field.fieldType !== FormFieldType.CHECKBOX ? (
                          <label htmlFor={inputId} className="field-label">
                            {field.label}
                            {field.required ? (
                              <span className="ml-1 text-rose-600" aria-hidden="true">
                                *
                              </span>
                            ) : null}
                          </label>
                        ) : null}
                        <FieldControl
                          field={field}
                          value={answers[field.id]}
                          onChange={(value) => setAnswer(field, value)}
                          onBlur={() => {
                            const nextError = validateFieldWithZod(field, answers[field.id]);
                            setErrors((previous) => {
                              const next = { ...previous };
                              if (nextError) {
                                next[field.id] = nextError;
                              } else {
                                delete next[field.id];
                              }
                              return next;
                            });
                          }}
                          error={error}
                        />
                        {error ? (
                          <p id={`${inputId}-error`} className="field-error">
                            {error}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs leading-5 text-slate-600">
                  <p className="font-semibold text-slate-700">Before you submit</p>
                  <p className="mt-1">
                    The clinic will use this information to register you and
                    organise your record. It does not replace a consultation,
                    diagnosis or medical advice from a clinician.
                  </p>
                  <p className="mt-2">Timezone: {clinicTimezone}</p>
                </div>
              </div>
            )}

            <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={goBack}
                disabled={step === 0 || pending}
                className="btn-secondary !w-auto disabled:opacity-40"
              >
                Back
              </button>

              {isReview ? (
                <button
                  type="submit"
                  className="btn-primary !w-auto"
                  disabled={pending || preview}
                >
                  {preview
                    ? "Preview only"
                    : pending
                      ? "Submitting…"
                      : "Submit registration"}
                </button>
              ) : (
                <button type="button" onClick={goNext} className="btn-primary !w-auto" disabled={pending}>
                  Continue
                </button>
              )}
            </div>

            <p className="mt-4 text-center text-[11px] leading-5 text-slate-400">
              Your answers are saved in this browser tab while you complete the
              form and are removed after submission.
            </p>
          </form>
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-slate-500">
          If you did not expect this page, close it and contact the clinic.
        </p>
      </div>
    </main>
  );
}
