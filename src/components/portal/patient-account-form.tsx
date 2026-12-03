"use client";

import { useActionState } from "react";
import { createPatientAccountAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";

/**
 * Rendered on the QR confirmation screen after a submitted registration. The
 * server verifies the phone against the submitted record; the browser only
 * supplies the submission id returned to this session.
 */
export function PatientAccountForm({ submissionId }: { submissionId: string }) {
  const [state, formAction, pending] = useActionState(
    createPatientAccountAction,
    initialPortalFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="mt-6 rounded-xl border border-brand-200 bg-brand-50/40 p-4 sm:p-5">
      <p className="text-xs font-semibold tracking-wide text-brand-800 uppercase">
        Optional next step
      </p>
      <h2 className="mt-1 text-base font-semibold text-slate-900">
        Create your patient account
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Track your weight daily from your phone instead of the clinic WhatsApp
        group. Use the same phone number you entered in this registration.
      </p>

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="mt-4 space-y-3" noValidate>
        <input type="hidden" name="submissionId" value={submissionId} />

        <div>
          <label htmlFor="account-phone" className="field-label">
            Phone number used in this form
          </label>
          <input
            id="account-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={30}
            aria-invalid={Boolean(errors.phone)}
            className="field-input"
            placeholder="012-345 6789"
          />
          {errors.phone ? <p className="field-error">{errors.phone}</p> : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="account-password" className="field-label">
              Password
            </label>
            <input
              id="account-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              aria-invalid={Boolean(errors.password)}
              className="field-input"
              placeholder="At least 10 characters"
            />
            {errors.password ? (
              <p className="field-error">{errors.password}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="account-confirm" className="field-label">
              Confirm password
            </label>
            <input
              id="account-confirm"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              aria-invalid={Boolean(errors.confirmPassword)}
              className="field-input"
              placeholder="Repeat password"
            />
            {errors.confirmPassword ? (
              <p className="field-error">{errors.confirmPassword}</p>
            ) : null}
          </div>
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Creating account…" : "Create account and open portal"}
        </button>
        <p className="text-[11px] leading-5 text-slate-500">
          Your phone number is your username. By creating an account you consent
          to your clinic storing the daily health updates you submit.
        </p>
      </form>
    </section>
  );
}
