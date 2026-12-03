"use client";

import { useActionState } from "react";
import { archivePatientAction } from "@/modules/patients/actions";
import { initialPatientFormState } from "@/modules/patients/form-state";

export function ArchivePatientForm({
  clinicSlug,
  patientId,
}: {
  clinicSlug: string;
  patientId: string;
}) {
  const [state, formAction, pending] = useActionState(
    archivePatientAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <details className="rounded-lg border border-rose-200 bg-rose-50/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold text-rose-700">
        Archive patient
      </summary>
      <p className="mt-2 text-xs leading-5 text-rose-700">
        Archiving hides the patient from the default directory but keeps every
        record and audit entry. This is not a hard delete.
      </p>
      <form action={formAction} className="mt-3" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />
        <label htmlFor="archive-reason" className="field-label">
          Reason
        </label>
        <textarea
          id="archive-reason"
          name="reason"
          rows={2}
          required
          minLength={5}
          maxLength={500}
          className="field-input"
          placeholder="e.g. Duplicate record confirmed by clinic owner"
          aria-invalid={Boolean(errors.reason)}
        />
        {errors.reason ? <p className="field-error">{errors.reason}</p> : null}
        {state.status === "error" && state.message ? (
          <p className="field-error">{state.message}</p>
        ) : null}
        {state.status === "success" && state.message ? (
          <p className="mt-2 text-xs text-emerald-700">{state.message}</p>
        ) : null}
        <button type="submit" className="btn-secondary mt-3 !w-auto" disabled={pending}>
          {pending ? "Archiving…" : "Archive patient"}
        </button>
      </form>
    </details>
  );
}
