"use client";

import { useActionState } from "react";
import {
  initialChangePasswordFormState,
  type ChangePasswordFormState,
} from "@/modules/authentication/form-state";
import { changePasswordAction } from "@/modules/authentication/actions";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<
    ChangePasswordFormState,
    FormData
  >(changePasswordAction, initialChangePasswordFormState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="mt-4 space-y-4" noValidate>
      <div>
        <label htmlFor="currentPassword" className="field-label">
          Current password
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(errors.currentPassword)}
          className="field-input"
        />
        {errors.currentPassword ? (
          <p className="field-error">{errors.currentPassword}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="newPassword" className="field-label">
          New password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
          aria-invalid={Boolean(errors.newPassword)}
          className="field-input"
        />
        {errors.newPassword ? (
          <p className="field-error">{errors.newPassword}</p>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">At least 10 characters.</p>
        )}
      </div>

      <div>
        <label htmlFor="confirmPassword" className="field-label">
          Repeat new password
        </label>
        <input
          id="confirmPassword"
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

      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          {state.message}
        </p>
      ) : null}
      {state.status === "success" && state.message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
          {state.message}
        </p>
      ) : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Update password"}
      </button>
    </form>
  );
}
