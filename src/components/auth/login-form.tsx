"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/modules/authentication/actions";
import { initialAuthFormState } from "@/modules/authentication/form-state";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    loginAction,
    initialAuthFormState,
  );

  const emailError = state.fieldErrors?.email;
  const passwordError = state.fieldErrors?.password;
  const totpError = state.fieldErrors?.totp;

  return (
    <div className="card p-7 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Use the staff account issued by your clinic owner.
        </p>
      </div>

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
          <label htmlFor="email" className="field-label">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            maxLength={254}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "email-error" : undefined}
            className="field-input"
            placeholder="you@clinic.com"
          />
          {emailError ? (
            <p id="email-error" className="field-error">
              {emailError}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand-700 hover:text-brand-800"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? "password-error" : undefined}
            className="field-input"
            placeholder="Your password"
          />
          {passwordError ? (
            <p id="password-error" className="field-error">
              {passwordError}
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3">
          <label htmlFor="totp" className="field-label">
            Authenticator code
          </label>
          <input
            id="totp"
            name="totp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            aria-invalid={Boolean(totpError)}
            aria-describedby="totp-help"
            className="field-input !mt-1.5 bg-white tracking-[0.3em]"
            placeholder="000000"
          />
          <p id="totp-help" className="mt-1.5 text-xs text-slate-500">
            Only needed if two-factor authentication is enabled on your account.
          </p>
          {totpError ? <p className="field-error">{totpError}</p> : null}
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-100 pt-5 text-xs leading-5 text-slate-500">
        Patients do not sign in here.{" "}
        <Link href="/portal/login" className="font-semibold text-brand-700">
          Open the patient portal
        </Link>{" "}
        to update your daily weight.
      </p>
    </div>
  );
}
