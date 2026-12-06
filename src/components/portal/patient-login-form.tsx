"use client";

import { useActionState } from "react";
import { patientLoginAction } from "@/modules/portal/actions";
import { initialPortalFormState } from "@/modules/portal/form-state";

const OAUTH_ERROR_COPY: Record<string, string> = {
  google_not_configured: "Google sign-in is not configured for this installation yet.",
  google_cancelled: "Google sign-in was cancelled.",
  state_mismatch: "That sign-in link expired. Please try again.",
  claim_expired: "Your registration session expired. Scan the clinic QR code again.",
  missing_code: "Google did not return a sign-in code. Please try again.",
  exchange_failed: "Google rejected the sign-in. Please try again.",
  missing_id_token: "Google did not return an identity. Please try again.",
  invalid_id_token: "We could not verify that Google account. Please try again.",
  unverified_email: "Use a Google account with a verified email address.",
  already_linked: "That Google account is already linked to another patient record.",
  email_conflict:
    "That email is registered with more than one patient record. Contact your clinic so they can correct it.",
  account_not_found:
    "This Google address is not on any patient record at the clinic. Ask your clinic to add it to your record, or scan the clinic QR code to register with this address.",
  account_suspended: "This portal account is not active. Please contact your clinic.",
  patient_not_found: "We could not find your patient record. Please contact your clinic.",
  signin_failed: "Sign-in failed. Please try again or contact your clinic.",
  google_failed: "Google sign-in could not be completed. Please try again.",
};

export function PatientLoginForm({
  googleEnabled = false,
  errorCode = null,
  notice = null,
}: {
  googleEnabled?: boolean;
  errorCode?: string | null;
  notice?: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    patientLoginAction,
    initialPortalFormState,
  );
  const oauthError = errorCode ? (OAUTH_ERROR_COPY[errorCode] ?? "Sign-in failed. Please try again.") : null;
  const phoneError = state.fieldErrors?.phone;
  const passwordError = state.fieldErrors?.password;

  return (
    <section className="card p-6 sm:p-7">
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">
        Sign in to your health portal
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        {googleEnabled
          ? "Continue with the Google account you registered with."
          : "Use the phone number from your clinic registration and the password you created."}
      </p>

      {notice ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}

      {oauthError ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {oauthError}
        </p>
      ) : null}

      {googleEnabled ? (
        <>
          <a
            href="/portal/auth/google/start"
            className="btn-primary mt-5 flex w-full items-center justify-center gap-2.5"
          >
            <svg viewBox="0 0 18 18" className="h-4 w-4 shrink-0" aria-hidden="true">
              <path
                fill="#fff"
                d="M17.64 9.2c0-.64-.06-1.25-.17-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
              />
              <path
                fill="#fff"
                opacity=".85"
                d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.34A9 9 0 0 0 9 18Z"
              />
              <path
                fill="#fff"
                opacity=".7"
                d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.01-2.34Z"
              />
              <path
                fill="#fff"
                opacity=".55"
                d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.9 11.42 0 9 0A9 9 0 0 0 .96 4.94l3.01 2.34C4.68 5.16 6.66 3.58 9 3.58Z"
              />
            </svg>
            Continue with Google
          </a>
          <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
            Registered before Google sign-in existed? Sign in below, then link Google
            from your Profile.
          </p>
        </>
      ) : null}

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="portal-phone" className="field-label">
            Phone number
          </label>
          <input
            id="portal-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={30}
            aria-invalid={Boolean(phoneError)}
            aria-describedby={phoneError ? "portal-phone-error" : undefined}
            className="field-input"
            placeholder="012-345 6789"
          />
          {phoneError ? (
            <p id="portal-phone-error" className="field-error">
              {phoneError}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="portal-password" className="field-label">
            Password
          </label>
          <input
            id="portal-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={
              passwordError ? "portal-password-error" : undefined
            }
            className="field-input"
            placeholder="Your password"
          />
          {passwordError ? (
            <p id="portal-password-error" className="field-error">
              {passwordError}
            </p>
          ) : null}
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-5 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-5 text-slate-500">
        No account yet? Create one from the confirmation screen after you submit
        your clinic registration form.
      </p>
    </section>
  );
}
