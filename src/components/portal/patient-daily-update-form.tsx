"use client";

import { useActionState, useState } from "react";
import { Activity, CheckCircle2, ChevronDown } from "lucide-react";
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
  const [expanded, setExpanded] = useState(false);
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
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? "daily-checkin-fields" : undefined}
        onClick={() => setExpanded((value) => !value)}
        className="portal-checkin-toggle flex w-full items-center gap-3 px-4 py-4 text-left transition sm:px-5 sm:py-5"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-50 text-brand-700 shadow-sm">
          {hasToday ? (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Activity className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold tracking-[0.15em] text-brand-700 uppercase">
            Your daily check-in
          </span>
          <span className="portal-hello mt-1 block text-lg font-semibold leading-tight text-slate-900 sm:text-xl">
            {hasToday ? "Today's update is saved" : "How are you feeling today?"}
          </span>
          <span className="mt-1 block text-xs leading-5 text-slate-600">
            {hasToday
              ? "Your report is in. You can add or correct today's details."
              : "A quick weight update. Other measurements are optional."}
          </span>
        </span>
        <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-brand-200 bg-white/85 px-3 text-[11px] font-semibold text-brand-800">
          {expanded ? "Close" : hasToday ? "Edit" : "Update"}
          <ChevronDown
            className={"h-3.5 w-3.5 transition-transform duration-200 " + (expanded ? "rotate-180" : "")}
            aria-hidden="true"
          />
        </span>
      </button>
      {expanded ? (
        <div id="daily-checkin-fields" className="portal-checkin-panel border-t border-brand-100/80 px-4 py-5 sm:px-5">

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
                animationDelay: `${(index % 6) * 45}ms`,
                transform: `rotate(${index * 23}deg)`,
              }}
            />
          ))}
        </div>
      ) : null}

      <form
        action={formAction}
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          const raw = new FormData(event.currentTarget).get("weight");
          const parsed = typeof raw === "string" ? Number(raw) : Number.NaN;
          setSubmittedWeight(Number.isFinite(parsed) ? parsed : null);
          setSubmitCount((value) => value + 1);
          setExpanded(true);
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
        </div>
      ) : null}
    </section>
  );
}
