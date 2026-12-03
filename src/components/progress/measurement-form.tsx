"use client";

import { useActionState } from "react";
import { recordMeasurementAction } from "@/modules/progress/actions";
import { initialProgressFormState } from "@/modules/progress/form-state";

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
      className={`rounded-lg border px-3 py-2 text-xs ${
        status === "error"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700"
      }`}
    >
      {message}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="field-error">{message}</p> : null;
}

export function MeasurementForm({
  clinicSlug,
  patientId,
  defaultMeasuredAt,
  patientOptions,
}: {
  clinicSlug: string;
  patientId: string;
  defaultMeasuredAt: string;
  patientOptions?: Array<{ id: string; patientCode: string; fullName: string }>;
}) {
  const [state, formAction, pending] = useActionState(
    recordMeasurementAction,
    initialProgressFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Record measurements</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
            Each save adds a new history row. Previous measurements are never
            overwritten. BMI is calculated on the server from weight and height
            and is a tracking value only, not a diagnosis.
          </p>
        </div>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700 uppercase">
          Append-only
        </span>
      </div>

      <form action={formAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        {patientOptions ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor="pm-patient" className="field-label">
              Patient
            </label>
            <select
              id="pm-patient"
              name="patientId"
              className="field-input"
              required
              defaultValue=""
            >
              <option value="" disabled>
                Choose a patient
              </option>
              {patientOptions.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.patientCode} — {patient.fullName}
                </option>
              ))}
            </select>
            {patientOptions.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-500">
                No active patients are available yet.
              </p>
            ) : null}
          </div>
        ) : (
          <input type="hidden" name="patientId" value={patientId} />
        )}

        <div>
          <label htmlFor="pm-measuredAt" className="field-label">
            Measurement date
          </label>
          <input
            id="pm-measuredAt"
            name="measuredAt"
            type="date"
            required
            defaultValue={defaultMeasuredAt}
            className="field-input"
            aria-invalid={Boolean(errors.measuredAt)}
          />
          <FieldError message={errors.measuredAt} />
        </div>

        <div>
          <label htmlFor="pm-weight" className="field-label">
            Weight <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <div className="flex gap-2">
            <input
              id="pm-weight"
              name="weight"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              className="field-input"
              aria-invalid={Boolean(errors.weight)}
            />
            <select
              name="weightUnit"
              aria-label="Weight unit"
              className="field-input w-24"
              defaultValue="kg"
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </div>
          <FieldError message={errors.weight} />
        </div>

        <div>
          <label htmlFor="pm-height" className="field-label">
            Height <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <div className="flex gap-2">
            <input
              id="pm-height"
              name="height"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              className="field-input"
              aria-invalid={Boolean(errors.height)}
            />
            <select
              name="heightUnit"
              aria-label="Height unit"
              className="field-input w-24"
              defaultValue="cm"
            >
              <option value="cm">cm</option>
              <option value="m">m</option>
            </select>
          </div>
          <FieldError message={errors.height} />
        </div>

        <div>
          <label htmlFor="pm-waist" className="field-label">
            Waist (cm) <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="pm-waist"
            name="waistCm"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            className="field-input"
            aria-invalid={Boolean(errors.waistCm)}
          />
          <FieldError message={errors.waistCm} />
        </div>

        <div>
          <label htmlFor="pm-systolic" className="field-label">
            Blood pressure <span className="font-normal text-slate-400">(mmHg)</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              id="pm-systolic"
              name="systolic"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Systolic"
              className="field-input"
              aria-invalid={Boolean(errors.systolic)}
            />
            <span className="text-xs text-slate-400">/</span>
            <input
              id="pm-diastolic"
              name="diastolic"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Diastolic"
              className="field-input"
              aria-invalid={Boolean(errors.diastolic)}
            />
          </div>
          <FieldError message={errors.systolic ?? errors.diastolic} />
        </div>

        <div>
          <label htmlFor="pm-note" className="field-label">
            Note <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="pm-note"
            name="note"
            type="text"
            maxLength={1000}
            className="field-input"
            aria-invalid={Boolean(errors.note)}
          />
          <FieldError message={errors.note} />
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <Feedback status={state.status} message={state.message} />
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Saving measurement…" : "Save measurement"}
          </button>
        </div>
      </form>
    </section>
  );
}
