"use client";

import { useActionState, useState } from "react";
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
  compareWeightKg,
}: {
  defaults: PatientDailyDefaults;
  hasToday: boolean;
  /** Latest earlier weight. Celebration only when the new value is lower. */
  compareWeightKg: number | null;
}) {
  const [state, formAction, pending] = useActionState(
    submitPatientDailyUpdateAction,
    initialPortalFormState,
  );
  const [submittedWeight, setSubmittedWeight] = useState<number | null>(null);
  const [submitCount, setSubmitCount] = useState(0);
  const errors = state.fieldErrors ?? {};

  const improved =
    submittedWeight !== null &&
    compareWeightKg !== null &&
    submittedWeight < compareWeightKg;
  const lostKg =
    improved && submittedWeight !== null && compareWeightKg !== null
      ? Math.round((compareWeightKg - submittedWeight) * 100) / 100
      : null;

  // The burst renders only after a successful lower-weight submit. CSS runs it
  // once per key; `pending` hides it while the next request is in flight, so a
  // new key restarts the animation only when that submit also succeeds.
  const celebrate = !pending && state.status === "success" && improved;

  return (
    <section className="card relative overflow-hidden">
      <div className="border-b border-brand-100/80 bg-brand-50/70 px-5 py-5">
        <p className="text-[10px] font-semibold tracking-[0.14em] text-brand-700 uppercase">
          {hasToday ? "Today is already recorded" : "Today's check-in"}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-brand-900">
          {hasToday ? "Update today's weight" : "How are you today?"}
        </h2>
        <p className="mt-1 text-sm leading-6 text-brand-800/80">
          {hasToday
            ? "Saving again replaces today's entry. Only one update is kept per day."
            : "Add your weight in kilograms. Waist, blood pressure and a note are optional."}
        </p>
      </div>

      {celebrate ? (
        <div
          key={submitCount}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        >
          {Array.from({ length: 18 }).map((_, index) => (
            <span
              key={`${submitCount}-${index}`}
              className="confetti-piece"
              style={{
                left: `${6 + ((index * 37) % 88)}%`,
                backgroundColor:
                  index % 3 === 0
                    ? "#0d9488"
                    : index % 3 === 1
                      ? "#2dd4bf"
                      : "#fbbf24",
                animationDelay: `${(index % 6) * 45}ms`,
                transform: `rotate(${index * 23}deg)`,
              }}
            />
          ))}
        </div>
      ) : null}

      <form
        action={formAction}
        className="space-y-4 p-5"
        noValidate
        onSubmit={(event) => {
          const raw = new FormData(event.currentTarget).get("weight");
          const parsed = typeof raw === "string" ? Number(raw) : Number.NaN;
          setSubmittedWeight(Number.isFinite(parsed) ? parsed : null);
          setSubmitCount((value) => value + 1);
        }}
      >
        {state.status === "success" ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
          >
            <p className="font-semibold">
              {improved
                ? `Down ${lostKg?.toFixed(2)} kg from last time`
                : "Logged. Every week counts."}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-emerald-700">
              {improved
                ? "Small, steady changes add up. Your goal bar, streak and badges are updated."
                : state.message}
            </p>
          </div>
        ) : state.status === "error" && state.message ? (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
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

        <div>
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
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="daily-systolic" className="field-label">
              Systolic (mmHg)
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
              Diastolic (mmHg)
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
