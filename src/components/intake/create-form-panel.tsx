"use client";

import { useActionState } from "react";
import { createIntakeFormAction } from "@/modules/intake/builder-actions";
import { initialFormBuilderActionState } from "@/modules/intake/form-state";

export function CreateFormPanel({ clinicSlug }: { clinicSlug: string }) {
  const [state, formAction, pending] = useActionState(
    createIntakeFormAction,
    initialFormBuilderActionState,
  );

  return (
    <section className="card mt-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Create a form</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
            A new form starts as a draft copied from the standard intake
            questionnaire. You can add, remove and reorder sections and fields
            before publishing version 1.
          </p>
        </div>
        <form action={formAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="clinicSlug" value={clinicSlug} />
          <div>
            <label htmlFor="new-form-name" className="field-label">
              Form name
            </label>
            <input
              id="new-form-name"
              name="name"
              type="text"
              required
              maxLength={120}
              placeholder="e.g. Follow-up intake"
              className="field-input sm:w-72"
            />
          </div>
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Creating…" : "Create form"}
          </button>
        </form>
      </div>
      {state.status === "error" && state.message ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
