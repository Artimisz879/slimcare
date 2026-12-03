"use client";

import { useActionState } from "react";
import {
  beginMfaEnrollmentAction,
  confirmMfaEnrollmentAction,
} from "@/modules/authentication/actions";
import {
  initialMfaEnrollFormState,
  type MfaEnrollFormState,
} from "@/modules/authentication/form-state";

interface MfaEnrollmentFormProps {
  enabled: boolean;
}

export function MfaEnrollmentForm({ enabled }: MfaEnrollmentFormProps) {
  const [beginState, beginAction, beginPending] = useActionState(
    beginMfaEnrollmentAction,
    initialMfaEnrollFormState,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState(
    confirmMfaEnrollmentAction,
    initialMfaEnrollFormState,
  );

  if (enabled) {
    return (
      <div className="mt-4 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3">
        <p className="text-sm font-medium text-brand-900">
          Two-factor authentication is enabled
        </p>
        <p className="mt-1 text-xs leading-5 text-brand-800/80">
          You will be asked for a 6-digit authenticator code when signing in.
        </p>
      </div>
    );
  }

  const state: MfaEnrollFormState = confirmState.status !== "idle"
    ? confirmState
    : beginState;

  return (
    <div className="mt-4">
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      {beginState.secret ? (
        <div className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Manual setup key
            </p>
            <code className="mt-2 block break-all font-mono text-sm text-slate-900">
              {beginState.secret}
            </code>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Add this key to your authenticator app (issuer: SlimCare), then
              enter the current 6-digit code below. The key is shown once.
            </p>
          </div>

          <form action={confirmAction} className="space-y-3">
            <div>
              <label htmlFor="mfa-code" className="field-label">
                Authenticator code
              </label>
              <input
                id="mfa-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                className="field-input tracking-[0.3em]"
                placeholder="000000"
              />
              {confirmState.fieldErrors?.code ? (
                <p className="field-error">{confirmState.fieldErrors.code}</p>
              ) : null}
            </div>
            <button
              type="submit"
              className="btn-primary !w-auto px-5"
              disabled={confirmPending}
            >
              {confirmPending ? "Verifying…" : "Enable two-factor"}
            </button>
          </form>
        </div>
      ) : (
        <form action={beginAction}>
          <button
            type="submit"
            className="btn-secondary"
            disabled={beginPending}
          >
            {beginPending ? "Starting…" : "Start enrolment"}
          </button>
        </form>
      )}
    </div>
  );
}
