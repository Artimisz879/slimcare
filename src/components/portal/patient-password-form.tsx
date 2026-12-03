"use client";

import { useActionState } from "react";
import { changePatientPasswordAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";

export function PatientPasswordForm() {
  const [state, formAction, pending] = useActionState(
    changePatientPasswordAction,
    initialPortalFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">Change password</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        Your phone number stays the same. Changing your password signs out other
        devices.
      </p>

      {state.status !== "idle" && state.message ? (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-4 rounded-lg border px-3.5 py-3 text-sm ${
            state.status === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="mt-4 space-y-3" noValidate>
        <div>
          <label htmlFor="pw-current" className="field-label">
            Current password
          </label>
          <input
            id="pw-current"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            aria-invalid={Boolean(errors.currentPassword)}
            className="field-input"
          />
          {errors.currentPassword ? (
            <p className="field-error">{errors.currentPassword}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="pw-new" className="field-label">
            New password
          </label>
          <input
            id="pw-new"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            maxLength={128}
            aria-invalid={Boolean(errors.password)}
            className="field-input"
          />
          {errors.password ? (
            <p className="field-error">{errors.password}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="pw-confirm" className="field-label">
            Confirm new password
          </label>
          <input
            id="pw-confirm"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            maxLength={128}
            aria-invalid={Boolean(errors.confirmPassword)}
            className="field-input"
          />
          {errors.confirmPassword ? (
            <p className="field-error">{errors.confirmPassword}</p>
          ) : null}
        </div>
        <button type="submit" className="btn-secondary w-full" disabled={pending}>
          {pending ? "Updating…" : "Update password"}
        </button>
      </form>
    </section>
  );
}
