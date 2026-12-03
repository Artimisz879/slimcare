"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/modules/authentication/actions";
import { initialAuthFormState } from "@/modules/authentication/form-state";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    resetPasswordAction,
    initialAuthFormState,
  );

  if (state.status === "success") {
    return (
      <div className="card p-7 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Password updated
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{state.message}</p>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          For safety, all existing sessions for this account were signed out.
        </p>
        <Link href="/login" className="btn-primary mt-6">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="card p-7 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        Choose a new password
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Use at least 10 characters. This link can only be used once.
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
        <input type="hidden" name="token" value={token} />

        <div>
          <label htmlFor="password" className="field-label">
            New password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            aria-invalid={Boolean(state.fieldErrors?.password)}
            className="field-input"
          />
          {state.fieldErrors?.password ? (
            <p className="field-error">{state.fieldErrors.password}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="confirmPassword" className="field-label">
            Confirm new password
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
            className="field-input"
          />
          {state.fieldErrors?.confirmPassword ? (
            <p className="field-error">{state.fieldErrors.confirmPassword}</p>
          ) : null}
        </div>

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Updating…" : "Update password"}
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
