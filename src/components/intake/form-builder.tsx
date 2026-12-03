"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useActionState } from "react";
import {
  BUILDER_FIELD_TYPES,
  BUILDER_FIELD_TYPE_LABELS,
  hasOptions,
  serializeBuilderState,
  type BuilderField,
  type BuilderFormState,
  type BuilderOption,
  type BuilderSection,
  type BuilderFieldType,
} from "@/modules/intake/builder";
import {
  publishFormAction,
  saveFormDraftAction,
} from "@/modules/intake/builder-actions";
import { initialFormBuilderActionState } from "@/modules/intake/form-state";

interface BuilderFormMeta {
  id: string;
  name: string;
  status: string;
  isDefault: boolean;
  submissionCount: number;
}

interface VersionSummary {
  versionNo: number;
}

export interface FormBuilderProps {
  clinicSlug: string;
  form: BuilderFormMeta;
  draftVersion: VersionSummary | null;
  publishedVersion: VersionSummary | null;
  nextVersionNo: number;
  editingSource: "draft" | "published";
  initial: BuilderFormState;
  canManage: boolean;
}

let fieldCounter = 0;

function nextFieldKey(): string {
  fieldCounter += 1;
  return `new-field-${Date.now()}-${fieldCounter}`;
}

function uniqueSectionKey(
  desired: string,
  sections: readonly BuilderSection[],
): string {
  const base =
    desired
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/_+/g, "_")
      .slice(0, 40) || "section";
  const normalised = /^[a-z]/.test(base) ? base : `section_${base}`;
  const used = new Set(sections.map((section) => section.key));
  let candidate = normalised;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${normalised}_${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function newField(sectionKey: string): BuilderField {
  return {
    key: nextFieldKey(),
    fieldKey: "",
    fieldType: "short_text",
    label: "New question",
    description: "",
    placeholder: "",
    required: false,
    sectionKey,
    min: "",
    max: "",
    minLength: "",
    maxLength: "",
    format: "",
    options: [],
    isSensitive: false,
  };
}

function statusMessage(
  state: { status: string; message?: string },
): string | null {
  return state.status !== "idle" && state.message ? state.message : null;
}

export function FormBuilder({
  clinicSlug,
  form,
  draftVersion,
  publishedVersion,
  nextVersionNo,
  editingSource,
  initial,
  canManage,
}: FormBuilderProps) {
  const router = useRouter();
  const [state, setState] = useState<BuilderFormState>(initial);
  const [saveState, saveAction, savePending] = useActionState(
    saveFormDraftAction,
    initialFormBuilderActionState,
  );
  const [publishState, publishAction, publishPending] = useActionState(
    publishFormAction,
    initialFormBuilderActionState,
  );

  const payload = useMemo(
    () => JSON.stringify(serializeBuilderState(state)),
    [state],
  );

  useEffect(() => {
    if (saveState.status === "success" && saveState.versionNo) {
      router.refresh();
    }
  }, [router, saveState.status, saveState.versionNo]);

  useEffect(() => {
    if (publishState.status === "success" && publishState.versionNo) {
      router.refresh();
    }
  }, [publishState.status, publishState.versionNo, router]);

  function update(updater: (previous: BuilderFormState) => BuilderFormState) {
    setState((previous) => updater(previous));
  }

  function updateSection(index: number, patch: Partial<BuilderSection>) {
    update((previous) => ({
      ...previous,
      sections: previous.sections.map((section, current) =>
        current === index ? { ...section, ...patch } : section,
      ),
    }));
  }

  function addSection() {
    update((previous) => {
      const key = uniqueSectionKey(
        `section_${previous.sections.length + 1}`,
        previous.sections,
      );
      return {
        ...previous,
        sections: [
          ...previous.sections,
          { key, title: `Section ${previous.sections.length + 1}`, description: "" },
        ],
      };
    });
  }

  function removeSection(key: string) {
    update((previous) => {
      if (previous.sections.length <= 1) {
        return previous;
      }
      const sections = previous.sections.filter((section) => section.key !== key);
      const fallback = sections[0]!.key;
      return {
        ...previous,
        sections,
        fields: previous.fields.map((field) =>
          field.sectionKey === key ? { ...field, sectionKey: fallback } : field,
        ),
      };
    });
  }

  function moveSection(index: number, direction: -1 | 1) {
    update((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.sections.length) {
        return previous;
      }
      const sections = [...previous.sections];
      const [moved] = sections.splice(index, 1);
      sections.splice(target, 0, moved!);
      return { ...previous, sections };
    });
  }

  function addField(sectionKey: string) {
    update((previous) => ({
      ...previous,
      fields: [...previous.fields, newField(sectionKey)],
    }));
  }

  function updateField(key: string, patch: Partial<BuilderField>) {
    update((previous) => ({
      ...previous,
      fields: previous.fields.map((field) =>
        field.key === key ? { ...field, ...patch } : field,
      ),
    }));
  }

  function removeField(key: string) {
    update((previous) => ({
      ...previous,
      fields: previous.fields.filter((field) => field.key !== key),
    }));
  }

  function moveField(key: string, direction: -1 | 1) {
    update((previous) => {
      const field = previous.fields.find((candidate) => candidate.key === key);
      if (!field) {
        return previous;
      }
      const siblings = previous.fields.filter(
        (candidate) => candidate.sectionKey === field.sectionKey,
      );
      const siblingIndex = siblings.findIndex((candidate) => candidate.key === key);
      const targetSibling = siblings[siblingIndex + direction];
      if (!targetSibling) {
        return previous;
      }
      const fields = [...previous.fields];
      const from = fields.findIndex((candidate) => candidate.key === key);
      const to = fields.findIndex((candidate) => candidate.key === targetSibling.key);
      [fields[from], fields[to]] = [fields[to]!, fields[from]!];
      return { ...previous, fields };
    });
  }

  function addOption(fieldKey: string) {
    update((previous) => ({
      ...previous,
      fields: previous.fields.map((field) =>
        field.key === fieldKey
          ? {
              ...field,
              options: [...field.options, { value: "", label: "" }],
            }
          : field,
      ),
    }));
  }

  function updateOption(
    fieldKey: string,
    index: number,
    patch: Partial<BuilderOption>,
  ) {
    update((previous) => ({
      ...previous,
      fields: previous.fields.map((field) =>
        field.key === fieldKey
          ? {
              ...field,
              options: field.options.map((option, current) =>
                current === index ? { ...option, ...patch } : option,
              ),
            }
          : field,
      ),
    }));
  }

  function removeOption(fieldKey: string, index: number) {
    update((previous) => ({
      ...previous,
      fields: previous.fields.map((field) =>
        field.key === fieldKey
          ? {
              ...field,
              options: field.options.filter((_, current) => current !== index),
            }
          : field,
      ),
    }));
  }

  const saveMessage = statusMessage(saveState);
  const publishMessage = statusMessage(publishState);

  return (
    <div className="mt-6 space-y-6">
      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-slate-900">{form.name}</h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                {form.status.toLowerCase()}
              </span>
              {form.isDefault ? (
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 uppercase">
                  Registration form
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Published{" "}
              {publishedVersion ? `v${publishedVersion.versionNo}` : "not yet"}
              {" · "}
              {draftVersion
                ? `editing draft v${draftVersion.versionNo}`
                : editingSource === "published"
                  ? `editing a copy of v${publishedVersion?.versionNo ?? 1}`
                  : "new draft"}
              {" · "}
              next publish v{nextVersionNo}
              {" · "}
              {form.submissionCount.toLocaleString("en-MY")} submission
              {form.submissionCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/c/${clinicSlug}/forms`}
              className="btn-secondary !px-3 !py-2 text-xs"
            >
              Back to forms
            </Link>
            <Link
              href={`/c/${clinicSlug}/forms/${form.id}/preview`}
              className="btn-secondary !px-3 !py-2 text-xs"
            >
              Preview saved draft
            </Link>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50/40 px-3.5 py-3 text-xs leading-5 text-brand-900">
          <p className="font-semibold">Explicit save</p>
          <p className="mt-1">
            Edits stay in this browser until you choose <strong>Save draft</strong>
            or <strong>Publish version</strong>. Saving creates or updates a draft
            and never changes published history. Publishing freezes a new
            immutable version.
          </p>
        </div>

        {!canManage ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
            Your role can view this form but not edit or publish it.
          </p>
        ) : null}

        {saveMessage ? (
          <p
            role={saveState.status === "error" ? "alert" : "status"}
            className={`mt-3 rounded-lg border px-3.5 py-3 text-sm ${
              saveState.status === "error"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {saveMessage}
          </p>
        ) : null}
        {publishMessage ? (
          <p
            role={publishState.status === "error" ? "alert" : "status"}
            className={`mt-3 rounded-lg border px-3.5 py-3 text-sm ${
              publishState.status === "error"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {publishMessage}
          </p>
        ) : null}
        {publishState.status === "error" && publishState.issues?.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-700">
            {publishState.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <form action={saveAction} className="space-y-6">
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="formId" value={form.id} />
        <input type="hidden" name="payload" value={payload} />

        <fieldset disabled={!canManage} className="space-y-6 disabled:opacity-90">
          <section className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900">Form details</h2>
            <p className="mt-1 text-xs text-slate-500">
              The name is internal. The heading and description appear at the top
              of the patient form.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="form-name" className="field-label">
                  Form name
                </label>
                <input
                  id="form-name"
                  value={state.name}
                  maxLength={120}
                  onChange={(event) =>
                    update((previous) => ({ ...previous, name: event.target.value }))
                  }
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="form-title" className="field-label">
                  Patient-facing heading
                </label>
                <input
                  id="form-title"
                  value={state.title}
                  maxLength={160}
                  onChange={(event) =>
                    update((previous) => ({ ...previous, title: event.target.value }))
                  }
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="form-description" className="field-label">
                  Description
                </label>
                <textarea
                  id="form-description"
                  value={state.description}
                  rows={2}
                  maxLength={1000}
                  onChange={(event) =>
                    update((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  className="field-input"
                />
              </div>
            </div>

            <h3 className="mt-6 text-sm font-semibold text-slate-900">
              Consent notice
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Frozen with each published version. Existing submissions keep the
              exact notice they accepted.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="consent-version" className="field-label">
                  Notice version
                </label>
                <input
                  id="consent-version"
                  value={state.consent.noticeVersion}
                  maxLength={64}
                  onChange={(event) =>
                    update((previous) => ({
                      ...previous,
                      consent: {
                        ...previous.consent,
                        noticeVersion: event.target.value,
                      },
                    }))
                  }
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="consent-title" className="field-label">
                  Notice title
                </label>
                <input
                  id="consent-title"
                  value={state.consent.title}
                  maxLength={160}
                  onChange={(event) =>
                    update((previous) => ({
                      ...previous,
                      consent: { ...previous.consent, title: event.target.value },
                    }))
                  }
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="consent-purpose" className="field-label">
                  Purpose
                </label>
                <input
                  id="consent-purpose"
                  value={state.consent.purpose}
                  maxLength={200}
                  onChange={(event) =>
                    update((previous) => ({
                      ...previous,
                      consent: {
                        ...previous.consent,
                        purpose: event.target.value,
                      },
                    }))
                  }
                  className="field-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="consent-text" className="field-label">
                  Notice text
                </label>
                <textarea
                  id="consent-text"
                  value={state.consent.text}
                  rows={5}
                  maxLength={4000}
                  onChange={(event) =>
                    update((previous) => ({
                      ...previous,
                      consent: { ...previous.consent, text: event.target.value },
                    }))
                  }
                  className="field-input"
                />
              </div>
            </div>
          </section>

          {state.sections.map((section, sectionIndex) => {
            const sectionFields = state.fields.filter(
              (field) => field.sectionKey === section.key,
            );
            return (
              <section key={section.key} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                      Section {sectionIndex + 1} · key {section.key}
                    </p>
                    <input
                      aria-label={`Section ${sectionIndex + 1} title`}
                      value={section.title}
                      maxLength={120}
                      onChange={(event) =>
                        updateSection(sectionIndex, { title: event.target.value })
                      }
                      className="field-input mt-2 text-base font-semibold"
                    />
                    <input
                      aria-label={`Section ${sectionIndex + 1} description`}
                      value={section.description}
                      maxLength={600}
                      placeholder="Optional section description"
                      onChange={(event) =>
                        updateSection(sectionIndex, {
                          description: event.target.value,
                        })
                      }
                      className="field-input"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSection(sectionIndex, -1)}
                      disabled={sectionIndex === 0}
                      className="btn-secondary !px-2.5 !py-1.5 text-xs disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(sectionIndex, 1)}
                      disabled={sectionIndex === state.sections.length - 1}
                      className="btn-secondary !px-2.5 !py-1.5 text-xs disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(section.key)}
                      disabled={state.sections.length <= 1}
                      className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  {sectionFields.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                      No fields in this section yet.
                    </p>
                  ) : null}

                  {sectionFields.map((field, fieldIndex) => (
                    <article
                      key={field.key}
                      className="rounded-xl border border-slate-200 bg-slate-50/30 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Field {fieldIndex + 1}
                          {field.fieldKey ? (
                            <span className="ml-2 font-mono text-[10px] font-normal text-slate-400">
                              {field.fieldKey}
                            </span>
                          ) : (
                            <span className="ml-2 text-[10px] font-normal text-slate-400">
                              key assigned on save
                            </span>
                          )}
                        </p>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveField(field.key, -1)}
                            disabled={fieldIndex === 0}
                            className="btn-secondary !px-2 !py-1 text-[11px] disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => moveField(field.key, 1)}
                            disabled={fieldIndex === sectionFields.length - 1}
                            className="btn-secondary !px-2 !py-1 text-[11px] disabled:opacity-40"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => removeField(field.key)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label className="field-label">Label</label>
                          <input
                            value={field.label}
                            maxLength={300}
                            onChange={(event) =>
                              updateField(field.key, { label: event.target.value })
                            }
                            className="field-input"
                          />
                        </div>

                        <div>
                          <label className="field-label">Type</label>
                          <select
                            value={field.fieldType}
                            onChange={(event) =>
                              updateField(field.key, {
                                fieldType: event.target.value as BuilderFieldType,
                              })
                            }
                            className="field-input"
                          >
                            {BUILDER_FIELD_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {BUILDER_FIELD_TYPE_LABELS[type]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="field-label">Section</label>
                          <select
                            value={field.sectionKey}
                            onChange={(event) =>
                              updateField(field.key, {
                                sectionKey: event.target.value,
                              })
                            }
                            className="field-input"
                          >
                            {state.sections.map((option) => (
                              <option key={option.key} value={option.key}>
                                {option.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="field-label">Help text</label>
                          <input
                            value={field.description}
                            maxLength={600}
                            onChange={(event) =>
                              updateField(field.key, {
                                description: event.target.value,
                              })
                            }
                            className="field-input"
                          />
                        </div>

                        <div>
                          <label className="field-label">Placeholder</label>
                          <input
                            value={field.placeholder}
                            maxLength={160}
                            onChange={(event) =>
                              updateField(field.key, {
                                placeholder: event.target.value,
                              })
                            }
                            className="field-input"
                          />
                        </div>

                        {field.fieldType === "number" ? (
                          <>
                            <div>
                              <label className="field-label">Minimum</label>
                              <input
                                inputMode="decimal"
                                value={field.min}
                                onChange={(event) =>
                                  updateField(field.key, { min: event.target.value })
                                }
                                className="field-input"
                              />
                            </div>
                            <div>
                              <label className="field-label">Maximum</label>
                              <input
                                inputMode="decimal"
                                value={field.max}
                                onChange={(event) =>
                                  updateField(field.key, { max: event.target.value })
                                }
                                className="field-input"
                              />
                            </div>
                          </>
                        ) : null}

                        {field.fieldType === "short_text" ||
                        field.fieldType === "long_text" ? (
                          <>
                            <div>
                              <label className="field-label">
                                Input format
                              </label>
                              <select
                                value={field.format ?? ""}
                                onChange={(event) =>
                                  updateField(field.key, {
                                    format: event.target.value as
                                      | ""
                                      | "email"
                                      | "phone",
                                  })
                                }
                                className="field-input"
                              >
                                <option value="">Plain text</option>
                                <option value="email">Email address</option>
                                <option value="phone">Phone number</option>
                              </select>
                            </div>
                            <div>
                              <label className="field-label">
                                Minimum length
                              </label>
                              <input
                                inputMode="numeric"
                                value={field.minLength}
                                onChange={(event) =>
                                  updateField(field.key, {
                                    minLength: event.target.value,
                                  })
                                }
                                className="field-input"
                              />
                            </div>
                            <div>
                              <label className="field-label">
                                Maximum length
                              </label>
                              <input
                                inputMode="numeric"
                                value={field.maxLength}
                                onChange={(event) =>
                                  updateField(field.key, {
                                    maxLength: event.target.value,
                                  })
                                }
                                className="field-input"
                              />
                            </div>
                          </>
                        ) : null}

                        {field.fieldType === "date" ? (
                          <>
                            <div>
                              <label className="field-label">Earliest date</label>
                              <input
                                type="date"
                                value={field.min}
                                onChange={(event) =>
                                  updateField(field.key, { min: event.target.value })
                                }
                                className="field-input"
                              />
                            </div>
                            <div>
                              <label className="field-label">Latest date</label>
                              <input
                                type="date"
                                value={field.max}
                                onChange={(event) =>
                                  updateField(field.key, { max: event.target.value })
                                }
                                className="field-input"
                              />
                            </div>
                          </>
                        ) : null}

                        <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
                          <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(event) =>
                                updateField(field.key, {
                                  required: event.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                            />
                            Required
                          </label>
                          <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={field.isSensitive}
                              onChange={(event) =>
                                updateField(field.key, {
                                  isSensitive: event.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                            />
                            Sensitive health information
                          </label>
                        </div>
                      </div>

                      {hasOptions(field.fieldType) ? (
                        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-700">
                              Options
                            </p>
                            <button
                              type="button"
                              onClick={() => addOption(field.key)}
                              className="btn-secondary !px-2.5 !py-1.5 text-xs"
                            >
                              Add option
                            </button>
                          </div>
                          <div className="mt-3 space-y-2">
                            {field.options.length === 0 ? (
                              <p className="text-xs text-rose-600">
                                Add at least one option before publishing.
                              </p>
                            ) : null}
                            {field.options.map((option, optionIndex) => (
                              <div
                                key={optionIndex}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <input
                                  aria-label={`Option ${optionIndex + 1} label`}
                                  value={option.label}
                                  placeholder="Label"
                                  onChange={(event) =>
                                    updateOption(field.key, optionIndex, {
                                      label: event.target.value,
                                    })
                                  }
                                  className="field-input !mt-0 min-w-40 flex-1"
                                />
                                <input
                                  aria-label={`Option ${optionIndex + 1} value`}
                                  value={option.value}
                                  placeholder="value"
                                  onChange={(event) =>
                                    updateOption(field.key, optionIndex, {
                                      value: event.target.value,
                                    })
                                  }
                                  className="field-input !mt-0 w-36 font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeOption(field.key, optionIndex)
                                  }
                                  className="rounded-lg border border-rose-200 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                          <p className="mt-2 text-[11px] text-slate-400">
                            Blank values are generated from the label when you
                            save.
                          </p>
                        </div>
                      ) : null}

                      {field.fieldType === "file" ? (
                        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                          File fields are stored in the form definition, but
                          uploads are not collected yet. Keep this field optional
                          until Phase 8 storage is enabled.
                        </p>
                      ) : null}
                    </article>
                  ))}

                  <button
                    type="button"
                    onClick={() => addField(section.key)}
                    className="btn-secondary !w-auto text-xs"
                  >
                    + Add field
                  </button>
                </div>
              </section>
            );
          })}

          <section className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Sections</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Sections become steps in the patient flow. Up to 30 sections.
                </p>
              </div>
              <button
                type="button"
                onClick={addSection}
                className="btn-secondary !w-auto text-xs"
              >
                + Add section
              </button>
            </div>
          </section>
        </fieldset>

        {canManage ? (
          <div className="sticky bottom-4 z-10">
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-xs text-slate-500">
                {savePending || publishPending
                  ? "Sending changes…"
                  : "Edits are kept in this browser until you save or publish."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="btn-secondary !w-auto"
                  disabled={savePending || publishPending}
                >
                  {savePending ? "Saving…" : "Save draft"}
                </button>
                <button
                  type="submit"
                  formAction={publishAction}
                  className="btn-primary !w-auto"
                  disabled={savePending || publishPending}
                  onClick={(event) => {
                    if (
                      !window.confirm(
                        `Publish version v${nextVersionNo}? This creates a new immutable version. The public form switches to it immediately; earlier versions and their submissions stay unchanged.`,
                      )
                    ) {
                      event.preventDefault();
                    }
                  }}
                >
                  {publishPending
                    ? "Publishing…"
                    : `Publish version v${nextVersionNo}`}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </form>
    </div>
  );
}
