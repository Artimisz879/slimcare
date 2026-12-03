"use client";

import { useActionState } from "react";
import {
  addAllergyAction,
  addMedicalHistoryAction,
  addMedicationAction,
  archiveAllergyAction,
  archiveMedicalHistoryAction,
  archiveMedicationAction,
} from "@/modules/patients/actions";
import { initialPatientFormState } from "@/modules/patients/form-state";

function Feedback({
  status,
  message,
}: {
  status: "idle" | "error" | "success";
  message?: string;
}) {
  if (status === "idle" || !message) {
    return null;
  }
  return (
    <div
      role={status === "error" ? "alert" : "status"}
      className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
        status === "error"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700"
      }`}
    >
      {message}
    </div>
  );
}

export function AddMedicalHistoryForm({
  clinicSlug,
  patientId,
}: {
  clinicSlug: string;
  patientId: string;
}) {
  const [state, formAction, pending] = useActionState(
    addMedicalHistoryAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-brand-700">
        Add condition or history item
      </summary>
      <form action={formAction} className="mt-4 grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />
        <div>
          <label htmlFor="mh-category" className="field-label">
            Category
          </label>
          <select id="mh-category" name="category" className="field-input" defaultValue="CONDITION">
            <option value="CONDITION">Condition</option>
            <option value="SURGERY">Surgery</option>
            <option value="FAMILY_HISTORY">Family history</option>
            <option value="TREATMENT_HISTORY">Treatment history</option>
            <option value="OTHER">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="mh-title" className="field-label">
            Title
          </label>
          <input
            id="mh-title"
            name="title"
            type="text"
            required
            maxLength={200}
            className="field-input"
            aria-invalid={Boolean(errors.title)}
          />
          {errors.title ? <p className="field-error">{errors.title}</p> : null}
        </div>
        <div>
          <label htmlFor="mh-onsetDate" className="field-label">
            Onset date <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="mh-onsetDate" name="onsetDate" type="date" className="field-input" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="mh-details" className="field-label">
            Details <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="mh-details"
            name="details"
            rows={2}
            maxLength={1000}
            className="field-input"
          />
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className="btn-secondary !w-auto" disabled={pending}>
            {pending ? "Adding…" : "Add item"}
          </button>
        </div>
      </form>
      <Feedback status={state.status} message={state.message} />
    </details>
  );
}

export function AddAllergyForm({
  clinicSlug,
  patientId,
}: {
  clinicSlug: string;
  patientId: string;
}) {
  const [state, formAction, pending] = useActionState(
    addAllergyAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-brand-700">
        Add allergy
      </summary>
      <form action={formAction} className="mt-4 grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />
        <div>
          <label htmlFor="allergy-allergen" className="field-label">
            Allergen
          </label>
          <input
            id="allergy-allergen"
            name="allergen"
            type="text"
            required
            maxLength={120}
            className="field-input"
            aria-invalid={Boolean(errors.allergen)}
          />
          {errors.allergen ? <p className="field-error">{errors.allergen}</p> : null}
        </div>
        <div>
          <label htmlFor="allergy-severity" className="field-label">
            Severity
          </label>
          <select id="allergy-severity" name="severity" className="field-input" defaultValue="UNKNOWN">
            <option value="UNKNOWN">Unknown</option>
            <option value="MILD">Mild</option>
            <option value="MODERATE">Moderate</option>
            <option value="SEVERE">Severe</option>
          </select>
        </div>
        <div>
          <label htmlFor="allergy-reaction" className="field-label">
            Reaction <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="allergy-reaction"
            name="reaction"
            type="text"
            maxLength={300}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="allergy-notedAt" className="field-label">
            Noted date <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="allergy-notedAt" name="notedAt" type="date" className="field-input" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="allergy-notes" className="field-label">
            Notes <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="allergy-notes"
            name="notes"
            rows={2}
            maxLength={500}
            className="field-input"
          />
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className="btn-secondary !w-auto" disabled={pending}>
            {pending ? "Adding…" : "Add allergy"}
          </button>
        </div>
      </form>
      <Feedback status={state.status} message={state.message} />
    </details>
  );
}

export function AddMedicationForm({
  clinicSlug,
  patientId,
}: {
  clinicSlug: string;
  patientId: string;
}) {
  const [state, formAction, pending] = useActionState(
    addMedicationAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-brand-700">
        Add medication
      </summary>
      <form action={formAction} className="mt-4 grid gap-3 sm:grid-cols-2" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />
        <div>
          <label htmlFor="med-name" className="field-label">
            Medication name
          </label>
          <input
            id="med-name"
            name="name"
            type="text"
            required
            maxLength={160}
            className="field-input"
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name ? <p className="field-error">{errors.name}</p> : null}
        </div>
        <div>
          <label htmlFor="med-dosage" className="field-label">
            Dosage <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="med-dosage" name="dosage" type="text" maxLength={80} className="field-input" />
        </div>
        <div>
          <label htmlFor="med-frequency" className="field-label">
            Frequency <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="med-frequency"
            name="frequency"
            type="text"
            maxLength={80}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="med-route" className="field-label">
            Route <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="med-route" name="route" type="text" maxLength={80} className="field-input" />
        </div>
        <div>
          <label htmlFor="med-startedAt" className="field-label">
            Started <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="med-startedAt" name="startedAt" type="date" className="field-input" />
        </div>
        <div>
          <label htmlFor="med-endedAt" className="field-label">
            Ended <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="med-endedAt" name="endedAt" type="date" className="field-input" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="med-notes" className="field-label">
            Notes <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="med-notes"
            name="notes"
            rows={2}
            maxLength={500}
            className="field-input"
          />
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className="btn-secondary !w-auto" disabled={pending}>
            {pending ? "Adding…" : "Add medication"}
          </button>
        </div>
      </form>
      <Feedback status={state.status} message={state.message} />
    </details>
  );
}

type ArchiveKind = "medical" | "allergy" | "medication";

export function ArchiveMedicalRecordButton({
  clinicSlug,
  patientId,
  recordId,
  kind,
  label = "Remove",
}: {
  clinicSlug: string;
  patientId: string;
  recordId: string;
  kind: ArchiveKind;
  label?: string;
}) {
  const action =
    kind === "medical"
      ? archiveMedicalHistoryAction
      : kind === "allergy"
        ? archiveAllergyAction
        : archiveMedicationAction;
  const [state, formAction, pending] = useActionState(
    action,
    initialPatientFormState,
  );

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />
        <input type="hidden" name="recordId" value={recordId} />
        <button
          type="submit"
          disabled={pending}
          className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-60"
        >
          {pending ? "Removing…" : label}
        </button>
      </form>
      <Feedback status={state.status} message={state.message} />
    </div>
  );
}
