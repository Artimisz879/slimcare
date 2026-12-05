"use client";

import Link from "next/link";
import { useActionState } from "react";
import { platformLoginAction } from "@/modules/platform/actions";
import { initialPlatformActionState } from "@/modules/platform/form-state";

export function PlatformLoginForm() {
  const [state, formAction, pending] = useActionState(
    platformLoginAction,
    initialPlatformActionState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <div className="card p-7 sm:p-8">
      <div>
        <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
          Platform administration
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Sign in
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          For SlimCare platform administrators only. This account cannot open
          patient or clinical records.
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
          <label htmlFor="platform-email" className="field-label">
            Email address
          </label>
          <input
            id="platform-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            className="field-input"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>
        <div>
          <label htmlFor="platform-password" className="field-label">
            Password
          </label>
          <input
            id="platform-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            className="field-input"
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password ? <p className="field-error">{errors.password}</p> : null}
        </div>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Signing in…" : "Sign in to platform"}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-100 pt-5 text-xs text-slate-500">
        Clinic staff sign in at the{" "}
        <Link
          href="/login"
          className="font-medium text-brand-700 hover:text-brand-800"
        >
          clinic login
        </Link>
        .
      </p>
    </div>
  );
}
