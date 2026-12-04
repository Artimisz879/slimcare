"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitPatientDailyUpdateAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";
import type { PatientDailyDefaults } from "@/components/portal/patient-daily-update-form";

/**
 * Journal-styled daily check-in. Same server action, same validation and merge
 * rules as before — only the presentation changed.
 */
export function JournalCheckInForm({
  defaults,
  hasToday,
  dateLabel,
}: {
  defaults: PatientDailyDefaults;
  hasToday: boolean;
  dateLabel: string;
}) {
  const [state, formAction, pending] = useActionState(
    submitPatientDailyUpdateAction,
    initialPortalFormState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <section className="pj-card pj-form">
        <h2>Saved</h2>
        <p className="pj-intro">{state.message}</p>
        <p style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <Link className="pj-primary" href="/portal">
            Back to today
          </Link>
          <Link className="pj-textlink" href="/portal/progress">
            See progress
          </Link>
        </p>
      </section>
    );
  }

  return (
    <form action={formAction} className="pj-card pj-form">
      <h2>{dateLabel}</h2>
      {hasToday ? (
        <p className="pj-muted">
          You already logged today. Saving again updates today&apos;s entry.
        </p>
      ) : (
        <p className="pj-muted">One entry per day is kept for you.</p>
      )}

      <label>
        Weight (kg) <span>Required</span>
        <input
          name="weight"
          type="number"
          inputMode="decimal"
          min="0.01"
          max="400"
          step="any"
          required
          defaultValue={defaults.weight}
          placeholder="e.g. 75.2"
          aria-invalid={errors.weight ? true : undefined}
        />
      </label>
      {errors.weight ? <p className="pj-error">{errors.weight}</p> : null}

      <details className="pj-optional">
        <summary>Optional measurements and note</summary>
        <label>
          Waist (cm)
          <input
            name="waistCm"
            type="number"
            inputMode="decimal"
            min="0.01"
            max="10000"
            step="any"
            defaultValue={defaults.waistCm}
          />
        </label>
        {errors.waistCm ? <p className="pj-error">{errors.waistCm}</p> : null}
        <div className="pj-form-pair">
          <label>
            Systolic (mmHg)
            <input
              name="systolic"
              type="number"
              inputMode="numeric"
              min="1"
              max="10000"
              step="1"
              defaultValue={defaults.systolic}
            />
          </label>
          <label>
            Diastolic (mmHg)
            <input
              name="diastolic"
              type="number"
              inputMode="numeric"
              min="1"
              max="10000"
              step="1"
              defaultValue={defaults.diastolic}
            />
          </label>
        </div>
        {errors.systolic || errors.diastolic ? (
          <p className="pj-error">{errors.systolic ?? errors.diastolic}</p>
        ) : null}
        <label>
          Note
          <textarea
            name="note"
            maxLength={1000}
            rows={3}
            defaultValue={defaults.note}
            placeholder="Anything you would like to remember?"
          />
        </label>
        {errors.note ? <p className="pj-error">{errors.note}</p> : null}
      </details>

      {state.status === "error" ? <p className="pj-error">{state.message}</p> : null}

      <button className="pj-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : hasToday ? "Update today’s check-in" : "Save check-in"}
      </button>
    </form>
  );
}
