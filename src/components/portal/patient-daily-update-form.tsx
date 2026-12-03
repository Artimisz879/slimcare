"use client";

import { useActionState } from "react";
import { submitPatientDailyUpdateAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";

export interface PatientDailyDefaults {
  weight: string;
  waistCm: string;
  systolic: string;
  diastolic: string;
  note: string;
}

export function PatientDailyUpdateForm({
  defaults,
  hasToday,
}: {
  defaults: PatientDailyDefaults;
  hasToday: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    submitPatientDailyUpdateAction,
    initialPortalFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card overflow-hidden">
      <div className="bg-brand-700 px-5 py-5 text-white">
        <p className="text-xs font-semibold tracking-wide uppercase opacity-80">
          {hasToday ? "Today is already recorded" : "Today's check-in"}
        </p>
        <h2 className="mt-1 text-lg font-semibold">
          {hasToday ? "Update today's weight" : "How are you today?"}
        </h2>
        <p className="mt-1 text-sm leading-6 text-brand-50">
          {hasToday
            ? "Saving again replaces today's entry. Only one update is kept per day."
            : "Add your weight in kilograms. Waist, blood pressure and a note are optional."}
        </p>
      </div>

      <form action={formAction} className="space-y-4 p-5" noValidate>
        {state.status !== "idle" && state.message ? (
          <div
            role={state.status === "error" ? "alert" : "status"}
            className={`rounded-lg border px-3.5 py-3 text-sm ${
              state.status === "error"
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {state.message}
          </div>
        ) : null}

        <div>
          <label htmlFor="daily-weight" className="field-label">
            Weight today (kg)
          </label>
          <div className="mt-1.5 flex items-baseline gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10">
            <input
              id="daily-weight"
              name="weight"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="20"
              max="400"
              required
              defaultValue={defaults.weight}
              aria-invalid={Boolean(errors.weight)}
              aria-describedby={errors.weight ? "daily-weight-error" : undefined}
              className="w-full border-0 bg-transparent text-3xl font-semibold tracking-tight text-slate-900 outline-none"
              placeholder="0.0"
            />
            <span className="text-sm font-semibold text-slate-500">kg</span>
          </div>
          {errors.weight ? (
            <p id="daily-weight-error" className="field-error">
              {errors.weight}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="daily-waist" className="field-label">
              Waist (cm)
            </label>
            <input
              id="daily-waist"
              name="waistCm"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="30"
              max="300"
              defaultValue={defaults.waistCm}
              aria-invalid={Boolean(errors.waistCm)}
              className="field-input"
              placeholder="Optional"
            />
            {errors.waistCm ? (
              <p className="field-error">{errors.waistCm}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="daily-systolic" className="field-label">
              BP systolic
            </label>
            <input
              id="daily-systolic"
              name="systolic"
              type="number"
              inputMode="numeric"
              step="1"
              min="50"
              max="260"
              defaultValue={defaults.systolic}
              aria-invalid={Boolean(errors.systolic)}
              className="field-input"
              placeholder="Optional"
            />
            {errors.systolic ? (
              <p className="field-error">{errors.systolic}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="daily-diastolic" className="field-label">
              BP diastolic
            </label>
            <input
              id="daily-diastolic"
              name="diastolic"
              type="number"
              inputMode="numeric"
              step="1"
              min="30"
              max="160"
              defaultValue={defaults.diastolic}
              aria-invalid={Boolean(errors.diastolic)}
              className="field-input"
              placeholder="Optional"
            />
            {errors.diastolic ? (
              <p className="field-error">{errors.diastolic}</p>
            ) : null}
          </div>
          <div className="col-span-2">
            <label htmlFor="daily-note" className="field-label">
              Note (optional)
            </label>
            <textarea
              id="daily-note"
              name="note"
              rows={2}
              maxLength={1000}
              defaultValue={defaults.note}
              aria-invalid={Boolean(errors.note)}
              className="field-input"
              placeholder="How are you feeling?"
            />
            {errors.note ? <p className="field-error">{errors.note}</p> : null}
          </div>
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending
            ? "Saving…"
            : hasToday
              ? "Update today's entry"
              : "Save today's update"}
        </button>
      </form>
    </section>
  );
}
