"use client";

import { useActionState } from "react";
import { setPatientGoalAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";

export function PatientGoalForm({
  goalWeightKg,
}: {
  goalWeightKg: number | null;
}) {
  const [state, formAction, pending] = useActionState(
    setPatientGoalAction,
    initialPortalFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">My goal weight</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        Your own tracking target. It only draws your journey bar and badge
        progress; it is not medical advice. Ask your care team if you are unsure
        what target is right for you.
      </p>

      <form action={formAction} className="mt-4 space-y-3" noValidate>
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
          <label htmlFor="goal-weight" className="field-label">
            Goal weight (kg)
          </label>
          <div className="mt-1.5 flex items-baseline gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10">
            <input
              id="goal-weight"
              name="goalWeight"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="1"
              max="400"
              defaultValue={goalWeightKg === null ? "" : String(goalWeightKg)}
              aria-invalid={Boolean(errors.goalWeight)}
              className="w-full border-0 bg-transparent text-2xl font-semibold tracking-tight text-slate-900 outline-none"
              placeholder="e.g. 70"
            />
            <span className="text-sm font-semibold text-slate-500">kg</span>
          </div>
          {errors.goalWeight ? (
            <p className="field-error">{errors.goalWeight}</p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            name="intent"
            value="set"
            className="btn-primary sm:!w-auto sm:px-5"
            disabled={pending}
          >
            {pending ? "Saving…" : goalWeightKg === null ? "Set goal" : "Update goal"}
          </button>
          {goalWeightKg !== null ? (
            <button
              type="submit"
              name="intent"
              value="clear"
              className="btn-secondary sm:!w-auto sm:px-5"
              disabled={pending}
            >
              Clear goal
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
