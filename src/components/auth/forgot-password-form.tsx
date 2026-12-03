"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction } from "@/modules/authentication/actions";
import { initialAuthFormState } from "@/modules/authentication/form-state";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    forgotPasswordAction,
    initialAuthFormState,
  );

  if (state.status === "success") {
    return (
      <div className="card p-7 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Check your email
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{state.message}</p>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Reset links expire after one hour and can only be used once.
        </p>
        <Link href="/login" className="btn-secondary mt-6">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="card p-7 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        Reset your password
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Enter your staff email and we&apos;ll send a single-use reset link if
        the account exists.
      </p>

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
            aria-invalid={Boolean(state.fieldErrors?.email)}
            className="field-input"
            placeholder="you@clinic.com"
          />
          {state.fieldErrors?.email ? (
            <p className="field-error">{state.fieldErrors.email}</p>
          ) : null}
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <Link
        href="/login"
        className="mt-6 inline-block text-sm font-medium text-brand-700 hover:text-brand-800"
      >
        Back to sign in
      </Link>
    </div>
  );
}
